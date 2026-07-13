---
name: pi-agent-headless-python
description: Practical guide for running the Pi coding agent (https://pi.dev) as a headless tool from Python. Use when embedding Pi in a Python script or service — driving it non-interactively via JSON print mode (one-shot) or RPC mode (long-lived, multi-turn, streaming) over stdin/stdout JSONL.
---

# Pi Agent — Headless from Python

Pi is a coding agent with two headless entry points that speak **JSONL** (one JSON
object per line) on stdout. There is **no native Python SDK** — you drive the `pi`
binary as a subprocess and exchange JSON lines. This guide is task-oriented: pick a
mode, spawn the process, parse events.

Reference: <https://pi.dev/docs/latest> · RPC: `/docs/latest/rpc` · JSON: `/docs/latest/json`

---

## 1. Which mode? (read this first)

| Mode | Command | Lifetime | Use when |
|---|---|---|---|
| **JSON print** | `pi --mode json "prompt"` | one-shot, exits after the prompt | You fire a single prompt and read the result. Simplest. |
| **RPC** | `pi --mode rpc` | long-lived process | Multi-turn conversation, streaming, mid-turn steering, follow-ups, running tools. |

Both stream the same event vocabulary. RPC adds a **command channel on stdin** so you
can send more prompts, steer, abort, or query state without restarting the process.

**Auth / prerequisites**
- Pi uses your normal provider credentials (e.g. `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`)
  configured through Pi's standard provider setup. There is no separate RPC auth token.
- Add `--no-session` to avoid persisting conversation history to disk.
- Common flags: `--provider <name>`, `--model <pattern>`, `--name/-n <label>`,
  `--session-dir <path>`.

---

## 2. JSONL framing — the one gotcha that bites everyone

Records are delimited by **LF (`\n`) only**. Strip an optional `\r` before parsing.

Do **not** use a line reader that splits on Unicode line separators (U+2028 / U+2029) —
those characters can legally appear *inside* JSON string values and will corrupt your
framing. (Node's `readline` is the classic offender; in Python, iterating `proc.stdout`
line-by-line and stripping `\r\n` is safe.)

---

## 3. Event lifecycle

Events arrive asynchronously on stdout. Key the flow off these:

```
agent_start
  turn_start
    message_start
    message_update      ← streaming deltas (text / thinking) live here
    tool_execution_start
    tool_execution_update
    tool_execution_end
    message_end         ← a complete message (assistant text + tool results)
  turn_end
agent_end
agent_settled           ← fully done: no retry / compaction / queued work pending
```

Text arrives inside `message_update`:

```json
{"type":"message_update",
 "assistantMessageEvent":{"type":"text_delta","delta":"Hello"}}
```

- **Wait for `agent_settled`** to know a turn is truly finished (not just `agent_end`,
  which can be followed by auto-retry or compaction).
- JSON print mode also emits a leading session header:
  `{"type":"session","version":3,"id":"...","cwd":"..."}`.

---

## 4. JSON print mode (one-shot)

Pass the prompt as a CLI argument. Pi runs it non-interactively and exits.

```bash
# Raw
pi --mode json "List files"

# Just the completed messages, via jq
pi --mode json "List files" 2>/dev/null | jq -c 'select(.type == "message_end")'
```

### Python

```python
import subprocess, json

def run_pi(prompt: str) -> str:
    """Run a single prompt through Pi and return the assistant's text."""
    proc = subprocess.run(
        ["pi", "--mode", "json", "--no-session", prompt],
        capture_output=True, text=True, check=True,
    )
    text = ""
    for line in proc.stdout.splitlines():
        if not line.strip():
            continue
        event = json.loads(line)
        if event.get("type") == "message_update":
            ev = event.get("assistantMessageEvent", {})
            if ev.get("type") == "text_delta":
                text += ev["delta"]
    return text

if __name__ == "__main__":
    print(run_pi("Write a Python function to sort a list"))
```

---

## 5. RPC mode (long-lived, multi-turn)

Spawn `pi --mode rpc` once. Write command objects to **stdin** (one JSON line each);
read events from **stdout**.

### Command channel (stdin)

Send commands as JSON lines. An optional `id` lets you correlate the ack response.

```json
{"type": "prompt", "message": "Write a function to sort a list", "id": "req-1"}
```

Pi acks immediately (this is *not* the answer — that streams as events afterward):

```json
{"type": "response", "command": "prompt", "success": true, "id": "req-1"}
```

Failed commands return `"success": false` with an `error` field. Events have **no**
`id`; responses do — that's how you tell them apart.

### RPC command reference

| Command | Purpose |
|---|---|
| `prompt` | Send user input (supports `images`, see below). |
| `steer` | Inject guidance **while the agent is streaming**. |
| `follow_up` | Queue a message to deliver after the current turn completes. |
| `abort` | Cancel the current operation. |
| `bash` | Run a shell command. |
| `get_state` | Retrieve session status. |
| `get_messages` | Fetch conversation history. |
| `set_model` | Switch provider/model mid-session. |
| `compact` | Compress conversation context. |

**Prompt with images:**

```json
{"type":"prompt","message":"What's in this image?",
 "images":[{"type":"image","data":"<base64>","mimeType":"image/png"}]}
```

**Steering while busy** — set `streamingBehavior` on a `prompt`:

```json
{"type":"prompt","message":"Focus on security","streamingBehavior":"steer"}
```

`"steer"` queues the message and delivers it after the current assistant turn finishes
its tool calls.

### Python wrapper

```python
import subprocess, json

class PiAgent:
    def __init__(self, *extra_args):
        self.proc = subprocess.Popen(
            ["pi", "--mode", "rpc", "--no-session", *extra_args],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
        )

    def _send(self, cmd: dict):
        self.proc.stdin.write(json.dumps(cmd) + "\n")
        self.proc.stdin.flush()

    def prompt(self, message: str, on_delta=None) -> str:
        """Send a prompt; block until the turn settles; return full text."""
        self._send({"type": "prompt", "message": message})
        out = ""
        for line in self.proc.stdout:              # LF-delimited JSONL
            event = json.loads(line.rstrip("\r\n"))
            etype = event.get("type")
            if etype == "message_update":
                ev = event.get("assistantMessageEvent", {})
                if ev.get("type") == "text_delta":
                    out += ev["delta"]
                    if on_delta:
                        on_delta(ev["delta"])
            elif etype == "agent_settled":
                break                              # turn fully complete
        return out

    def steer(self, message: str):
        self._send({"type": "steer", "message": message})

    def abort(self):
        self._send({"type": "abort"})

    def close(self):
        self.proc.stdin.close()
        self.proc.wait()


if __name__ == "__main__":
    agent = PiAgent()
    print(agent.prompt("Hello!", on_delta=lambda d: print(d, end="", flush=True)))
    print()
    print(agent.prompt("Now translate that to French."))  # context carries over
    agent.close()
```

---

## 6. Patterns & pitfalls

- **`prompt` ack ≠ answer.** The `{"type":"response",...}` line only confirms the command
  was accepted. The actual output streams afterward as `message_update` / `message_end`
  events. Never treat the ack as the result.
- **Settle on `agent_settled`, not `agent_end`.** `agent_end` can be followed by
  auto-retry (`auto_retry_start/end`) or compaction (`compaction_start/end`).
- **Deadlock risk with large output.** When using `subprocess.PIPE`, read stdout
  continuously. If you write many prompts without draining stdout, the OS pipe buffer
  fills and Pi blocks. The RPC wrapper above drains per-turn, which avoids this.
- **Multi-turn state** lives in the single long-lived RPC process (or on disk if you drop
  `--no-session`). One-shot JSON mode is stateless per invocation unless you point it at a
  persisted `--session-dir`.
- **Timeouts.** For unattended use, wrap `subprocess.run(..., timeout=...)` (print mode)
  or add a watchdog thread that calls `abort` / kills the process (RPC).
- **Error surface.** Check `success: false` responses and non-zero exit codes; capture
  `stderr` separately for diagnostics.

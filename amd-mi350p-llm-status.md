# Running LLMs on AMD GPUs — Status Report (mid-2026)

*Focus: the AMD Instinct MI350P PCIe accelerator and the broader CDNA 4 / ROCm ecosystem.*

Last updated: July 2026.

---

## TL;DR

- **The hardware is competitive.** The MI350 series (CDNA 4) matches or beats
  NVIDIA's Blackwell generation on several LLM inference workloads, and wins
  decisively on memory capacity (288 GB HBM3E per OAM module, 144 GB on the
  PCIe MI350P) and on tokens-per-dollar for large models.
- **The software finally caught up — for data-center parts.** ROCm 7 delivers
  day-0 vLLM/SGLang support for the MI350 series, native FP8/FP6/FP4
  quantization, and prebuilt Docker images. Data-center CDNA cards are now a
  genuine first-class citizen in vLLM and SGLang.
- **Consumer AMD cards are a different (rougher) story.** RDNA GPUs work for
  Ollama/llama.cpp/PyTorch but still trail NVIDIA on tooling, tensor-core-class
  throughput, and a few stubborn ecosystem gaps (e.g. HuggingFace TEI).
- **The MI350P specifically** is a drop-in 600 W PCIe card with 144 GB HBM3E,
  aimed at fitting ~200–250 B-parameter models on a single GPU in air-cooled
  enterprise servers. It launched around May 2026 at roughly $30k–$40k.

---

## 1. The MI350 series and CDNA 4

The MI350 series is AMD's fourth-generation CDNA data-center accelerator,
introduced in the second half of 2025. It is built on TSMC 3 nm (compute dies)
plus 6 nm (I/O), and it adds the microscaling low-precision formats **MXFP6 and
MXFP4** on top of the FP8/FP16/BF16/FP64 support carried over from CDNA 3.

There are three products in the family:

| Product | Form factor | Memory | Bandwidth | TBP | Cooling |
|---|---|---|---|---|---|
| **MI355X** | OAM module | 288 GB HBM3E | 8 TB/s | 1,400 W | Liquid |
| **MI350X** | OAM module | 288 GB HBM3E | 8 TB/s | 1,000 W | Air |
| **MI350P** | PCIe Gen5 x16 add-in card | 144 GB HBM3E | 4 TB/s | 600 W (down-configurable to 450 W) | Air (passive) |

The MI355X and MI350X share the same die and 288 GB of memory; the MI355X's
higher 1,400 W liquid-cooled power budget lets it clock higher (~2.4 GHz vs
~2.2 GHz) for roughly 9 % more throughput across precisions.

### Peak matrix throughput (per GPU)

| Format | MI355X | MI350X | MI350P |
|---|---|---|---|
| MXFP4 | 10.1 PFLOPS | 9.2 PFLOPS | 4.6 PFLOPS |
| MXFP6 | 10.1 PFLOPS | 9.2 PFLOPS | 4.6 PFLOPS |
| MXFP8 | 5.0 PFLOPS | 4.6 PFLOPS | 2.3 PFLOPS |
| FP16 / BF16 | ~2.5 PFLOPS | ~2.3 PFLOPS | ~1.15 PFLOPS |
| FP64 | — | — | 36 TFLOPS |

The MI350P is effectively "half" of an MI350X: half the memory (144 GB vs
288 GB), half the bandwidth (4 TB/s vs 8 TB/s), and roughly half the peak
compute, packaged to fit within the 600 W PCIe CEM power ceiling.

---

## 2. The MI350P PCIe card in detail

The MI350P is notable because it is **AMD's first PCIe "Instinct" card in about
four years** — bringing CDNA 4 acceleration to standard, air-cooled enterprise
servers rather than requiring an OAM/UBB rack platform.

**Key facts:**

- **Architecture:** CDNA 4, 128 compute units, 8,192 stream processors, 512
  matrix cores, ~2.2 GHz peak clock.
- **Memory:** 144 GB HBM3E over a 4096-bit interface at 4 TB/s, plus 128 MB of
  last-level (Infinity) cache, full ECC.
- **Form factor:** 10.5-inch dual-slot, full-height full-length passive card
  (relies on chassis airflow), PCIe Gen5 x16.
- **Power:** 600 W TBP via a 12V-2×6 connector — the ceiling defined by the
  PCIe CEM spec — configurable down to 450 W. Up to 8 cards per node.
- **Positioning:** AMD markets it for **SLM / MLM / LLM inference and RAG**,
  claiming a single card can host **~200–250 billion-parameter models**.
- **Availability & price:** Launched ~May 2026 through AMD partners; reported
  pricing roughly **$30,000–$40,000**.

**vs NVIDIA's PCIe competitor (H200 NVL):** AMD's own figures put the MI350P at
about **20 % better FP64, ~43 % better FP16, and ~39 % better FP8** theoretical
compute than the H200 NVL, with 144 GB vs the H200 NVL's 141 GB of memory.
(These are vendor theoretical-compute numbers, not independent benchmarks — see
the caveats in §5.)

> **Note on independent testing:** As of the launch coverage, reviewers
> (e.g. Phoronix, ServeTheHome) did not yet have hardware in hand, so
> real-world MI350P LLM benchmarks are still thin. Most performance data below
> comes from the OAM MI355X/MI350X, which share the architecture.

---

## 3. The ROCm software stack

ROCm is AMD's CUDA-equivalent stack. The big story of 2025–2026 is that **ROCm 7
closed most of the LLM-serving gap** for data-center GPUs.

**ROCm 7 highlights (data-center focus):**

- **Day-0 MI350 support** with prebuilt vLLM and SGLang Docker images for
  MI355X / MI350X / MI325X / MI300X.
- **Inference-first:** AMD reports up to **3.5× inference uplift vs ROCm 6**
  (e.g. ~3.2× on Llama 3.1 70B, ~3.4× on Qwen2-72B, up to ~3.8× on DeepSeek R1),
  driven by native low-bit kernels (AITER FP8, fused LayerNorm/SiLU FP8 block
  quantization, MXFP4 W4A4 MoE).
- **Full low-precision datatypes:** FP8, FP6, FP4 and mixed precision on the
  MI350 series.
- **Distributed serving:** support for disaggregated prefill/decode,
  `llm-d`, and multi-node inference.

**The CUDA-compatibility model:** ROCm deliberately presents itself to PyTorch
as if it were CUDA (via HIP), so most PyTorch code written for NVIDIA runs
unmodified. PyTorch has first-class ROCm support (PyTorch 2.10 tracks ROCm 7.1
stable / 7.2 nightly as of early 2026).

**Ongoing ROCm evolution:** later 2026 releases (7.14, TheRock build system,
etc.) extended SGLang and other frameworks down to Radeon PCIe workstation
cards — a sign AMD is unifying the stack across Instinct and Radeon.

**Caveat:** ROCm remains **Linux-only for serious ML**. There is a Windows
preview for Ollama, but ROCm proper is not supported on Windows for ML
workloads.

---

## 4. Framework & ecosystem support

| Framework | Data-center (CDNA/MI350) | Consumer (RDNA) | Notes |
|---|---|---|---|
| **PyTorch** | First-class | First-class | HIP presents as CUDA; most code runs unmodified |
| **vLLM** | First-class, day-0 | Supported (RDNA 3) | ROCm is now a first-class vLLM platform; FP4/FP8 accel on MI300/325/350 |
| **SGLang** | First-class | Expanding (7.14+) | Prebuilt images; competitive DeepSeek R1 perf |
| **llama.cpp** | Works (HIP/ROCm) | Works | Mature HIP backend; some kernels (rocWMMA FA) can be slower than default |
| **Ollama** | Works | Works ("just works" on RX 7900 XTX) | Windows preview exists |
| **Hugging Face Transformers** | Works | Works | Runs through PyTorch/ROCm |
| **TensorRT-LLM** | N/A (NVIDIA) | N/A | AMD path is vLLM/SGLang instead |
| **HuggingFace TEI** (embeddings) | ❌ Gap | ❌ Gap | ROCm support PR stalled ~10+ months — a real production blocker |
| **ONNX Runtime** | Partial/unclear | ❌ Regressed | ROCm EP removed in 1.23; MIGraphX EP replacement undocumented for consumer GPUs |
| **Flash Attention** | Supported (AMD path) | Fork + Triton backend | AMD maintains a separate fork; mainline doesn't cover consumer RDNA |
| **xformers** | Limited | Experimental | Production stability uncertain on ROCm |

### Quantization
- **Data-center (MI350):** native **FP8, FP6/MXFP6, FP4/MXFP4** weight+activation
  quantization with hardware acceleration in vLLM; NVFP4 model serving is
  documented on MI355. GPTQ/AWQ also work.
- **Consumer (RDNA):** AutoGPTQ, AWQ, GPTQ work, **but no FP8 quantization**
  (that's MI-series only).

---

## 5. Performance vs NVIDIA

The MI350 series is genuinely competitive with NVIDIA Blackwell (B200 /
GB300) on LLM inference. Independent MLPerf and vendor numbers:

**MLPerf Inference v5.1 (Sept 2025), DeepSeek R1, 8-GPU:**
- MI355X (×8): **93,045** — ahead of B200 (×8) at 65,770 and H200 (×8) at 31,383.

**MLPerf Inference v6.0 (April 2026), Llama 2 70B, single node:**
- MI355X vs B200: tied in Offline, ~97 % of B200 in Server, and **~119 % of
  B200 in Interactive** — i.e. AMD ahead on the low-latency scenario.

**AMD-reported (vLLM/SGLang):**
- Up to **1.3× B200** throughput on Llama 3.1 405B (vLLM).
- Up to **1.2× B200** on DeepSeek R1 (SGLang).
- Up to **40 % better tokens-per-dollar** than B200 on Llama 3.1 405B in FP4.

**Where NVIDIA still leads:** on very memory-bandwidth-bound workloads the B200's
8 TB/s + FP4 can pull ahead (the same 8 TB/s the MI355X has, but NVIDIA's kernel
maturity and NVLink fabric help at scale). B200 is roughly 2.5× an H200 per-GPU
on GPT-OSS 120B, largely from FP4 + bandwidth.

### Important caveats
- Many headline multipliers are **vendor-reported** and depend heavily on
  precision, batch size, sequence length, and kernel versions. Treat them as
  directional, not guaranteed.
- **MI350P-specific** independent LLM benchmarks are still scarce; expect it to
  land at roughly half an MI350X given half the memory/bandwidth/compute.
- Real-world results move fast as vLLM/SGLang/ROCm kernels are optimized nearly
  every release.

---

## 6. Ecosystem gaps and pain points

Even in mid-2026, running LLMs on AMD is not friction-free:

1. **"Everything assumes NVIDIA."** Docs, containers, and default install paths
   still assume CUDA; you often need the AMD-specific fork, image, or flag.
2. **Stalled niche tooling.** HuggingFace TEI (text-embeddings-inference) still
   has no merged ROCm support — a genuine blocker for RAG/embedding pipelines
   that depend on it. ONNX Runtime's ROCm story regressed (EP removed in 1.23).
3. **Flash Attention / xformers fragmentation.** AMD's separate FA fork and
   Triton-backend requirement create version-matching headaches, especially on
   consumer cards.
4. **Consumer vs data-center split.** The polished, day-0 experience is for
   MI300/MI350-class hardware. RDNA consumer cards work but lack tensor-core-class
   matrix throughput (e.g. RX 7900 XTX trails RTX 4090 ~30–40 %) and FP8 quant.
5. **Windows.** Serious ML is Linux-only; Windows support is preview-grade.
6. **Kernel maturity.** Some ROCm kernels underperform their theoretical peak or
   the default path until optimized; performance can swing between releases.

Common practical advice for consumer AMD: **treat AMD as supplemental, not a
wholesale NVIDIA replacement.** RDNA cards are excellent price-per-VRAM
(~$25/GB vs ~$67/GB) for Ollama/llama.cpp/ComfyUI; keep NVIDIA for
TEI-dependent or tensor-heavy pipelines. This caution applies far less to
MI350-class data-center deployments, where the stack is much more turnkey.

---

## 7. Practical guidance: running LLMs on AMD today

**If you're deploying MI350-class data-center GPUs (incl. MI350P):**

1. **Use ROCm 7's prebuilt containers.** Start from AMD's official
   ROCm vLLM or SGLang Docker images (they ship day-0 MI350 support) rather than
   building from source.
2. **Pick your serving engine by model:** vLLM for broad model coverage and
   FP4/FP8 quant; SGLang for MoE/DeepSeek-style workloads and structured
   generation.
3. **Exploit the memory.** The MI350P's 144 GB (or 288 GB on OAM parts) lets you
   fit large models on a single GPU — a ~200–250 B model fits on one MI350P,
   avoiding cross-GPU sharding overhead.
4. **Use low precision.** MXFP4/MXFP6/FP8 are hardware-accelerated and where the
   throughput and tokens-per-dollar wins come from; validate accuracy for your
   task.
5. **Right-size the platform.** The MI350P is a passive 600 W card — confirm
   your server chassis provides adequate airflow and 12V-2×6 power, and budget
   for up to 8 per node.

**If you're on consumer AMD (RDNA):**

1. Linux + latest ROCm; use Ollama or llama.cpp for the smoothest path.
2. Expect a ~30–40 % throughput gap vs comparable NVIDIA and no FP8 quant.
3. Verify each tool in your pipeline has real ROCm support before committing
   (especially embeddings/TEI and ONNX).

**Choosing MI350P vs alternatives:**

- **vs MI350X/MI355X (OAM):** choose MI350P when you want CDNA 4 in a standard
  air-cooled PCIe server without an OAM/UBB platform; accept half the
  memory/bandwidth/compute of an MI350X.
- **vs NVIDIA H200 NVL:** MI350P offers more memory and higher theoretical
  FP16/FP8 compute at similar class; NVIDIA offers the deeper, more mature
  software ecosystem and CUDA defaults everywhere.

---

## Sources

**MI350P specs, launch, pricing:**
- [ServeTheHome — AMD Intros Instinct MI350P: CDNA 4 Comes to PCIe Cards](https://www.servethehome.com/amd-intros-instinct-mi350p-accelerator-cdna-4-comes-to-pcie-cards/)
- [Tom's Hardware — AMD announces MI350P PCIe AI accelerator (144GB HBM3E)](https://www.tomshardware.com/pc-components/gpus/amd-announces-mi350p-pcie-ai-accelerator-card-with-144gb-of-hbm3e-roughly-40-percent-faster-in-fp16-and-fp8-theoretical-compute-compared-to-nvidias-h200-nvl-competitor)
- [Wccftech — AMD MI350P, First PCIe Instinct in Four Years](https://wccftech.com/amd-mi350p-first-pcie-instinct-in-four-years-cdna-4-gpu-4-6-pflops-ai-144-gb-hbm3e-600w/)
- [TweakTown — MI350P with 144GB HBM3E and 600W TBP](https://www.tweaktown.com/news/111491/amd-launches-the-instinct-mi350p-gpu-with-144gb-of-hbm3e-and-a-600w-tbp/index.html)
- [VideoCardz — MI350P first 600W PCIe card with 12V-2x6](https://videocardz.com/newz/amd-unveils-instinct-mi350p-with-144gb-memory-its-first-600w-pcie-card-with-12v-2x6-power-connector)
- [Phoronix — AMD Instinct MI350P PCIe Add-In Card](https://www.phoronix.com/review/amd-instinct-mi350p)
- [BigGo Finance — MI350P outpaces H200 NVL by up to 43%](https://finance.biggo.com/news/202605100030_AMD_MI350P_PCIe_GPU_Launches)

**MI350 series / CDNA 4 architecture:**
- [AMD Instinct MI350X GPU datasheet (PDF)](https://www.koicomputers.com/wp-content/uploads/2025/08/amd-instinct-mi350x-gpu-datasheet.pdf)
- [AMD — MI350 Series: A Game Changer for Inference, Training and HPC](https://www.amd.com/en/blogs/2025/amd-instinct-mi350-series-game-changer.html)
- [gpupoet — MI355X specs](https://gpupoet.com/gpu/learn/card/amd-instinct-mi355x)

**ROCm 7 and framework support:**
- [AMD — ROCm 7.0 Software](https://www.amd.com/en/blogs/2025/rocm7-supercharging-ai-and-hpc-infrastructure.html)
- [Wccftech — ROCm 7 Announced: MI350 Support, 3.5x uplift](https://wccftech.com/amd-rocm-7-mi350-support-new-algorithms-models-advanced-features-ai-3-5x-uplift/)
- [ROCm Blogs — ROCm Becomes a First-Class Platform in the vLLM Ecosystem](https://rocm.blogs.amd.com/software-tools-optimization/vllm-omni/README.html)
- [ROCm Blogs — Serving NVFP4 Models on MI355](https://rocm.blogs.amd.com/software-tools-optimization/nvfp4-mi355/README.html)
- [ROCm docs — vLLM inference benchmarking](https://rocm.docs.amd.com/en/latest/how-to/rocm-for-ai/inference/benchmark-docker/vllm.html)
- [ROCm Blogs — ROCm 7.14 / TheRock (SGLang on Radeon)](https://rocm.blogs.amd.com/ecosystems-and-partners/rocm-7.14-blog/README.html)

**Benchmarks vs NVIDIA:**
- [HPCwire — AMD MLPerf Submission Highlights MI355X Gains](https://www.hpcwire.com/off-the-wire/amd-mlperf-submission-highlights-mi355x-gains-multinode-inference-performance/)
- [Spheron — MLPerf Inference v6.0 Results Explained (2026)](https://www.spheron.network/blog/mlperf-inference-v6-benchmark-results-2026/)
- [Wccftech — MLPerf v5.1 Showdown: GB300 & MI355X](https://wccftech.com/mlperf-v5-1-ai-inference-benchmark-showdown-nvidia-blackwell-ultra-gb300-amd-instinct-mi355x/)
- [AMD — Distributed Inference Performance on MI355X](https://www.amd.com/en/developer/resources/technical-articles/2026/distributed-inference-performance-on-instinct-mi355x-gpu.html)

**Pain points / practical guidance:**
- [IDFS AI — AMD GPUs for AI Inference in 2026: What Works, What's Broken](https://idfs.ai/blog/amd-gpus-for-ai-inference-2026)
- [MindStudio — Running Local AI on AMD: ROCm, Ollama, LM Studio (2026)](https://www.mindstudio.ai/blog/running-local-ai-amd-rocm-ollama-lm-studio)
- [llm-tracker.info — AMD GPUs](https://llm-tracker.info/howto/AMD-GPUs)
- [AMD AI Playbooks — Running LLMs on PyTorch with ROCm](https://developer.amd.com/playbooks/pytorch-rocm-llms/)

---

*Disclaimer: Vendor-reported performance multipliers (AMD and NVIDIA alike)
depend on precision, batch size, sequence length, and software versions, and
should be treated as directional. MI350P-specific independent LLM benchmarks
were still limited at the time of writing; figures for the OAM MI350X/MI355X are
the best available proxy.*

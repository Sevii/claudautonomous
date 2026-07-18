// AWS Lambda handler for SES bounce / complaint / delivery notifications.
//
// Wiring:
//   configuration set "transactional"
//     -> Event destination (SNS topic)
//        -> this Lambda subscribed to the topic
//
// Handling bounces and complaints is not optional: AWS will throttle or
// suspend accounts whose bounce rate exceeds ~5% or complaint rate ~0.1%.
// On a hard bounce or any complaint, stop sending to that address.
//
// This example just logs and calls a suppress() stub — replace it with a
// write to your users table / suppression store. Note SES also offers an
// account-level suppression list that can do this automatically; this
// handler is for keeping YOUR database in sync (e.g. flagging the user).

/**
 * @param {import('aws-lambda').SNSEvent} event
 */
export async function handler(event) {
  for (const record of event.Records) {
    let message;
    try {
      message = JSON.parse(record.Sns.Message);
    } catch {
      console.error("Unparseable SNS message; skipping");
      continue;
    }

    // SES v2 event publishing uses eventType; the older SNS notification
    // format uses notificationType. Handle both.
    const type = message.eventType || message.notificationType;

    switch (type) {
      case "Bounce": {
        const bounce = message.bounce;
        const isPermanent = bounce?.bounceType === "Permanent";
        for (const r of bounce?.bouncedRecipients ?? []) {
          console.log(
            `Bounce (${bounce.bounceType}/${bounce.bounceSubType}): ${r.emailAddress}`
          );
          // Only hard-suppress permanent bounces. Transient bounces
          // (mailbox full, greylisting) may succeed on retry.
          if (isPermanent) await suppress(r.emailAddress, "hard-bounce");
        }
        break;
      }

      case "Complaint": {
        const complaint = message.complaint;
        for (const r of complaint?.complainedRecipients ?? []) {
          console.log(`Complaint: ${r.emailAddress}`);
          // Complaints are always terminal — the user hit "spam".
          await suppress(r.emailAddress, "complaint");
        }
        break;
      }

      case "Delivery":
        // Optional: record successful delivery for analytics.
        break;

      default:
        console.log(`Unhandled SES event type: ${type}`);
    }
  }

  return { ok: true };
}

/**
 * Replace with a real write to your data store. Idempotent: it may be
 * called more than once for the same address (SNS is at-least-once).
 */
async function suppress(email, reason) {
  console.log(`SUPPRESS ${email} (${reason})`);
  // e.g. await db.user.update({ where: { email }, data: { emailSuppressed: true, suppressReason: reason } });
}

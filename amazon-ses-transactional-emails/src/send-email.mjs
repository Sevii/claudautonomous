// Minimal transactional-email sender using the Amazon SES API v2.
//
// Prereqs:
//   npm install @aws-sdk/client-sesv2
//   - Domain verified in SES with DKIM (see ../README.md)
//   - A configuration set named "transactional" (or change CONFIG_SET)
//   - Credentials available via the standard AWS chain (env vars, ~/.aws,
//     or an IAM role if running on AWS)
//
// Usage:
//   AWS_REGION=us-east-1 \
//   SES_FROM="no-reply@yourwriting.com" \
//   node send-email.mjs recipient@example.com

import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";

const REGION = process.env.AWS_REGION || "us-east-1";
const FROM = process.env.SES_FROM || "no-reply@yourwriting.com";
const REPLY_TO = process.env.SES_REPLY_TO || "hello@yourwriting.com";
const CONFIG_SET = process.env.SES_CONFIG_SET || "transactional";

const ses = new SESv2Client({ region: REGION });

/**
 * Send one transactional email. Always includes a plain-text part.
 *
 * @param {object} opts
 * @param {string} opts.to        Recipient address
 * @param {string} opts.subject   Subject line
 * @param {string} opts.html      HTML body
 * @param {string} opts.text      Plain-text body (deliverability + fallback)
 * @returns {Promise<string>}     The SES MessageId
 */
export async function sendTransactionalEmail({ to, subject, html, text }) {
  const command = new SendEmailCommand({
    FromEmailAddress: FROM,
    ReplyToAddresses: [REPLY_TO],
    Destination: { ToAddresses: [to] },
    // Attaching every send to a configuration set is what wires up
    // bounce/complaint event publishing and reputation tracking.
    ConfigurationSetName: CONFIG_SET,
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: html, Charset: "UTF-8" },
          Text: { Data: text, Charset: "UTF-8" },
        },
      },
    },
  });

  const { MessageId } = await ses.send(command);
  return MessageId;
}

// --- Demo when run directly ---------------------------------------------
const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const to = process.argv[2];
  if (!to) {
    console.error("Usage: node send-email.mjs <recipient@example.com>");
    process.exit(1);
  }

  try {
    const id = await sendTransactionalEmail({
      to,
      subject: "Your password reset link",
      html:
        "<p>Hi,</p><p>Click <a href=\"https://yourwriting.com/reset?token=demo\">" +
        "here</a> to reset your password. This link expires in 30 minutes.</p>" +
        "<p>If you didn't request this, you can ignore this email.</p>",
      text:
        "Hi,\n\nReset your password: https://yourwriting.com/reset?token=demo\n" +
        "This link expires in 30 minutes.\n\n" +
        "If you didn't request this, you can ignore this email.\n",
    });
    console.log(`Sent. MessageId: ${id}`);
  } catch (err) {
    console.error("Send failed:", err.name, "-", err.message);
    process.exit(1);
  }
}

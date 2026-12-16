/**
 * Builds a plain RFC 2822 email (text body plus attachments) for Gmail's
 * drafts endpoint. Pure, so it is unit-tested without Google.
 */
export type MailAttachment = { fileName: string; contentType: string; bytes: Uint8Array };
export type DraftEmail = { to: string[]; subject: string; body: string; attachments?: MailAttachment[]; replyTo?: string | null };

/** RFC 2047 encoded-word for headers that aren't plain ASCII (subjects, file names). */
export function encodeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

/** Base64 split into 76-character lines, as MIME expects. */
function wrapped(bytes: Uint8Array | string): string {
  const base64 = Buffer.from(typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes).toString("base64");
  return base64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

const clean = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

export function buildMimeMessage(email: DraftEmail, boundary = `rooster-${crypto.randomUUID()}`): string {
  const headers = [
    email.to.length ? `To: ${email.to.map(clean).join(", ")}` : null,
    email.replyTo ? `Reply-To: ${clean(email.replyTo)}` : null,
    `Subject: ${encodeHeader(clean(email.subject))}`,
    "MIME-Version: 1.0",
  ].filter(Boolean);
  const textPart = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", wrapped(email.body)].join("\r\n");
  const attachments = email.attachments ?? [];
  if (!attachments.length) return [...headers, textPart].join("\r\n");
  const parts = [
    textPart,
    ...attachments.map((file) => {
      const name = encodeHeader(clean(file.fileName).replace(/"/g, ""));
      return [
        `Content-Type: ${file.contentType}; name="${name}"`,
        `Content-Disposition: attachment; filename="${name}"`,
        "Content-Transfer-Encoding: base64",
        "",
        wrapped(file.bytes),
      ].join("\r\n");
    }),
  ];
  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    ...parts.map((part) => `--${boundary}\r\n${part}`),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

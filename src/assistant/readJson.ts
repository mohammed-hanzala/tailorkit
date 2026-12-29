/** A problem with a pasted reply, worded for the user. */
export class ReplyError extends Error {}

export const MAX_REPLY_LENGTH = 200_000;

/** Finds the JSON in a pasted reply, which may have text or code fences around it. */
export function readJson(reply: string): unknown {
  if (reply.length > MAX_REPLY_LENGTH) throw new ReplyError("This reply is too long.");
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start === -1 || end < start) {
    throw new ReplyError("There’s no JSON in this reply. Copy the whole code block from the chat.");
  }
  const json = reply.slice(start, end + 1);
  // Some chats add trailing commas, which JSON doesn't allow.
  for (const candidate of [json, json.replace(/,(\s*[}\]])/g, "$1")]) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next form.
    }
  }
  throw new ReplyError("This reply is cut off or damaged. Copy it again, or ask the chat to “send only the JSON”.");
}

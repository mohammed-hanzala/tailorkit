import type { ActionResult } from "./actionResult.ts";

export function ActionMessage({ error, message }: ActionResult) {
  if (error) return <p className="error" role="alert">{error}</p>;
  if (message) return <p className="success" role="status">{message}</p>;
  return null;
}

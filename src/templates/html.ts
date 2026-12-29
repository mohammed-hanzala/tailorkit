const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPES[character]!);
}

/** Markup that is already safe to embed. Only `html` and `raw` create it. */
export class SafeHtml {
  constructor(readonly value: string) {}
}

type HtmlValue = SafeHtml | string | false | undefined | readonly HtmlValue[];

function toHtml(value: HtmlValue): string {
  if (value === undefined || value === false) return "";
  if (value instanceof SafeHtml) return value.value;
  if (typeof value === "string") return escapeHtml(value);
  return value.map(toHtml).join("");
}

/** Tagged template that escapes every interpolated string, so resume text can't inject markup. */
export function html(strings: TemplateStringsArray, ...values: HtmlValue[]): SafeHtml {
  return new SafeHtml(
    strings.reduce((result, part, index) => result + toHtml(values[index - 1]) + part),
  );
}

/** Marks trusted, app-authored content (such as a stylesheet) as safe. Never pass user text. */
export function raw(value: string): SafeHtml {
  return new SafeHtml(value);
}

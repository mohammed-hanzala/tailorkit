import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bullet, Resume } from "../resume/schema.ts";
import { html, raw, type SafeHtml } from "./html.ts";

/** Pieces that templates share. How they look is up to each template's stylesheet. */

export interface FontFile {
  family: string;
  file: string;
  weight?: number;
  style?: "normal" | "italic";
}

/** Combines a template's fonts and its CSS file. Paths are relative to `src/templates/<folder>`. */
export function loadStylesheet(folder: string, cssFile: string, fonts: FontFile[]): string {
  // Resolved from the project root because bundlers rewrite `import.meta.url`.
  const read = (name: string) => readFileSync(join(process.cwd(), "src/templates", folder, name));

  // Fonts are inlined so that rendering never depends on the network or installed fonts.
  const faces = fonts.map(({ family, file, weight = 400, style = "normal" }) => {
    const data = read(`fonts/${file}`).toString("base64");
    // Identical metrics for every face keep the baseline steady when styles mix on one line.
    return `@font-face {
    font-family: "${family}"; font-weight: ${weight}; font-style: ${style};
    src: url(data:font/ttf;base64,${data}) format("truetype");
    ascent-override: 80%; descent-override: 20%; line-gap-override: 0%;
  }`;
  });
  return [...faces, read(cssFile).toString("utf8")].join("\n");
}

type Content = SafeHtml | undefined;

export function section(title: string, className: string, content: readonly Content[]): Content {
  const filled = content.filter((part) => part !== undefined);
  if (filled.length === 0) return undefined;
  return html`<section class="${className}"><h2>${title}</h2>${filled}</section>`;
}

/** A line with left-aligned content and an optional right-aligned note. */
export function row(left: SafeHtml | string | undefined, right?: string): Content {
  if (!left && !right) return undefined;
  return html`<div class="row"><div>${left}</div>${right && html`<div class="aside">${right}</div>`}</div>`;
}

export function bulletList(bullets: readonly Bullet[]): Content {
  if (bullets.length === 0) return undefined;
  return html`<ul>${bullets.map(({ id, text }) => html`<li data-bullet-id="${id}">${text}</li>`)}</ul>`;
}

export function skillLines(skills: Resume["skills"]): SafeHtml[] {
  return skills.map((group) => html`<p><b>${group.category}:</b> ${group.skills.join(", ")}</p>`);
}

/** The contact details on one centered or left-aligned line, which wraps if needed. */
export function contactLine(contacts: Resume["contacts"]): Content {
  if (contacts.length === 0) return undefined;
  const items = contacts.map(({ text, url }, index) => {
    const separator = index > 0 && html` <span class="separator">|</span> `;
    return html`${separator}${url ? html`<a href="${url}">${text}</a>` : text}`;
  });
  return html`<p class="contacts">${items}</p>`;
}

export function documentPage(resume: Resume, stylesheet: string, body: readonly Content[]): string {
  return html`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${resume.name} – Resume</title><style>${raw(stylesheet)}</style></head>
<body>${body}</body>
</html>`.value;
}

import type { Resume } from "../../resume/schema.ts";
import { html, type SafeHtml } from "../html.ts";
import { bulletList, documentPage, loadStylesheet, row, section, skillLines } from "../parts.ts";
import type { ResumeTemplate } from "../template.ts";

const CONTACTS_PER_ROW = 3;

const stylesheet = loadStylesheet("classic", "classic.css", [
  { family: "TailorKit Sans", file: "tailorkit-sans10-regular.ttf" },
  { family: "TailorKit Sans", file: "tailorkit-sans10-bold.ttf", weight: 700 },
  { family: "TailorKit Sans", file: "tailorkit-sans10-oblique.ttf", style: "italic" },
  { family: "TailorKit Sans 9", file: "tailorkit-sans9-regular.ttf" },
  { family: "TailorKit Bullet", file: "tailorkit-roman10-bullet.ttf" },
]);

function header({ name, contacts }: Resume) {
  const items = contacts.map(({ text, url }) => {
    const content = html`<span class="dot">•</span>${text}`;
    return url
      ? html`<a class="contact" href="${url}">${content}</a>`
      : html`<span class="contact">${content}</span>`;
  });
  const rows: SafeHtml[] = [];
  for (let start = 0; start < items.length; start += CONTACTS_PER_ROW) {
    rows.push(html`<div class="contacts">${items.slice(start, start + CONTACTS_PER_ROW)}</div>`);
  }
  return html`<header><h1>${name}</h1>${rows}</header>`;
}

function render(resume: Resume): string {
  const { summary, education, skills, experience, projects, certifications, achievements } = resume;

  return documentPage(resume, stylesheet, [
    header(resume),
    section("Summary", "summary", summary ? [html`<p>${summary}</p>`] : []),
    section(
      "Education",
      "education",
      education.map(
        ({ title, dates, subtitle, score }) =>
          html`<article>${row(html`<h3>${title}</h3>`, dates)}${row(subtitle, score)}</article>`,
      ),
    ),
    section("Technical Skills", "skills", skillLines(skills)),
    section(
      "Experience",
      "experience",
      experience.map(({ role, organization, dates, subtitle, bullets }) => {
        const title = organization ? `${role} – ${organization}` : role;
        return html`<article>${row(html`<h3>${title}</h3>`, dates)}${row(subtitle)}${bulletList(bullets)}</article>`;
      }),
    ),
    section(
      "Projects",
      "projects",
      projects.map(({ name, technologies, bullets }) => {
        const stack = technologies.length > 0 && html` <i>— ${technologies.join(", ")}</i>`;
        return html`<article><div><h3>${name}</h3>${stack}</div>${bulletList(bullets)}</article>`;
      }),
    ),
    section("Certifications", "certifications", [bulletList(certifications)]),
    section("Achievements", "achievements", [bulletList(achievements)]),
  ]);
}

export const classicTemplate: ResumeTemplate = {
  id: "classic",
  version: 1,
  // Must agree with classic.css: the @page margin, --line plus --item-gap, and half the leading plus the descent.
  layout: { bottomMarginPt: 35.43, bulletHeightPt: 12.951, belowBaselinePt: 2.989 },
  render,
};

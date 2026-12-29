import type { Resume } from "../../resume/schema.ts";
import { html } from "../html.ts";
import { bulletList, contactLine, documentPage, loadStylesheet, row, section, skillLines } from "../parts.ts";
import type { ResumeTemplate } from "../template.ts";

const stylesheet = loadStylesheet("modern", "modern.css", [
  { family: "Resume Sans", file: "LiberationSans-Regular.ttf" },
  { family: "Resume Sans", file: "LiberationSans-Bold.ttf", weight: 700 },
  { family: "Resume Sans", file: "LiberationSans-Italic.ttf", style: "italic" },
]);

/** Left-aligned with a touch of color. Skills come first, which suits technical jobs. */
function render(resume: Resume): string {
  const { name, contacts, summary, education, skills, experience, projects, certifications, achievements } = resume;

  return documentPage(resume, stylesheet, [
    html`<header><h1>${name}</h1>${contactLine(contacts)}</header>`,
    section("Summary", "summary", summary ? [html`<p>${summary}</p>`] : []),
    section("Skills", "skills", skillLines(skills)),
    section(
      "Experience",
      "experience",
      experience.map(({ role, organization, dates, subtitle, bullets }) => {
        const title = html`<h3>${role}</h3>${organization && html`<span class="employer"> – ${organization}</span>`}`;
        return html`<article>${row(title, dates)}${subtitle && html`<p class="note">${subtitle}</p>`}${bulletList(bullets)}</article>`;
      }),
    ),
    section(
      "Projects",
      "projects",
      projects.map(({ name: title, technologies, bullets }) => {
        const stack = technologies.length > 0 && html`<span class="note"> – ${technologies.join(", ")}</span>`;
        return html`<article><div><h3>${title}</h3>${stack}</div>${bulletList(bullets)}</article>`;
      }),
    ),
    section(
      "Education",
      "education",
      education.map(
        ({ title, dates, subtitle, score }) =>
          html`<article>${row(html`<h3>${title}</h3>`, dates)}${row(subtitle, score)}</article>`,
      ),
    ),
    section("Certifications", "certifications", [bulletList(certifications)]),
    section("Achievements", "achievements", [bulletList(achievements)]),
  ]);
}

export const modernTemplate: ResumeTemplate = {
  id: "modern",
  version: 1,
  // Must agree with modern.css: the @page margin, --line plus --item-gap, and half the leading plus the descent.
  layout: { bottomMarginPt: 36, bulletHeightPt: 13.75, belowBaselinePt: 3.4 },
  render,
};

import type { Resume } from "../../resume/schema.ts";
import { html } from "../html.ts";
import { bulletList, contactLine, documentPage, loadStylesheet, row, section, skillLines } from "../parts.ts";
import type { ResumeTemplate } from "../template.ts";

const stylesheet = loadStylesheet("formal", "formal.css", [
  { family: "Resume Serif", file: "STIXGeneral.ttf" },
  { family: "Resume Serif", file: "STIXGeneralBol.ttf", weight: 700 },
  { family: "Resume Serif", file: "STIXGeneralItalic.ttf", style: "italic" },
]);

/** A traditional serif page. Experience comes first, with the employer above the role. */
function render(resume: Resume): string {
  const { name, contacts, summary, education, skills, experience, projects, certifications, achievements } = resume;

  return documentPage(resume, stylesheet, [
    html`<header><h1>${name}</h1>${contactLine(contacts)}</header>`,
    section("PROFILE", "summary", summary ? [html`<p>${summary}</p>`] : []),
    section(
      "EXPERIENCE",
      "experience",
      experience.map(({ role, organization, dates, subtitle, bullets }) => {
        const heading = organization
          ? html`${row(html`<h3>${organization}</h3>`, dates)}<p class="role">${role}</p>`
          : row(html`<h3>${role}</h3>`, dates);
        return html`<article>${heading}${subtitle && html`<p>${subtitle}</p>`}${bulletList(bullets)}</article>`;
      }),
    ),
    section(
      "PROJECTS",
      "projects",
      projects.map(({ name: title, technologies, bullets }) => {
        const stack = technologies.length > 0 && html`<i> – ${technologies.join(", ")}</i>`;
        return html`<article><div><h3>${title}</h3>${stack}</div>${bulletList(bullets)}</article>`;
      }),
    ),
    section(
      "EDUCATION",
      "education",
      education.map(
        ({ title, dates, subtitle, score }) =>
          html`<article>${row(html`<h3>${title}</h3>`, dates)}${row(subtitle, score)}</article>`,
      ),
    ),
    section("SKILLS", "skills", skillLines(skills)),
    section("CERTIFICATIONS", "certifications", [bulletList(certifications)]),
    section("ACHIEVEMENTS", "achievements", [bulletList(achievements)]),
  ]);
}

export const formalTemplate: ResumeTemplate = {
  id: "formal",
  version: 1,
  // Must agree with formal.css: the @page margin, --line plus --item-gap, and half the leading plus the descent.
  layout: { bottomMarginPt: 36, bulletHeightPt: 13.25, belowBaselinePt: 3.1 },
  render,
};

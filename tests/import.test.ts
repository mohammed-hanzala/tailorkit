import { readdir, readFile } from "node:fs/promises";
import { strToU8, zipSync } from "fflate";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { buildImportPrompt, readImportReply } from "../src/assistant/importChat.ts";
import { findAddedTexts, findUnplacedLines } from "../src/import/compare.ts";
import { importFile, importText } from "../src/import/readResume.ts";
import { reuseIds } from "../src/import/reuseIds.ts";
import { profileToResume, type Profile } from "../src/profile/schema.ts";
import { escapeHtml } from "../src/templates/html.ts";

let browser: Browser;
const resumes = new Map<string, string>();

beforeAll(async () => {
  browser = await chromium.launch();
  for (const folder of ["evals/resumes/dev", "evals/resumes/unseen"]) {
    for (const file of (await readdir(folder)).filter((name) => name.endsWith(".txt"))) {
      resumes.set(file.replace(".txt", ""), await readFile(`${folder}/${file}`, "utf8"));
    }
  }
});

afterAll(async () => {
  await browser?.close();
});

/** A profile without its random IDs, for comparing. */
const content = (profile: Profile) => JSON.parse(JSON.stringify(profileToResume(profile), (key, value) => (key === "id" ? undefined : value)));

async function print(body: string, css = ""): Promise<Uint8Array> {
  const page = await browser.newPage();
  await page.setContent(`<style>body { font: 11pt/1.35 Arial; margin: 0 } p { margin: 0 } .gap { height: 11pt }
    .row { display: flex; justify-content: space-between } ul { margin: 0; padding-left: 18pt } ${css}</style>${body}`);
  const pdf = await page.pdf({ format: "A4", margin: { top: "15mm", bottom: "15mm", left: "15mm", right: "15mm" } });
  await page.close();
  return pdf;
}

const toHtml = (text: string) =>
  text
    .split("\n")
    .map((line) => {
      if (!line) return `<div class="gap"></div>`;
      if (line.startsWith("• ")) return `<ul><li>${escapeHtml(line.slice(2))}</li></ul>`;
      if (line.includes("\t")) return `<div class="row">${line.split("\t").map((part) => `<span>${escapeHtml(part)}</span>`).join("")}</div>`;
      return `<p>${escapeHtml(line)}</p>`;
    })
    .join("");

describe("PDF files", () => {
  test.each([
    ["a wide page", "", []],
    ["narrow, justified text", `body { width: 145mm; text-align: justify; font-family: Georgia } li { list-style: none } li::before { content: "• " }`, ["project-manager", "electrician"]],
  ])("sort the same as their text: %s", async (_name, css, ambiguous: string[]) => {
    for (const [name, resume] of resumes) {
      // Sentences on their own lines without bullets look just like one wrapped paragraph.
      if (ambiguous.includes(name)) continue;
      const pasted = importText(resume);
      const printed = await importFile(await print(toHtml(pasted.text), css));
      expect(content(printed.profile), name).toEqual(content(pasted.profile));
    }
  });

  test("keep a sidebar apart from the main column", async () => {
    const pdf = await print(`<div style="display:flex; gap: 10mm">
      <div style="width: 50mm"><p>Skills</p><ul><li>Python</li><li>Data visualisation with several different tools</li></ul></div>
      <div style="flex: 1"><p>Experience</p><div class="row"><span>Data Analyst, Fernlea Ltd</span><span>2020 – 2023</span></div>
      <ul><li>Built weekly reports that the whole sales team used to plan their visits to shops around the country</li></ul></div></div>`);
    const { profile } = await importFile(pdf);
    expect(profile.skills[0]!.skills).toEqual(["Python", "Data visualisation with several different tools"]);
    expect(profile.experience).toMatchObject([{ role: "Data Analyst", organization: "Fernlea Ltd", dates: "2020 – 2023" }]);
    expect(profile.experience[0]!.bullets).toHaveLength(1);
  });

  test("keep the address behind a link", async () => {
    const pdf = await print(`<p>Ada Quill</p><p>ada@example.com | <a href="https://example.com/ada">Portfolio</a> | <a href="ftp://example.com/">Files</a></p>
      <p>Skills</p><p>Python, SQL, Excel, Tableau</p>`);
    expect(content((await importFile(pdf)).profile).contacts).toEqual([
      { text: "ada@example.com", url: "mailto:ada@example.com" },
      { text: "Portfolio", url: "https://example.com/ada" },
      { text: "Files" },
    ]);
  });

  test("explain when there's no text to read", async () => {
    await expect(importFile(await print(`<svg width="200" height="200"><rect width="200" height="200"/></svg>`))).rejects.toThrow("scan");
    await expect(importFile(strToU8("%PDF-1.7 nonsense"))).rejects.toThrow("damaged");
  });
});

describe("Word documents", () => {
  const paragraph = (text: string) => {
    const isBullet = text.startsWith("• ");
    const runs = text.replace(/^• /, "").split("\t").map((part) => `<w:r><w:t xml:space="preserve">${escapeHtml(part)}</w:t></w:r>`);
    const list = isBullet ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>` : "";
    return `<w:p><w:pPr>${list}<w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr>${runs.join("<w:r><w:tab/></w:r>")}</w:p>`;
  };
  const docx = (body: string, extra: Record<string, string> = {}) =>
    zipSync({
      "word/document.xml": strToU8(`<w:document><w:body>${body}</w:body></w:document>`),
      ...Object.fromEntries(Object.entries(extra).map(([name, xml]) => [name, strToU8(xml)])),
    });

  test("sort the same as their text", async () => {
    for (const [name, resume] of resumes) {
      const pasted = importText(resume);
      const read = await importFile(docx(pasted.text.split("\n").map(paragraph).join("")));
      expect(content(read.profile), name).toEqual(content(pasted.profile));
    }
  });

  test("read headers, links, tables and text boxes once", async () => {
    const body = `
      <w:p><w:hyperlink r:id="r1"><w:r><w:t>Portfolio</w:t></w:r></w:hyperlink><w:r><w:t> | ada@example.com</w:t></w:r></w:p>
      ${paragraph("Experience")}
      <w:tbl><w:tr><w:tc>${paragraph("Editor, Quill &amp; Co")}</w:tc><w:tc>${paragraph("2019 – 2022")}</w:tc></w:tr></w:tbl>
      ${paragraph("• Edited three books a year")}
      <w:p><w:r><mc:AlternateContent><mc:Choice><w:txbxContent>${paragraph("Skills")}${paragraph("Proofreading, Layout")}</w:txbxContent></mc:Choice>
      <mc:Fallback><w:txbxContent>${paragraph("Skills")}${paragraph("Proofreading, Layout")}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r></w:p>`;
    const { profile } = await importFile(
      docx(body, {
        "word/header1.xml": `<w:hdr>${paragraph("Ada Quill")}</w:hdr>`,
        "word/_rels/document.xml.rels": `<Relationships><Relationship Id="r1" Target="https://example.com/ada" TargetMode="External"/></Relationships>`,
      }),
    );
    expect(content(profile)).toMatchObject({
      name: "Ada Quill",
      contacts: [{ text: "Portfolio", url: "https://example.com/ada" }, { text: "ada@example.com" }],
      experience: [{ role: "Editor", dates: "2019 – 2022", bullets: [{ text: "Edited three books a year" }] }],
      skills: [{ category: "Skills", skills: ["Proofreading", "Layout"] }],
    });
  });

  test("are refused when they're too big, damaged or something else", async () => {
    const bomb = docx("", { "word/header1.xml": " ".repeat(21 * 1024 * 1024) });
    expect(bomb.length).toBeLessThan(100_000);
    await expect(importFile(bomb)).rejects.toThrow("too large");
    await expect(importFile(zipSync({ "notes.txt": strToU8("hi") }))).rejects.toThrow("isn’t a Word document");
    await expect(importFile(docx("<w:p/>").slice(0, 60))).rejects.toThrow("damaged");
    await expect(importFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]))).rejects.toThrow("old or password-protected");
    await expect(importFile(strToU8("plain text"))).rejects.toThrow("Choose a PDF");
    await expect(importFile(new Uint8Array(6 * 1024 * 1024))).rejects.toThrow("5 MB");
  });
});

describe("comparing with the original", () => {
  test("highlights lines the profile lacks, and stops once they're added", () => {
    const { text, profile } = importText(resumes.get("devops-wrapped")!);
    const lines = text.split("\n");
    const unplaced = (current: Profile) => [...findUnplacedLines(lines, current)].map((index) => lines[index]);
    expect(unplaced(profile)).toEqual(["Fell running, sourdough"]);

    const withoutJob = { ...profile, experience: profile.experience.slice(1) };
    expect(unplaced(withoutJob).some((line) => line!.includes("Kubernetes, which cut"))).toBe(true);
    const withHobby = { ...profile, achievements: [{ id: "a", text: "Fell running and sourdough" }] };
    expect(unplaced(withHobby)).toEqual([]);
  });

  test("finds wording that isn't in the original", () => {
    const { text, profile } = importText(resumes.get("web-developer")!);
    expect(findAddedTexts(text, profile)).toEqual([]);
    const [job, ...others] = profile.experience;
    const invented = { ...job!, bullets: [{ id: "x", text: "Rebuilt the booking form in React, cutting drop-offs by 48%." }] };
    expect(findAddedTexts(text, { ...profile, experience: [invented, ...others] })).toEqual([invented.bullets[0]!.text]);
  });

  test("a second import keeps the IDs that applications refer to", () => {
    const first = importText(resumes.get("cs-student")!).profile;
    const second = importText(resumes.get("cs-student")!.replace("Wrote integration tests", "Added integration tests")).profile;
    const merged = reuseIds(second, first);
    expect(merged.projects[0]!.id).toBe(first.projects[0]!.id);
    expect(merged.projects[0]!.bullets[0]!.id).toBe(first.projects[0]!.bullets[0]!.id);
    expect(merged.projects[0]!.bullets[1]!.id).not.toBe(first.projects[0]!.bullets[1]!.id);
  });
});

describe("AI chat option", () => {
  test("leaves out the name, contact details and references of every example", () => {
    for (const [name, resume] of resumes) {
      const { text, profile } = importText(`${resume}\nReferences\nJo Vale, jo.vale@example.com, 202 555 0100\n`);
      const prompt = buildImportPrompt(text, profile);
      for (const secret of [profile.name, "example.com", "Jo Vale", "555", ...profile.contacts.map((contact) => contact.text).filter((contact) => /[\d@]/.test(contact))]) {
        expect(prompt, `${name}: ${secret}`).not.toContain(secret);
      }
      for (const { role, dates } of profile.experience) {
        expect(prompt).toContain(role);
        expect(prompt).toContain(dates);
      }
    }
  });

  test("keeps the contact details when a reply is used, and explains bad replies", () => {
    const { profile } = importText(resumes.get("chef")!);
    const reply = 'Sure!\n```json\n{"experience":[{"role":"Head Chef","dates":null,"bullets":["Plan a menu"]}],"skills":[{"category":"Kitchen","skills":["Stock control",]}]}\n```';
    expect(content(readImportReply(reply, profile))).toMatchObject({
      name: "Amara Lindqvist",
      contacts: content(profile).contacts,
      experience: [{ role: "Head Chef", bullets: [{ text: "Plan a menu" }] }],
      skills: [{ category: "Kitchen", skills: ["Stock control"] }],
    });
    expect(() => readImportReply("Sorry, I can't", profile)).toThrow("no JSON");
    expect(() => readImportReply('{"experience":[]}', profile)).toThrow("nothing to import");
  });
});

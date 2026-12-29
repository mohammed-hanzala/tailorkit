"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ReplyError } from "../../../assistant/readJson.ts";
import { importReply } from "../../../assistant/reply.ts";
import { changeApplication, type Application } from "../../../db/applications.ts";
import type { ActionResult } from "../../actionResult.ts";
import { getDatabase } from "../../../db/client.ts";
import { addProfileSkill } from "../../../db/profiles.ts";
import { deleteVersion, saveVersion } from "../../../db/versions.ts";
import { offlineClient } from "../../../llm/offline.ts";
import { analyzeJob, rematch } from "../../../matching/analyze.ts";
import { isSameSkill } from "../../../matching/skillNames.ts";
import type { Analysis, Match } from "../../../matching/types.ts";
import { requireUserId } from "../../../server/currentUser.ts";
import { loadTailoredApplication, renderResume, toResume, toVersionContent } from "../../../server/tailoredApplication.ts";
import { fitToPage, oldestExtrasFirst } from "../../../tailoring/fitting.ts";
import { listLines } from "../../../tailoring/lines.ts";
import { needsConfirming } from "../../../tailoring/review.ts";
import { isTemplateId } from "../../../templates/catalog.ts";
import { editSchema, skillAnswerSchema, type SkillAnswer, type Tailoring } from "../../../tailoring/types.ts";

const NOT_FOUND: ActionResult = { error: "This application no longer exists." };

/** Server actions can be called directly, so arguments are checked even though the types look safe. */
const idSchema = z.uuid();
const keySchema = z.string().min(1).max(200);

async function save(
  id: string,
  change: (application: Application) => Partial<Pick<Application, "analysis" | "tailoring" | "templateId">>,
): Promise<ActionResult> {
  const saved = await changeApplication(await getDatabase(), await requireUserId(), idSchema.parse(id), change);
  if (!saved) return NOT_FOUND;
  revalidatePath("/", "layout");
  return {};
}

const changeTailoring = (id: string, change: (tailoring: Tailoring) => Partial<Tailoring>) =>
  save(id, ({ tailoring }) => ({ tailoring: { ...tailoring, ...change(tailoring) } }));

function without<Value>(record: Record<string, Value>, key: string): Record<string, Value> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

/** Records the answer to "do you have this?", or clears it. */
export async function answerSkill(id: string, matchId: string, answer: SkillAnswer | null): Promise<ActionResult> {
  const key = keySchema.parse(matchId);
  const checked = skillAnswerSchema.nullable().parse(answer);
  return changeTailoring(id, ({ answers }) => ({
    answers: checked ? { ...answers, [key]: checked } : without(answers, key),
  }));
}

/** Copies a confirmed skill to the master profile, so that future applications have it too. */
export async function saveSkillToProfile(id: string, matchId: string): Promise<ActionResult> {
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;
  const answer = loaded.application.tailoring.answers[matchId];
  if (!answer?.have || !answer.listed) return { error: "Say that you have this skill and choose a group first." };

  const db = await getDatabase();
  const userId = await requireUserId();
  const versions = await addProfileSkill(db, userId, answer.listed);
  if (!versions) return { error: "Your profile no longer exists." };

  // This application already has the skill, so it doesn't need comparing with the profile again.
  await changeApplication(db, userId, id, ({ profileVersion }) =>
    profileVersion === versions.before ? { profileVersion: versions.after } : {},
  );
  revalidatePath("/", "layout");
  return {};
}

export async function removeRequirement(id: string, matchId: string): Promise<ActionResult> {
  return save(id, ({ analysis, tailoring }) => ({
    analysis: { ...analysis, matches: analysis.matches.filter((match) => match.id !== matchId) },
    tailoring: { ...tailoring, answers: without(tailoring.answers, matchId) },
  }));
}

/** Adds a requirement the rules missed. It must be in the job description, like all the others. */
export async function addRequirement(id: string, name: string): Promise<ActionResult> {
  const label = z.string().trim().min(1).max(100).safeParse(name);
  if (!label.success) return { error: "Type a skill or requirement, up to 100 characters." };
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;
  const { application, profile } = loaded;

  const start = application.jobDescription.toLowerCase().indexOf(label.data.toLowerCase());
  if (start === -1) return { error: `“${label.data}” isn’t in the job description. Type it as it appears there.` };
  if (application.analysis.matches.some((match) => match.anyOf.some((skill) => isSameSkill(skill, label.data)))) {
    return { error: `“${label.data}” is already on the list.` };
  }

  const quote = application.jobDescription.slice(start, start + label.data.length);
  const requirement: Match = {
    id: crypto.randomUUID(),
    label: label.data,
    anyOf: [label.data],
    importance: "required",
    qualifier: null,
    quote,
    status: "missing",
    evidence: null,
    note: null,
  };
  const single = { provider: application.analysis.provider, matches: [requirement], unverifiedCount: 0 };
  const { matches } = await rematch(single, profile, offlineClient);
  return save(id, ({ analysis }) => ({ analysis: { ...analysis, matches: [...analysis.matches, ...matches] } }));
}

export async function setHidden(id: string, lineId: string, isHidden: boolean): Promise<ActionResult> {
  const key = keySchema.parse(lineId);
  return changeTailoring(id, ({ hidden }) => {
    const others = hidden.filter((other) => other !== key);
    return { hidden: isHidden ? [...others, key] : others };
  });
}

export async function showAllLines(id: string): Promise<ActionResult> {
  return changeTailoring(id, () => ({ hidden: [] }));
}

/** Saves new wording. New claims still have to be confirmed before the resume can be exported. */
export async function saveEdit(id: string, lineId: string, text: string): Promise<ActionResult> {
  const loaded = await loadTailoredApplication(id);
  const line = loaded && listLines(loaded.profile).find((candidate) => candidate.id === lineId);
  if (!line) return { error: "This line is no longer in your profile. Reload the page." };

  const edit = editSchema.safeParse({ original: line.text, text, isConfirmed: false });
  if (!edit.success) return { error: edit.error.issues[0]!.message };
  return changeTailoring(id, ({ edits, suggestions }) => ({
    edits: edit.data.text === line.text ? without(edits, lineId) : { ...edits, [lineId]: edit.data },
    suggestions: suggestions[lineId] === edit.data.text ? without(suggestions, lineId) : suggestions,
  }));
}

/** Records that the user vouches for a line. The text is included in case it changed in another tab. */
export async function confirmEdit(id: string, lineId: string, text: string): Promise<ActionResult> {
  return changeTailoring(id, ({ edits }) => {
    const edit = edits[lineId];
    return edit?.text === text ? { edits: { ...edits, [lineId]: { ...edit, isConfirmed: true } } } : {};
  });
}

export async function dismissSuggestion(id: string, text: string): Promise<ActionResult> {
  const dismissed = z.string().max(1000).parse(text);
  return changeTailoring(id, (tailoring) => ({ dismissed: [...tailoring.dismissed, dismissed] }));
}

export async function chooseTemplate(id: string, templateId: string): Promise<ActionResult> {
  if (!isTemplateId(templateId)) return { error: "This template doesn’t exist." };
  return save(id, () => ({ templateId }));
}

/**
 * Hides lines until the resume fits on one page, measuring the real PDF each time. The least relevant go
 * first, or for a general resume, extra bullet points of the oldest jobs.
 */
export async function fitOnePage(id: string): Promise<ActionResult> {
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;
  const { lines, profile, application } = loaded;
  const isGeneral = application.kind === "general";

  const fitsWithHidden = async (ids: string[]) => {
    const adjusted = lines.map((line) => (ids.includes(line.id) ? { ...line, isHidden: true } : line));
    const { info } = await renderResume(toResume({ ...loaded, lines: adjusted }), application.templateId);
    return info.pageCount === 1;
  };
  const toHide = await fitToPage(lines, fitsWithHidden, isGeneral ? oldestExtrasFirst(profile, lines) : undefined);

  if (!toHide) {
    return { error: "Hiding lines isn’t enough to fit one page. Shorten your profile’s summary, skills or education." };
  }
  if (toHide.length === 0) return { message: "Already fits on one page." };
  const result = await changeTailoring(id, ({ hidden }) => ({ hidden: [...new Set([...hidden, ...toHide])] }));
  const count = toHide.length === 1 ? "1 line" : `${toHide.length} lines`;
  if (result.error) return result;
  return { message: isGeneral ? `Hid ${count}. Check that you’re happy with what’s left.` : `Hid the ${count} least relevant to this job.` };
}

const isUserAdded = ({ id }: Match) => z.uuid().safeParse(id).success;

/** Swaps in new requirements, keeping ones the user added and answers that still apply. */
function replaceAnalysis({ analysis: before, tailoring }: Application, after: Analysis) {
  const isSame = (a: Match) => (b: Match) => isSameSkill(a.label, b.label);
  const added = before.matches.filter((match) => isUserAdded(match) && !after.matches.some(isSame(match)));
  const matches = [...after.matches, ...added];
  const answers = Object.fromEntries(
    matches.flatMap((match) => {
      const earlier = before.matches.find(isSame(match));
      const answer = earlier && tailoring.answers[earlier.id];
      return answer ? [[match.id, answer]] : [];
    }),
  );
  return { analysis: { ...after, matches }, tailoring: { ...tailoring, answers } };
}

export async function importReplyAction(id: string, reply: string): Promise<ActionResult> {
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;

  try {
    const { analysis, suggestions } = await importReply(
      z.string().parse(reply),
      loaded.application.jobDescription,
      loaded.profile,
    );
    const result = await save(id, (application) => {
      const updated = analysis ? replaceAnalysis(application, analysis) : application;
      return {
        analysis: updated.analysis,
        tailoring: { ...updated.tailoring, suggestions: { ...updated.tailoring.suggestions, ...suggestions } },
      };
    });
    if (result.error) return result;
    const requirements = analysis ? `requirements: ${analysis.matches.length}, ` : "";
    const leftOut = analysis?.unverifiedCount
      ? ` Left out because the job description doesn’t say them: ${analysis.unverifiedCount}.`
      : "";
    return { message: `Imported ${requirements}wording suggestions: ${Object.keys(suggestions).length}.${leftOut}` };
  } catch (error) {
    if (error instanceof ReplyError) return { error: error.message };
    throw error;
  }
}

/** Goes back to the built-in rules, for example after importing a poor reply. */
export async function analyzeAgain(id: string): Promise<ActionResult> {
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;
  const { analysis } = await analyzeJob(loaded.application.jobDescription, loaded.profile, offlineClient);
  return save(id, (application) => replaceAnalysis(application, analysis));
}

/** Keeps the exact resume and PDF, so that later changes can't alter what was sent. */
export async function saveVersionAction(id: string): Promise<ActionResult & { versionId?: string }> {
  const loaded = await loadTailoredApplication(id);
  if (!loaded) return NOT_FOUND;
  if (loaded.lines.some(needsConfirming)) return { error: "Confirm the new claims in your edits first." };

  const content = toVersionContent(loaded);
  const { pdf, info } = await renderResume(content.resume, content.templateId);
  if (info.pageCount > 1) {
    return { error: "This is longer than one page. Use “Fit to one page” first." };
  }

  const versionId = await saveVersion(await getDatabase(), await requireUserId(), id, content, pdf);
  if (!versionId) return NOT_FOUND;
  revalidatePath("/", "layout");
  return { versionId };
}

export async function deleteVersionAction(id: string, versionId: string): Promise<ActionResult> {
  await deleteVersion(await getDatabase(), await requireUserId(), idSchema.parse(id), idSchema.parse(versionId));
  revalidatePath("/", "layout");
  return {};
}

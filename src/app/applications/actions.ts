"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  createApplication,
  deleteApplication,
  findApplication,
  openGeneralResume,
  updateAnalysis,
} from "../../db/applications.ts";
import { getDatabase } from "../../db/client.ts";
import { findProfile } from "../../db/profiles.ts";
import { LlmError } from "../../llm/client.ts";
import { getLlmClient } from "../../llm/index.ts";
import { analyzeJob, rematch } from "../../matching/analyze.ts";
import { getSession, requireUserId } from "../../server/currentUser.ts";
import type { ActionResult } from "../actionResult.ts";
import { SIGNED_OUT } from "../signedOut.ts";

export interface FormState {
  error?: string;
}

const optionalText = z.string().trim().max(200);

const applicationSchema = z.object({
  jobTitle: optionalText,
  company: optionalText,
  jobDescription: z
    .string()
    .trim()
    .min(50, "Paste the full job description.")
    .max(20_000, "This is too long. Paste only the job description, up to 20,000 characters."),
});

function toFormState(error: unknown): FormState {
  if (!(error instanceof LlmError)) throw error;
  console.error(error.message, error.cause ?? "");
  return { error: error.message };
}

export async function createApplicationAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const session = await getSession();
  if (!session) return { error: SIGNED_OUT };
  const { userId } = session;
  const input = applicationSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]!.message };

  const db = await getDatabase();
  const profile = await findProfile(db, userId);
  if (!profile) return { error: "Save your profile first." };

  const { jobDescription } = input.data;
  let id: string;
  try {
    const result = await analyzeJob(jobDescription, profile.data, getLlmClient());
    if (result.analysis.matches.length === 0) {
      return { error: "No requirements were found. Check that you pasted the whole job description." };
    }
    id = await createApplication(db, userId, {
      jobTitle: input.data.jobTitle || result.jobTitle || "Untitled job",
      company: input.data.company || result.company,
      jobDescription,
      analysis: result.analysis,
      profileVersion: profile.version,
    });
  } catch (error) {
    return toFormState(error);
  }

  revalidatePath("/");
  redirect(`/applications/${id}`);
}

/** Opens the resume that isn't tied to a job, creating it the first time. */
export async function openGeneralResumeAction(): Promise<void> {
  const db = await getDatabase();
  const userId = await requireUserId();
  const profile = await findProfile(db, userId);
  if (!profile) redirect("/");
  const id = await openGeneralResume(db, userId, profile.version);
  revalidatePath("/", "layout");
  redirect(`/applications/${id}/edit`);
}

export async function rematchAction(id: string): Promise<FormState> {
  const userId = await requireUserId();
  const db = await getDatabase();
  const [application, profile] = await Promise.all([
    findApplication(db, userId, z.uuid().parse(id)),
    findProfile(db, userId),
  ]);
  if (!application || !profile) return { error: "This application no longer exists." };

  try {
    const analysis = await rematch(application.analysis, profile.data, getLlmClient());
    await updateAnalysis(db, userId, id, analysis, profile.version);
  } catch (error) {
    return toFormState(error);
  }
  revalidatePath("/", "layout");
  return {};
}

export async function deleteApplicationAction(id: string): Promise<ActionResult> {
  await deleteApplication(await getDatabase(), await requireUserId(), z.uuid().parse(id));
  revalidatePath("/", "layout");
  return {};
}

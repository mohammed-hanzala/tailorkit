import { cache } from "react";
import { z } from "zod";
import { findApplication, type Application } from "../db/applications.ts";
import { getDatabase } from "../db/client.ts";
import { findProfile } from "../db/profiles.ts";
import type { VersionContent } from "../db/versions.ts";
import { renderPdf } from "../export/exportPdf.ts";
import type { PdfInfo } from "../pdf/inspectPdf.ts";
import type { Profile } from "../profile/schema.ts";
import type { Resume } from "../resume/schema.ts";
import { buildResume } from "../tailoring/buildResume.ts";
import { reviewLines, type ReviewLine } from "../tailoring/review.ts";
import type { Tailoring } from "../tailoring/types.ts";
import { getTemplate } from "../templates/index.ts";
import { getBrowser } from "./browser.ts";
import { requireUserId } from "./currentUser.ts";

export interface TailoredApplication {
  application: Application;
  profile: Profile;
  profileVersion: number;
  lines: ReviewLine[];
}

/** Loads one of the user's applications with its reviewed lines. Cached for the current request. */
export const loadTailoredApplication = cache(async (id: string): Promise<TailoredApplication | undefined> => {
  if (!z.uuid().safeParse(id).success) return undefined;
  const db = await getDatabase();
  const userId = await requireUserId();
  const [application, profile] = await Promise.all([findApplication(db, userId, id), findProfile(db, userId)]);
  if (!application || !profile) return undefined;

  const { tailoring, analysis, jobDescription } = application;
  const lines = reviewLines(profile.data, tailoring, analysis.matches, jobDescription);
  return { application, profile: profile.data, profileVersion: profile.version, lines };
});

export function toResume(
  { profile, lines, application }: TailoredApplication,
  tailoring: Tailoring = application.tailoring,
): Resume {
  return buildResume(profile, lines, application.analysis.matches, tailoring);
}

/** The current resume and the template it would be printed with. */
export function toVersionContent(loaded: TailoredApplication): VersionContent {
  const { id, version } = getTemplate(loaded.application.templateId);
  return { resume: toResume(loaded), templateId: id, templateVersion: version };
}

export async function renderResume(resume: Resume, templateId: string): Promise<{ pdf: Uint8Array; info: PdfInfo }> {
  return renderPdf(await getBrowser(), getTemplate(templateId), resume);
}

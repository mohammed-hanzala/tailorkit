import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadTailoredApplication } from "../../../../server/tailoredApplication.ts";
import { ResumeEditor } from "./ResumeEditor.tsx";

export const metadata: Metadata = { title: "Edit" };
export const dynamic = "force-dynamic";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) notFound();
  const { application, lines } = loaded;
  return (
    <>
      <p className="intro">
        {application.kind === "general" ? (
          "Choose what to show and how it’s worded. Your profile keeps everything, so nothing you hide here is lost."
        ) : (
          <>
            Choose what to show and how it’s worded for this job. Your profile stays as it is. For wording ideas, use the AI
            chat option in the <Link href={`/applications/${application.id}`}>Skills step</Link>.
          </>
        )}
      </p>
      <ResumeEditor id={application.id} lines={lines} revision={application.updatedAt.toISOString()} />
    </>
  );
}

import { loadTailoredApplication, renderResume, toResume } from "../../../../server/tailoredApplication.ts";
import { needsConfirming } from "../../../../tailoring/review.ts";
import { pdfResponse } from "../../../../server/pdfResponse.ts";

type Context = { params: Promise<{ id: string }> };

const refuse = (message: string, status: number) => Response.json({ message }, { status });

/** Shows the current resume, even if it's too long. Downloads go through saved versions instead. */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) return refuse("This application no longer exists.", 404);
  if (loaded.lines.some(needsConfirming)) return refuse("Confirm the new claims in your edits first.", 409);

  const { pdf } = await renderResume(toResume(loaded), loaded.application.templateId);
  return pdfResponse(pdf, "inline");
}

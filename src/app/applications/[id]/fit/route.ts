import { loadTailoredApplication, renderResume, toResume } from "../../../../server/tailoredApplication.ts";
import { measureFit } from "../../../../tailoring/fitting.ts";
import { getTemplate } from "../../../../templates/index.ts";

type Context = { params: Promise<{ id: string }> };

/** Reports how the current resume uses the page. */
export async function GET(_request: Request, { params }: Context): Promise<Response> {
  const loaded = await loadTailoredApplication((await params).id);
  if (!loaded) return Response.json({ message: "This application no longer exists." }, { status: 404 });
  const { templateId } = loaded.application;
  const { info } = await renderResume(toResume(loaded), templateId);
  return Response.json(measureFit(info, getTemplate(templateId).layout, loaded.lines), { headers: { "Cache-Control": "no-store" } });
}

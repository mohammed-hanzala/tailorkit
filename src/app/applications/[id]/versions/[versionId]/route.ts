import { z } from "zod";
import { getDatabase } from "../../../../../db/client.ts";
import { findVersionPdf } from "../../../../../db/versions.ts";
import { requireUserId } from "../../../../../server/currentUser.ts";
import { pdfResponse } from "../../../../../server/pdfResponse.ts";

type Context = { params: Promise<{ id: string; versionId: string }> };

const paramsSchema = z.object({ id: z.uuid(), versionId: z.uuid() });

/** The stored PDF of a saved version. It is never printed again. Add `?download` to download it. */
export async function GET(request: Request, { params }: Context): Promise<Response> {
  const ids = paramsSchema.safeParse(await params);
  const pdf =
    ids.success && (await findVersionPdf(await getDatabase(), await requireUserId(), ids.data.id, ids.data.versionId));
  if (!pdf) return Response.json({ message: "This version no longer exists." }, { status: 404 });
  return pdfResponse(pdf, new URL(request.url).searchParams.has("download") ? "attachment" : "inline");
}

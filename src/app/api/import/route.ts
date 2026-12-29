import { importFile, importText, type ImportedResume } from "../../../import/readResume.ts";
import { ImportError, MAX_FILE_BYTES, MAX_TEXT_LENGTH } from "../../../import/types.ts";
import { getSession } from "../../../server/currentUser.ts";
import { SIGNED_OUT } from "../../signedOut.ts";

const refuse = (message: string, status: number) => Response.json({ message }, { status });

/** The form adds a little to the size of the file in it. */
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 10_000;

async function read(form: FormData): Promise<ImportedResume> {
  const file = form.get("file");
  if (file instanceof File) return importFile(new Uint8Array(await file.arrayBuffer()));
  const text = form.get("text");
  if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH * 2) {
    throw new ImportError("Choose a file, or paste your resume’s text.");
  }
  return importText(text);
}

/** Reads and sorts a resume, and sends the result back for checking. Nothing is stored. */
export async function POST(request: Request): Promise<Response> {
  if (!(await getSession())) return refuse(SIGNED_OUT, 401);
  // Checked before reading, so that a huge upload never reaches memory.
  const size = Number(request.headers.get("content-length") ?? Number.NaN);
  if (!(size <= MAX_REQUEST_BYTES)) return refuse("This file is larger than 5 MB. Try pasting the text.", 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return refuse("The upload didn’t arrive in one piece. Try again.", 400);
  }
  try {
    return Response.json(await read(form), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImportError) return refuse(error.message, 422);
    throw error;
  }
}

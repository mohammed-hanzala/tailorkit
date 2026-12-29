/** Sends a resume to be shown or downloaded, without leaving a copy in the browser's cache. */
export function pdfResponse(pdf: Uint8Array, disposition: "inline" | "attachment"): Response {
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="resume.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

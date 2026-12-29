/** Shows the current resume as a PDF. `revision` changes whenever the resume might have. */
export function PdfFrame({ id, revision }: { id: string; revision: string }) {
  return (
    <iframe
      className="pdf-preview"
      title="Resume preview"
      loading="lazy"
      src={`/applications/${id}/resume?v=${encodeURIComponent(revision)}#toolbar=0&navpanes=0&view=FitH`}
    />
  );
}

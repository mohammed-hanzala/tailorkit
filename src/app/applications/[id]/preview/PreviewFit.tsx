"use client";

import Link from "next/link";
import { ActionMessage } from "../../../ActionMessage.tsx";
import { useAction } from "../../../useAction.ts";
import { fitOnePage } from "../actions.ts";
import { FitStatus, useFit } from "../FitStatus.tsx";

export function PreviewFit({ id, revision }: { id: string; revision: string }) {
  const fit = useFit(id, revision);
  const { run, isPending, result } = useAction();
  return (
    <div>
      <FitStatus fit={fit} />
      {typeof fit === "object" && !fit.fits && (
        <div className="line-actions">
          <button type="button" className="button" disabled={isPending} onClick={() => run(() => fitOnePage(id))}>
            {isPending ? "Fitting…" : "Fit to one page"}
          </button>
          <Link href={`/applications/${id}/edit`}>Choose what to hide yourself</Link>
        </div>
      )}
      <ActionMessage {...result} />
    </div>
  );
}

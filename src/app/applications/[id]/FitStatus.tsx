"use client";

import { useEffect, useState } from "react";
import { countLabel } from "../../countLabel.ts";
import type { Fit } from "../../../tailoring/fitting.ts";

/** Measures the real PDF again whenever `revision` changes. */
export function useFit(id: string, revision: string): Fit | "measuring" | "failed" {
  const [fit, setFit] = useState<Fit | "measuring" | "failed">("measuring");
  useEffect(() => {
    const controller = new AbortController();
    setFit("measuring");
    fetch(`/applications/${id}/fit`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("Not measured"))))
      .then(setFit)
      .catch(() => {
        if (!controller.signal.aborted) setFit("failed");
      });
    return () => controller.abort();
  }, [id, revision]);
  return fit;
}

export function FitStatus({ fit }: { fit: ReturnType<typeof useFit> }) {
  if (fit === "measuring") return <p role="status" className="badge">Measuring the page…</p>;
  if (fit === "failed") return <p role="status" className="badge too-long">The page couldn’t be measured. Reload to try again.</p>;
  if (!fit.fits) return <p role="status" className="badge too-long">Too long by {countLabel(fit.extraLines, "line")}</p>;
  return (
    <p role="status" className="badge matched">
      Fits on one page{fit.freeLines > 0 && `, with room for ${countLabel(fit.freeLines, "line")}`}
    </p>
  );
}

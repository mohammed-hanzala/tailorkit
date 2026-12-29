import type { Resume } from "../resume/schema.ts";

/** Space on the page for text, from the template's margins and line spacing. */
export interface PageLayout {
  bottomMarginPt: number;
  /** From one bullet point to the next, including the gap. */
  bulletHeightPt: number;
  /** The part of a line that is below its baseline. */
  belowBaselinePt: number;
}

export interface ResumeTemplate {
  id: string;
  /** Bump on any visual change, so saved snapshots can record what they were rendered with. */
  version: number;
  /** Used to work out how much room is left on a page. */
  layout: PageLayout;
  /** Returns a complete, self-contained HTML document. */
  render(resume: Resume): string;
}

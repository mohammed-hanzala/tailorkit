import { diffWords } from "../../../../tailoring/diff.ts";

const TAGS = { same: "span", added: "ins", removed: "del" } as const;

/** Shows what changed, marking words with more than color. */
export function Diff({ before, after }: { before: string; after: string }) {
  return (
    <p className="diff">
      {diffWords(before, after).map(({ kind, text }, index) => {
        const Tag = TAGS[kind];
        return <span key={index}><Tag>{text}</Tag> </span>;
      })}
    </p>
  );
}

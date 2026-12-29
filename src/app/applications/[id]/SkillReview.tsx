"use client";

import { useId } from "react";
import type { Match } from "../../../matching/types.ts";
import type { SkillAnswer } from "../../../tailoring/types.ts";
import { ActionMessage } from "../../ActionMessage.tsx";
import { answerSkill, removeRequirement, saveSkillToProfile } from "./actions.ts";
import { useAction } from "../../useAction.ts";

/** A skill that could be added, and the group it suits. Null means it's better left off the list. */
export interface SkillOption {
  skill: string;
  category: string | null;
}

interface Props {
  applicationId: string;
  match: Match;
  answer: SkillAnswer | null;
  /** Empty if the skill is already listed. */
  options: SkillOption[];
  categories: string[];
}

export function SkillReview({ applicationId, match, answer, options, categories }: Props) {
  const { run, isPending, result } = useAction();
  const { id, label, status, importance, quote, evidence, note } = match;
  const save = (next: SkillAnswer | null) => run(() => answerSkill(applicationId, id, next));

  // For "Kafka or RabbitMQ", start with one that has an obvious place.
  const first = options.find(({ category }) => category) ?? options[0];
  const confirm = () =>
    save({ have: true, listed: first?.category ? { skill: first.skill, category: first.category } : null });

  return (
    <li aria-busy={isPending}>
      <h3>
        {label} {importance === "preferred" && <span className="badge">Nice to have</span>}
      </h3>
      <dl>
        <dt>Job says</dt>
        <dd><q>{quote}</q></dd>
        {evidence && (
          <>
            <dt>Your profile</dt>
            <dd>{evidence.text} <span className="hint">{evidence.source}</span></dd>
          </>
        )}
        {note && (
          <>
            <dt>Why</dt>
            <dd>{note}</dd>
          </>
        )}
      </dl>

      <div className="answer">
        {status !== "matched" && (
          <span className="choices" role="group" aria-label={`Do you have ${label}?`}>
            <button type="button" className="button small choice yes" aria-pressed={answer?.have === true} onClick={() => (answer?.have ? save(null) : confirm())}>
              I have this
            </button>
            <button
              type="button"
              className="button small choice"
              aria-pressed={answer?.have === false}
              onClick={() => save(answer?.have === false ? null : { have: false, listed: null })}
            >
              I don’t have this
            </button>
          </span>
        )}
        <button
          type="button"
          className="link"
          aria-label={`Remove ${label} from this list`}
          onClick={() => run(() => removeRequirement(applicationId, id))}
        >
          Not a requirement
        </button>
      </div>

      {status !== "matched" && answer && (
        <div className="listing-row">
          {answer.have && options.length > 0 && (
            <ListingChoice answer={answer} options={options} categories={categories} onChange={save} />
          )}
          {answer.have && answer.listed && options.length > 0 && (
            <button
              type="button"
              className="link"
              aria-label={`Save ${answer.listed.skill} to profile too`}
              disabled={isPending}
              onClick={() => run(() => saveSkillToProfile(applicationId, id))}
            >
              Save to profile too
            </button>
          )}
          {options.length === 0 && (
            <span className="hint">
              {answer.have
                ? "Now in your profile"
                : "Your profile lists this, so it’s still on your resume. Remove it there if you don’t have it."}
            </span>
          )}
        </div>
      )}
      <ActionMessage {...result} />
    </li>
  );
}

interface ListingProps {
  answer: SkillAnswer;
  options: SkillOption[];
  categories: string[];
  onChange: (answer: SkillAnswer) => void;
}

/** Chooses which skill to add to the resume, and where. */
function ListingChoice({ answer, options, categories, onChange }: ListingProps) {
  const id = useId();
  const skill = answer.listed?.skill ?? options[0]!.skill;
  const suggested = options.find((option) => option.skill === skill)?.category;
  const groups = [...new Set([...categories, ...(suggested ? [suggested] : []), ...(answer.listed ? [answer.listed.category] : [])])];
  const change = (nextSkill: string, category: string) =>
    onChange({ have: true, listed: category ? { skill: nextSkill, category } : null });

  return (
    <span className="listing">
      <label htmlFor={`${id}-group`}>Add to</label>
      <select id={`${id}-group`} value={answer.listed?.category ?? ""} onChange={(event) => change(skill, event.target.value)}>
        <option value="">Don’t list it</option>
        {groups.map((group) => <option key={group}>{group}</option>)}
      </select>
      {options.length > 1 && answer.listed && (
        <>
          <label htmlFor={`${id}-skill`}>as</label>
          <select id={`${id}-skill`} value={skill} onChange={(event) => change(event.target.value, answer.listed!.category)}>
            {options.map((option) => <option key={option.skill}>{option.skill}</option>)}
          </select>
        </>
      )}
    </span>
  );
}

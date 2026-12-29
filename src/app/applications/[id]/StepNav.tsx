"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { countLabel } from "../../countLabel.ts";
import { Icon } from "../../Icon.tsx";

interface Props {
  id: string;
  /** A general resume has no job, so no skills to compare. */
  hasSkillsStep: boolean;
  questionCount: number;
  answeredCount: number;
  /** Edits that make new claims and still need confirming. */
  unconfirmedCount: number;
  versionCount: number;
}

/** The steps, with what's left to do in each. They can be opened in any order. */
export function StepNav({ id, hasSkillsStep, questionCount, answeredCount, unconfirmedCount, versionCount }: Props) {
  const pathname = usePathname();
  const skills = {
    path: "",
    label: "Skills",
    detail: questionCount > 0 ? `${answeredCount} of ${questionCount} answered` : "Nothing to answer",
    isDone: answeredCount === questionCount,
  };
  const steps = [
    ...(hasSkillsStep ? [skills] : []),
    {
      path: "/edit",
      label: "Edit",
      detail: unconfirmedCount > 0 ? `${countLabel(unconfirmedCount, "line")} to confirm` : "Lines and wording",
      isDone: false,
    },
    {
      path: "/preview",
      label: "Preview",
      detail: versionCount > 0 ? countLabel(versionCount, "saved version") : "Template and PDF",
      isDone: versionCount > 0,
    },
  ];

  return (
    <nav aria-label="Steps">
      <ol className="stepper">
        {steps.map(({ path, label, detail, isDone }, index) => {
          const href = `/applications/${id}${path}`;
          return (
            <li key={path}>
              <Link href={href} aria-current={pathname === href ? "step" : undefined}>
                <span className={isDone ? "step-marker done" : "step-marker"}>
                  {isDone ? <Icon name="check" /> : index + 1}
                </span>
                <span>
                  <strong>{label}</strong>
                  <span className="hint">{detail}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

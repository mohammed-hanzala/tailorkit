"use client";

import Image from "next/image";
import { useOptimistic } from "react";
import { TEMPLATE_CHOICES, type TemplateId } from "../../../../templates/catalog.ts";
import { ActionMessage } from "../../../ActionMessage.tsx";
import { useAction } from "../../../useAction.ts";
import { chooseTemplate } from "../actions.ts";

/** Chooses how this application's resume looks. Saved versions keep the template they were made with. */
export function TemplatePicker({ applicationId, current }: { applicationId: string; current: TemplateId }) {
  const { run, isPending, result } = useAction();
  const [selected, setSelected] = useOptimistic(current);

  return (
    <fieldset className="card template-picker" disabled={isPending}>
      <legend>Template</legend>
      <div className="template-choices">
        {TEMPLATE_CHOICES.map(({ id, name, description }) => (
          <label key={id} className="template-choice">
            <input
              type="radio"
              name="template"
              value={id}
              checked={selected === id}
              onChange={() =>
                run(() => {
                  setSelected(id);
                  return chooseTemplate(applicationId, id);
                })
              }
            />
            <Image src={`/templates/${id}.png`} alt="" width={476} height={674} unoptimized />
            <span>
              <strong>{name}</strong>
              <span className="hint">{description}</span>
            </span>
          </label>
        ))}
      </div>
      <ActionMessage {...result} />
    </fieldset>
  );
}

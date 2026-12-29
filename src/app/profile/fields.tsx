"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { Icon } from "../Icon.tsx";

/** Validation messages by field path, such as "projects.0.name". */
export const ErrorsContext = createContext<Record<string, string>>({});

interface FieldProps {
  label: string;
  /** Where the value sits in the profile, used to find its error message. */
  path: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  optional?: boolean;
  multiline?: boolean;
  placeholder?: string;
}

export function TextField(props: FieldProps) {
  const { label, path, value, onChange, optional, multiline, placeholder } = props;
  const id = useId();
  const error = useContext(ErrorsContext)[path];
  const Control = multiline ? "textarea" : "input";

  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {optional && <span className="hint">(optional)</span>}
      </label>
      <Control
        id={id}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={error !== undefined}
        aria-describedby={error && `${id}-error`}
        onChange={(event) => onChange(event.target.value || (optional ? undefined : ""))}
      />
      {error && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}

interface ListFieldProps extends Omit<FieldProps, "value" | "onChange"> {
  value: string[];
  onChange: (value: string[]) => void;
}

/** Edits a list as comma-separated text. */
export function ListField({ value, onChange, ...props }: ListFieldProps) {
  // Keeps the text as typed; otherwise a trailing comma would vanish mid-entry.
  const [draft, setDraft] = useState(value.join(", "));
  return (
    <TextField
      {...props}
      value={draft}
      onChange={(text = "") => {
        setDraft(text);
        onChange(text.split(",").map((item) => item.trim()).filter(Boolean));
      }}
    />
  );
}

interface RepeaterProps<Item extends { id: string }> {
  /** Singular name, such as "project". */
  itemName: string;
  items: Item[];
  onChange: (items: Item[]) => void;
  newItem: () => Omit<Item, "id">;
  children: (item: Item, update: (changes: Partial<Item>) => void, index: number) => ReactNode;
  compact?: boolean;
}

/** An editable list of entries that can be added, removed and moved. */
export function Repeater<Item extends { id: string }>(props: RepeaterProps<Item>) {
  const { itemName, items, onChange, newItem, children, compact } = props;

  const update = (index: number, changes: Partial<Item>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));

  const moveUp = (index: number) => {
    const next = [...items];
    next.splice(index - 1, 0, ...next.splice(index, 1));
    onChange(next);
  };

  return (
    <div className={compact ? "repeater compact" : "repeater"}>
      {items.map((item, index) => {
        const name = `${itemName} ${index + 1}`;
        return (
          <div key={item.id} className="entry" role="group" aria-label={name}>
            <div className="entry-fields">
              {children(item, (changes) => update(index, changes), index)}
            </div>
            <div className="entry-actions">
              <button
                type="button"
                className="button ghost small"
                aria-label={`Move ${name} up`}
                title="Move up"
                disabled={index === 0}
                onClick={() => moveUp(index)}
              >
                <Icon name="up" />
                {!compact && "Move up"}
              </button>
              <button
                type="button"
                className="button ghost danger small"
                aria-label={`Remove ${name}`}
                title="Remove"
                onClick={() => onChange(items.filter(({ id }) => id !== item.id))}
              >
                <Icon name="trash" />
                {!compact && "Remove"}
              </button>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="button small"
        onClick={() => onChange([...items, { ...newItem(), id: crypto.randomUUID() } as Item])}
      >
        <Icon name="plus" />
        Add {itemName}
      </button>
    </div>
  );
}

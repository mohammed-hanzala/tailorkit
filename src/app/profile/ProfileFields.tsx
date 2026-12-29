"use client";

import type { Profile } from "../../profile/schema.ts";
import type { Bullet } from "../../resume/schema.ts";
import { ListField, Repeater, TextField } from "./fields.tsx";

/** Every field of a profile. */
export function ProfileFields({
  profile,
  set,
}: {
  profile: Profile;
  set: (changes: Partial<Profile>) => void;
}) {
  return (
    <>
      <fieldset id="about" className="card">
        <legend>About you</legend>
        <TextField label="Name" path="name" value={profile.name} onChange={(name = "") => set({ name })} />
        <TextField
          label="Summary"
          path="summary"
          value={profile.summary}
          onChange={(summary) => set({ summary })}
          optional
          multiline
        />
        <h3>Contact details</h3>
        <Repeater
          itemName="contact detail"
          items={profile.contacts}
          onChange={(contacts) => set({ contacts })}
          newItem={() => ({ text: "" })}
          compact
        >
          {(item, update, index) => (
            <>
              <TextField
                label="Text"
                path={`contacts.${index}.text`}
                value={item.text}
                onChange={(text = "") => update({ text })}
                placeholder="you@example.com"
              />
              <TextField
                label="Link"
                path={`contacts.${index}.url`}
                value={item.url}
                onChange={(url) => update({ url })}
                placeholder="mailto:you@example.com"
                optional
              />
            </>
          )}
        </Repeater>
      </fieldset>

      <fieldset id="skills" className="card">
        <legend>Skills</legend>
        <Repeater
          itemName="skill group"
          items={profile.skills}
          onChange={(skills) => set({ skills })}
          newItem={() => ({ category: "", skills: [] })}
          compact
        >
          {(item, update, index) => (
            <>
              <TextField
                label="Category"
                path={`skills.${index}.category`}
                value={item.category}
                onChange={(category = "") => update({ category })}
                placeholder="Languages"
              />
              <ListField
                label="Skills, separated by commas"
                path={`skills.${index}.skills`}
                value={item.skills}
                onChange={(skills) => update({ skills })}
                placeholder="TypeScript, Go"
              />
            </>
          )}
        </Repeater>
      </fieldset>

      <fieldset id="experience" className="card">
        <legend>Experience</legend>
        <Repeater
          itemName="job"
          items={profile.experience}
          onChange={(experience) => set({ experience })}
          newItem={() => ({ role: "", bullets: [] })}
        >
          {(item, update, index) => {
            const path = `experience.${index}`;
            return (
              <>
                <TextField label="Role" path={`${path}.role`} value={item.role} onChange={(role = "") => update({ role })} />
                <TextField label="Organization" path={`${path}.organization`} value={item.organization} onChange={(organization) => update({ organization })} optional />
                <TextField label="Dates" path={`${path}.dates`} value={item.dates} onChange={(dates) => update({ dates })} placeholder="2023 – Present" optional />
                <TextField label="Description line" path={`${path}.subtitle`} value={item.subtitle} onChange={(subtitle) => update({ subtitle })} optional />
                <BulletsField path={`${path}.bullets`} bullets={item.bullets} onChange={(bullets) => update({ bullets })} />
              </>
            );
          }}
        </Repeater>
      </fieldset>

      <fieldset id="projects" className="card">
        <legend>Projects</legend>
        <Repeater
          itemName="project"
          items={profile.projects}
          onChange={(projects) => set({ projects })}
          newItem={() => ({ name: "", technologies: [], bullets: [] })}
        >
          {(item, update, index) => {
            const path = `projects.${index}`;
            return (
              <>
                <TextField label="Name" path={`${path}.name`} value={item.name} onChange={(name = "") => update({ name })} />
                <ListField label="Technologies, separated by commas" path={`${path}.technologies`} value={item.technologies} onChange={(technologies) => update({ technologies })} optional />
                <BulletsField path={`${path}.bullets`} bullets={item.bullets} onChange={(bullets) => update({ bullets })} />
              </>
            );
          }}
        </Repeater>
      </fieldset>

      <fieldset id="education" className="card">
        <legend>Education</legend>
        <Repeater
          itemName="education entry"
          items={profile.education}
          onChange={(education) => set({ education })}
          newItem={() => ({ title: "" })}
        >
          {(item, update, index) => {
            const path = `education.${index}`;
            return (
              <>
                <TextField label="Qualification" path={`${path}.title`} value={item.title} onChange={(title = "") => update({ title })} />
                <TextField label="School or description" path={`${path}.subtitle`} value={item.subtitle} onChange={(subtitle) => update({ subtitle })} optional />
                <TextField label="Dates" path={`${path}.dates`} value={item.dates} onChange={(dates) => update({ dates })} optional />
                <TextField label="Grade" path={`${path}.score`} value={item.score} onChange={(score) => update({ score })} placeholder="GPA: 3.7" optional />
              </>
            );
          }}
        </Repeater>
      </fieldset>

      <fieldset id="certifications" className="card">
        <legend>Certifications</legend>
        <TextList itemName="certification" path="certifications" items={profile.certifications} onChange={(certifications) => set({ certifications })} />
      </fieldset>

      <fieldset id="achievements" className="card">
        <legend>Achievements</legend>
        <TextList itemName="achievement" path="achievements" items={profile.achievements} onChange={(achievements) => set({ achievements })} />
      </fieldset>
    </>
  );
}

interface TextListProps {
  itemName: string;
  path: string;
  items: Bullet[];
  onChange: (items: Bullet[]) => void;
}

function TextList({ itemName, path, items, onChange }: TextListProps) {
  return (
    <Repeater itemName={itemName} items={items} onChange={onChange} newItem={() => ({ text: "" })} compact>
      {(item, update, index) => (
        <TextField
          label={`${itemName[0]!.toUpperCase()}${itemName.slice(1)} ${index + 1}`}
          path={`${path}.${index}.text`}
          value={item.text}
          onChange={(text = "") => update({ text })}
          multiline
        />
      )}
    </Repeater>
  );
}

function BulletsField({ path, bullets, onChange }: { path: string; bullets: Bullet[]; onChange: (bullets: Bullet[]) => void }) {
  return (
    <div className="bullets">
      <h3>Bullet points</h3>
      <TextList itemName="bullet point" path={path} items={bullets} onChange={onChange} />
    </div>
  );
}

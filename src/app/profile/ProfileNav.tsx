import type { Profile } from "../../profile/schema.ts";
import { PROFILE_SECTIONS } from "./sections.ts";

/** Jumps to a section, and shows which ones are still empty. */
export function ProfileNav({ profile }: { profile: Profile }) {
  return (
    <nav className="profile-nav" aria-label="Profile sections">
      {PROFILE_SECTIONS.map(({ id, label, list }) => (
        <a key={id} href={`#${id}`}>
          {label} {list && <span className="hint">{profile[list].length}</span>}
        </a>
      ))}
    </nav>
  );
}

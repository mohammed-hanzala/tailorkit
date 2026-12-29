"use client";

import { useEffect, useRef, useState } from "react";
import { profileSchema, type Profile } from "../../profile/schema.ts";
import { saveProfileAction } from "./actions.ts";

type Status = { kind: "error" | "success"; message: string };

/** The state of a profile being edited: its values, problems and saving. */
export function useProfileForm(initialProfile: Profile, initialVersion: number, { isSaved = true } = {}) {
  const [profile, setProfile] = useState(initialProfile);
  const [version, setVersion] = useState(initialVersion);
  const [savedProfile, setSavedProfile] = useState(isSaved ? initialProfile : undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status>();
  const [isSaving, setIsSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const hasChanges = profile !== savedProfile;

  const set = (changes: Partial<Profile>) => {
    setProfile((current) => ({ ...current, ...changes }));
    setStatus(undefined);
  };

  useEffect(() => {
    if (!hasChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasChanges]);

  // Take the user to the first problem, which may be far up the page.
  useEffect(() => {
    if (Object.keys(errors).length > 0) {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    }
  }, [errors]);

  async function save(): Promise<boolean> {
    const result = profileSchema.safeParse(profile);
    if (!result.success) {
      const found = Object.fromEntries(
        result.error.issues.map(({ path, message }) => [path.join("."), message]),
      );
      setErrors(found);
      const count = Object.keys(found).length;
      setStatus({
        kind: "error",
        message: `Not saved: ${count} ${count === 1 ? "field needs" : "fields need"} fixing.`,
      });
      return false;
    }

    setErrors({});
    setIsSaving(true);
    try {
      const saved = await saveProfileAction(result.data, version);
      if (!saved.ok) {
        setStatus({ kind: "error", message: saved.message });
        return false;
      }
      setVersion(saved.version);
      setSavedProfile(profile);
      setStatus({ kind: "success", message: "Saved" });
      return true;
    } catch {
      setStatus({ kind: "error", message: "Not saved. Check that the app is still running." });
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  return { profile, set, errors, status, isSaving, hasChanges, save, form, version };
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { hasContent, type Profile } from "../../profile/schema.ts";
import { openGeneralResumeAction } from "../applications/actions.ts";
import { Icon } from "../Icon.tsx";
import { ErrorsContext } from "./fields.tsx";
import { FirstSteps } from "./FirstSteps.tsx";
import { ProfileFields } from "./ProfileFields.tsx";
import { ProfileNav } from "./ProfileNav.tsx";
import { useProfileForm } from "./useProfileForm.ts";

interface Props {
  initialProfile: Profile;
  initialVersion: number;
}

export function ProfileEditor({ initialProfile, initialVersion }: Props) {
  const { profile, set, errors, status, isSaving, hasChanges, save, form } = useProfileForm(
    initialProfile,
    initialVersion,
  );
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  // Kept from when the page opened, since saving changes the version.
  const [isFirstTime] = useState(initialVersion === 0);
  const canContinue = hasContent(profile);

  async function saveAndContinue() {
    if ((await save()) && isFirstTime && canContinue) router.push("/");
  }

  const openGeneralResume = () =>
    startOpening(async () => {
      if (!hasChanges || (await save())) await openGeneralResumeAction();
    });

  return (
    <ErrorsContext value={errors}>
      <form
        ref={form}
        className="editor"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void saveAndContinue();
        }}
      >
        <div className="page-heading">
          <div>
            <h1>Master profile</h1>
            <p className="subtitle">
              Everything true about your work, in one place. Jobs are compared with this, so include all your skills and
              experience.
            </p>
          </div>
          <Link href="/profile/import" className="button"><Icon name="import" />Import a resume</Link>
        </div>
        {(isFirstTime || !canContinue) && <FirstSteps profile={profile} />}

        <div className="profile-layout">
          <ProfileNav profile={profile} />
          <div>
            <ProfileFields profile={profile} set={set} />
          </div>
        </div>

        <div className="save-bar">
          <button type="submit" className="button primary" disabled={isSaving || !hasChanges}>
            {isSaving ? "Saving…" : isFirstTime ? "Save and continue" : "Save profile"}
          </button>
          {!isFirstTime && canContinue && (
            <button type="button" className="button" disabled={isSaving || isOpening} onClick={openGeneralResume}>
              {hasChanges ? "Save and open general resume" : "Open general resume"}
            </button>
          )}
          <p className={status?.kind} role="status">
            {status?.message ?? (hasChanges ? "Unsaved changes" : "")}
          </p>
        </div>
      </form>
    </ErrorsContext>
  );
}

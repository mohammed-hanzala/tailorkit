"use client";

import { useEffect } from "react";

/** Shown once after signing up. Cleaning the address keeps it from coming back after a reload. */
export function NewAccountNote() {
  useEffect(() => window.history.replaceState(null, "", "/"), []);
  return (
    <p className="notice" role="status">
      <strong>Your account is ready.</strong> Keep your password somewhere safe: there’s no “forgot password” email yet.
    </p>
  );
}

import Link from "next/link";
import { countLabel } from "./countLabel.ts";

const DAY = 24 * 60 * 60 * 1000;

/** Counts days rather than naming a date, which could differ between time zones. */
function timeLeft(until: Date): string {
  const days = Math.ceil((until.getTime() - Date.now()) / DAY);
  return days > 1 ? `in ${countLabel(days, "day")}` : "within a day";
}

export function GuestBanner({ until }: { until: Date }) {
  return (
    <aside className="guest-banner" aria-label="Guest session">
      <p>
        <strong>You’re a guest.</strong> Your work is deleted {timeLeft(until)}.{" "}
        <Link href="/signup">Create an account</Link> to keep it.
      </p>
    </aside>
  );
}

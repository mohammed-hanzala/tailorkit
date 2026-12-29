import Link from "next/link";
import { EmptyState } from "./EmptyState.tsx";

export default function NotFound() {
  return (
    <EmptyState
      icon="question"
      title="Page not found"
      actions={<Link href="/" className="button primary">Go to your applications</Link>}
    >
      It may have been deleted, or the address may be mistyped.
    </EmptyState>
  );
}

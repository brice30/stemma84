/**
 * Badge ("pastille") of a person with research to do or corrections not
 * settled: an orange dot with the count, the details in its tooltip. Shown
 * in the list, on the record and, later, on the boxes of the tree.
 */
import { t } from "../i18n.ts";

export interface Pending {
  research: number;
  corrections: number;
}

export function PendingBadge({ pending, large }: { pending: Pending | undefined; large?: boolean }) {
  if (!pending) return null;
  const total = pending.research + pending.corrections;
  if (total === 0) return null;
  const label = [
    pending.research > 0 ? t("pending.research", { count: pending.research }) : null,
    pending.corrections > 0 ? t("pending.corrections", { count: pending.corrections }) : null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <span className={`pending-badge ${large ? "large" : ""}`} role="img" aria-label={label} title={label}>
      {total}
    </span>
  );
}

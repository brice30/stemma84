/**
 * Activity log (audit_log table): sign-ins, failures, account changes,
 * backups and restores. Shown to the owner in the settings.
 */
import type { DatabaseSync } from "node:sqlite";

export interface AuditEntry {
  action: string;
  userId?: string | null;
  username?: string | null;
  detail?: unknown;
  ip?: string | null;
}

export function audit(db: DatabaseSync, entry: AuditEntry): void {
  db.prepare("INSERT INTO audit_log (at, user_id, username, action, detail, ip) VALUES (?, ?, ?, ?, ?, ?)").run(
    new Date().toISOString(),
    entry.userId ?? null,
    entry.username ?? null,
    entry.action,
    entry.detail === undefined ? null : JSON.stringify(entry.detail),
    entry.ip ?? null,
  );
}

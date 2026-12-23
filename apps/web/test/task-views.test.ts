// Recherches et Corrections : tri par statut et terminées masquées après quelques jours.
import { describe, expect, it } from "vitest";
import { byStatusThen, isOldDone } from "../src/research/taskViews.tsx";

const day = 86_400_000;
const now = Date.parse("2026-12-20T12:00:00Z");
const at = (days: number) => new Date(now - days * day).toISOString();

describe("suivi des tâches", () => {
  it("masque les terminées seulement après le délai choisi", () => {
    expect(isOldDone({ status: "found", updatedAt: at(15) }, 14, now)).toBe(true);
    expect(isOldDone({ status: "not_found", updatedAt: at(3) }, 14, now)).toBe(false);
    expect(isOldDone({ status: "todo", updatedAt: at(400) }, 14, now)).toBe(false);
    expect(isOldDone({ status: "found", updatedAt: at(0) }, 0, now)).toBe(true);
    expect(isOldDone({ status: "found", updatedAt: at(900) }, -1, now)).toBe(false);
  });

  it("trie par statut, les terminées en dernier, puis par priorité", () => {
    const rows = [
      { id: "a", status: "found", priority: 1 },
      { id: "b", status: "todo", priority: 3 },
      { id: "c", status: "in_progress", priority: 1 },
      { id: "d", status: "todo", priority: 1 },
    ];
    expect(rows.sort(byStatusThen((x, y) => x.priority - y.priority)).map((r) => r.id)).toEqual(["d", "b", "c", "a"]);
  });
});

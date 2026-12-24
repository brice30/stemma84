// Décision sur une proposition : nouvel essai après une coupure, renvoi d'une proposition déjà appliquée.
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideProposal } from "../src/research/proposalBatch.ts";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("décision sur une proposition", () => {
  it("réessaie après une coupure ; la réponse « déjà décidée » qui suit veut dire appliquée", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError("Load failed")).mockResolvedValueOnce(json(409, { error: "already_decided" }));
    vi.stubGlobal("fetch", fetch);
    const done = decideProposal("p1", "accept");
    await vi.runAllTimersAsync();
    expect(await done).toEqual({ outcome: "ok" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("une proposition déjà décidée ailleurs avant l'envoi est sautée, sans erreur", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, { error: "already_decided" })));
    expect(await decideProposal("p1", "accept")).toEqual({ outcome: "skipped" });
  });

  it("une vraie erreur n'est pas réessayée", async () => {
    const fetch = vi.fn().mockResolvedValue(json(422, { error: "not_found" }));
    vi.stubGlobal("fetch", fetch);
    expect((await decideProposal("p1", "accept")).outcome).toBe("error");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("abandonne après plusieurs coupures", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetch);
    const done = decideProposal("p1", "accept");
    await vi.runAllTimersAsync();
    expect((await done).outcome).toBe("error");
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

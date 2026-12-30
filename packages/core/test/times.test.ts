// Heure d'un acte telle qu'on la tape.
import { describe, expect, it } from "vitest";
import { parseTimeInput } from "../src/times.ts";

describe("heure d'un acte", () => {
  it.each([
    ["04:30", "04:30"], ["4:30", "04:30"], ["4h30", "04:30"], ["16 h 05", "16:05"], ["16h", "16:00"], ["4 heures 5 minutes", "04:05"],
    ["Midi", "12:00"], ["minuit", "00:00"], ["4:30 pm", "16:30"], ["12 am", "00:00"], ["12:34:56", "12:34:56"], ["08:15Z", "08:15"], ["  ", ""], [null, ""],
  ])("lit %s", (typed, expected) => expect(parseTimeInput(typed)).toBe(expected));
  it.each(["25:99", "24:00", "12:60", "16", "13 pm", "vers midi", "4:3"])("refuse %s", (typed) => expect(parseTimeInput(typed)).toBeNull());
});

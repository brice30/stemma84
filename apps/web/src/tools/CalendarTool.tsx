/**
 * Republican calendar converter, both ways. The same reading of dates typed
 * in words ("13 frimaire an II") will be used by the date fields of the
 * record when editing arrives.
 */
import { useState } from "react";
import { IconArrowsExchange, IconCalendarEvent } from "@tabler/icons-react";
import {
  calendarDay,
  dayNumber,
  fromRepublican,
  gregorianText,
  parseGedcomDate,
  parseRepublicanText,
  republicanText,
  toRepublican,
} from "@stemma84/core";
import { getLocale, t } from "../i18n.ts";
import { HelpButton } from "../help/HelpButton.tsx";

/** Gregorian date typed in the date field (YYYY-MM-DD) to its republican equivalent. */
function fromGregorianInput(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return "";
  const republican = toRepublican(dayNumber(Number(m[1]), Number(m[2]), Number(m[3])));
  return republican ? republicanText(republican, getLocale()) : t("tools.calendar.outside");
}

/** Republican date typed in words to its Gregorian equivalent (a range when the day is not given). */
function fromRepublicanInput(value: string): string {
  if (!value.trim()) return "";
  const gedcom = parseRepublicanText(value);
  const parsed = gedcom ? parseGedcomDate(gedcom) : null;
  if (!parsed || parsed.earliest === null || parsed.latest === null) return t("tools.calendar.unreadable");
  const first = gregorianText(calendarDay(parsed.earliest), getLocale());
  if (parsed.earliest === parsed.latest) {
    // Written out again, so that "13 frimaire an 2" reads "13 frimaire an II".
    const r = toRepublican(parsed.earliest);
    return r && fromRepublican(r) === parsed.earliest ? `${republicanText(r, getLocale())} = ${first}` : first;
  }
  return `${first} → ${gregorianText(calendarDay(parsed.latest), getLocale())}`;
}

export function CalendarTool() {
  const [gregorian, setGregorian] = useState("1793-12-03");
  const [republican, setRepublican] = useState(getLocale() === "en" ? "13 Frimaire Year II" : "13 frimaire an II");
  const gregorianResult = fromGregorianInput(gregorian);
  const republicanResult = fromRepublicanInput(republican);

  return (
    <div className="card stack">
      <div className="person-card-head">
        <span className="avatar">
          <IconCalendarEvent size={24} />
        </span>
        <div>
          <h1>
            {t("tools.calendar.title")} <HelpButton topic="calendar" />
          </h1>
          <p className="hint">{t("tools.calendar.intro")}</p>
        </div>
      </div>
      <div className="converter">
        <label>
          {t("tools.calendar.fromGregorian")}
          <input type="date" min="1792-09-22" max="1805-12-31" value={gregorian} onChange={(e) => setGregorian(e.target.value)} />
        </label>
        <IconArrowsExchange size={20} className="icon converter-arrow" />
        <output aria-live="polite">
          <span className="hint">{t("tools.calendar.result")}</span>
          <strong>{gregorianResult}</strong>
        </output>
      </div>
      <div className="converter">
        <label>
          {t("tools.calendar.fromRepublican")}
          <input value={republican} onChange={(e) => setRepublican(e.target.value)} />
          <span className="hint">{t("tools.calendar.republicanHint")}</span>
        </label>
        <IconArrowsExchange size={20} className="icon converter-arrow" />
        <output aria-live="polite">
          <span className="hint">{t("tools.calendar.result")}</span>
          <strong>{republicanResult}</strong>
        </output>
      </div>
    </div>
  );
}

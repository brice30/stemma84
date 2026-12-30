/**
 * L'heure d'un acte, telle qu'on la tape : « 04:30 », « 4h30 », « 16 heures », « midi »,
 * « 4:30 pm ». Rendue sur 24 heures (« 16:30 »), les secondes d'un import gardées.
 * "" : vide ; null : incomprise ou impossible (« 25:99 »).
 */
export function parseTimeInput(input: string | null | undefined): string | null {
  const t = (input ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return "";
  if (t === "midi" || t === "noon") return "12:00";
  if (t === "minuit" || t === "midnight") return "00:00";
  const write = (hour: number, minute: number, second?: string) =>
    hour < 24 && minute < 60 && Number(second ?? 0) < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}${second ? `:${second}` : ""}` : null;
  let m = /^(\d{1,2})(?::(\d{2}))? ?([ap])\.?m\.?$/.exec(t);
  if (m) {
    const hour = Number(m[1]);
    return hour >= 1 && hour <= 12 ? write((hour % 12) + (m[3] === "p" ? 12 : 0), Number(m[2] ?? 0)) : null;
  }
  if ((m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?z?$/.exec(t))) return write(Number(m[1]), Number(m[2]), m[3]);
  if ((m = /^(\d{1,2}) ?(?:h|heures?) ?(?:(\d{1,2}) ?(?:m|mn|min|minutes?)?)?$/.exec(t))) return write(Number(m[1]), Number(m[2] ?? 0));
  return null;
}

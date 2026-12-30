/**
 * Actes notariés et successions : genres d'actes, rôles des personnes, sortes de
 * biens, et lecture des montants tels que l'acte les écrit (« 1 200 livres
 * 10 sous », « 350 fr. 50 c. »). Un montant illisible reste écrit, sans être compté.
 */
export const DEED_TYPES = ["marriage_contract", "will", "donation", "inventory", "division", "succession", "sale", "lease", "loan", "receipt", "guardianship", "other"] as const;
export type DeedType = (typeof DEED_TYPES)[number];

export const DEED_ROLES = [
  "deceased", "testator", "spouse", "heir", "legatee", "donor", "donee", "seller", "buyer", "lessor", "lessee", "debtor", "creditor", "ward", "guardian", "witness", "other",
] as const;
export type DeedRole = (typeof DEED_ROLES)[number];

export const ASSET_KINDS = ["house", "land", "furniture", "livestock", "tools", "money", "credit", "debt", "other"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/** Genre d'acte que laisse penser l'événement qui le cite. */
export const DEED_OF_EVENT: Record<string, DeedType> = { MARC: "marriage_contract", WILL: "will", PROB: "succession" };

export type MoneyUnit = "livres" | "francs" | "euros";
/** `minor` : en deniers (livres), ou en centimes. */
export interface Money {
  unit: MoneyUnit;
  minor: number;
  /** « environ 300 francs » */
  about?: true;
}

const n = (s: string | undefined) => Number((s ?? "0").replace(",", "."));
export function parseMoney(text: string | null | undefined): Money | null {
  const said = (text ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    // « 1 200 » et « 1.200 » : milliers.
    .replace(/(\d)[\s.\u00a0\u202f](?=\d{3}(?!\d))/g, "$1")
    .replace(/\bet\b/g, " ")
    .replace(/([a-z])\./g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
  const s = said.replace(/^(?:environ|env|vers) | environ$/, "");
  const money = readMoney(s);
  return money && s !== said ? { ...money, about: true } : money;
}

function readMoney(s: string): Money | null {
  const old = /^(\d+) ?(?:livres?|lt|l|₶|#)(?: tournois| ts?)?(?: (\d+) ?(?:sols?|sous?|s))?(?: (\d+) ?(?:deniers?|d))?$/.exec(s);
  if (old) return { unit: "livres", minor: n(old[1]) * 240 + n(old[2]) * 12 + n(old[3]) };
  // Moins d'une livre, moins d'un franc : le détail d'un inventaire.
  const sous = /^(\d+) ?(?:sols?|sous?|s)(?: (\d+) ?(?:deniers?|d))?$/.exec(s);
  if (sous) return { unit: "livres", minor: n(sous[1]) * 12 + n(sous[2]) };
  const deniers = /^(\d+) ?(?:deniers?|d)$/.exec(s);
  if (deniers) return { unit: "livres", minor: n(deniers[1]) };
  const cents = /^(\d{1,3}) ?(?:centimes?|c)$/.exec(s);
  if (cents) return { unit: "francs", minor: n(cents[1]) };
  const franc = /^(\d+(?:,\d{1,2}|\.\d{1,2})?) ?(?:francs?|frs?|f)(?: (\d{1,2}) ?(?:centimes?|c)?)?$/.exec(s);
  if (franc) return { unit: "francs", minor: Math.round(n(franc[1]) * 100) + n(franc[2]) };
  const euro = /^(\d+(?:,\d{1,2}|\.\d{1,2})?) ?(?:euros?|€)$/.exec(s);
  return euro ? { unit: "euros", minor: Math.round(n(euro[1]) * 100) } : null;
}

const grouped = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export function moneyText({ unit, minor }: Money): string {
  const sign = minor < 0 ? "−" : "";
  const m = Math.abs(minor);
  if (unit === "livres") {
    const [sous, deniers] = [Math.floor((m % 240) / 12), m % 12];
    const parts = [m >= 240 || m === 0 ? `${grouped(Math.floor(m / 240))} livres` : "", sous ? `${sous} sous` : "", deniers ? `${deniers} deniers` : ""];
    return sign + parts.filter(Boolean).join(" ");
  }
  const cents = m % 100;
  return `${sign}${grouped(Math.floor(m / 100))}${cents ? `,${String(cents).padStart(2, "0")}` : ""} ${unit}`;
}

export interface DeedTotals {
  /** Par monnaie : ce que l'on possède, ce que l'on doit, et le reste. */
  sums: { unit: MoneyUnit; assets: string; debts: string | null; net: string; /** Un des montants au moins est approximatif. */ about?: true }[];
  /** Montants écrits mais illisibles, donc hors du total. */
  unread: number;
}
export function deedTotals(assets: readonly { kind: string; amount: string | null }[]): DeedTotals {
  const by = new Map<MoneyUnit, { assets: number; debts: number; about?: true }>();
  let unread = 0;
  for (const a of assets) {
    if (!a.amount?.trim()) continue;
    const money = parseMoney(a.amount);
    if (!money) {
      unread++;
      continue;
    }
    const sum = by.get(money.unit) ?? { assets: 0, debts: 0 };
    sum[a.kind === "debt" ? "debts" : "assets"] += money.minor;
    if (money.about) sum.about = true;
    by.set(money.unit, sum);
  }
  const say = (unit: MoneyUnit, minor: number) => moneyText({ unit, minor });
  return { sums: [...by].map(([unit, s]) => ({ unit, assets: say(unit, s.assets), debts: s.debts ? say(unit, s.debts) : null, net: say(unit, s.assets - s.debts), ...(s.about ? { about: true as const } : {}) })), unread };
}

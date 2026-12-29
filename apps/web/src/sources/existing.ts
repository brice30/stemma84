/** Un acte peut-être déjà dans l'arbre, proposé avant d'en créer un second (serveur : sources/existing.ts). */
import { t } from "../i18n.ts";

export interface ExistingSource {
  sourceId: string;
  title: string;
  callNumber?: string | null;
  view?: string | null;
  images?: number;
  cited?: boolean;
}

/** « Acte de baptême - DUPONT Jean (cote GG 1, vue 12, sans image, cité nulle part) » : de quoi le reconnaître. */
export function existingSourceText(s: ExistingSource): string {
  const details = [
    s.callNumber && t("existing.callNumber", { value: s.callNumber }),
    s.view && t("existing.view", { value: s.view }),
    s.images !== undefined && (s.images === 0 ? t("existing.noImage") : s.images === 1 ? t("existing.oneImage") : t("existing.images", { count: s.images })),
    s.cited === false && t("existing.notCited"),
  ].filter(Boolean);
  return details.length ? `${s.title} (${details.join(", ")})` : s.title;
}

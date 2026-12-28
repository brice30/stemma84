import type { ReactNode } from "react";
import { t } from "../i18n.ts";

/**
 * Chiffre ou nom du tableau de bord qui mène à ce qu'il compte. Il garde
 * l'allure du texte (souligné en pointillés) pour ne pas charger la page.
 */
export function Go({ onClick, title, expanded, children }: { onClick: () => void; title?: string; expanded?: boolean; children: ReactNode }) {
  return (
    <button type="button" className="go" onClick={onClick} title={title ?? t("dashboard.seePeople")} aria-expanded={expanded}>
      {children}
    </button>
  );
}

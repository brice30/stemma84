/**
 * Aperçu d'une proposition de l'IA : ce que l'accepter changerait, champ par
 * champ, avant / après. Le serveur joue la proposition à blanc sur une copie de
 * l'arbre (POST /api/proposals/:id/preview) : rien n'est enregistré, et une
 * proposition qui échouerait le dit d'avance.
 *
 * Chargé à la demande (bouton « Aperçu ») : chaque essai copie l'arbre en mémoire.
 */
import { useEffect, useState } from "react";
import { api } from "../api.ts";
import { errorText, t } from "../i18n.ts";
import { ChangeList, refText, type Ref, type RowChange } from "./ChangeList.tsx";

interface Preview {
  simulated: boolean;
  ok?: boolean;
  error?: string;
  changes: RowChange[];
  source?: Ref | null;
  event?: Ref | null;
}

export function ProposalPreview({ id }: { id: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Preview>("POST", `/api/proposals/${id}/preview`, {})
      .then(setPreview)
      .catch((e: unknown) => setError(errorText(e)));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!preview) return <p className="hint">{t("preview.loading")}</p>;
  if (!preview.simulated) {
    return (
      <div className="proposal-diff">
        <p>
          {preview.source
            ? t("preview.imageInSource", { source: preview.source.name })
            : preview.event
              ? t("preview.imageForEvent", { event: refText(preview.event) })
              : t("preview.imageNoTarget")}
        </p>
      </div>
    );
  }
  if (!preview.ok) {
    return (
      <div className="proposal-diff">
        <p className="error">
          {t("preview.wouldFail")} {errorText({ code: preview.error ?? "unknown", details: {} })}
        </p>
        <p className="hint">{t("preview.wouldFailHint")}</p>
      </div>
    );
  }
  if (preview.changes.length === 0) return <p className="hint proposal-diff">{t("preview.nothing")}</p>;
  return <ChangeList changes={preview.changes} />;
}

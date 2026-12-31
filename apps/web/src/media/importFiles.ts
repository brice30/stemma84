/**
 * Fichiers du dossier d'import du serveur, pour en choisir un comme image d'un
 * acte. La liste est relue quand on revient à la page : on vient souvent d'y
 * copier l'image depuis un autre programme.
 */
import { useEffect, useMemo, useState } from "react";
import { suggestImportFiles, type ImportCandidate, type ImportClues, type ImportSuggestion } from "@stemma84/core";
import { api, ApiError, isLimitedToBranch } from "../api.ts";
import { apiUrl } from "../treeBase.ts";

export interface ImportFile {
  path: string;
  size: number;
  modifiedAt: string;
  /** Une proposition de l'IA attend déjà pour ce fichier. */
  proposed: boolean;
  /** La page du registre, retrouvée par le serveur quand la cote de l'acte dit une pièce. */
  page?: ImportCandidate["page"];
}

export const importFileUrl = (path: string) => apiUrl(`/api/media/import/file?path=${encodeURIComponent(path)}`);

/** Les fichiers du dossier d'import ; vide tant qu'ils ne sont pas lus, ou si le compte n'y a pas droit. Relus quand `again` change. */
export function useImportFiles(enabled: boolean, again: unknown = null): ImportFile[] {
  const [files, setFiles] = useState<ImportFile[]>([]);
  const allowed = enabled && !isLimitedToBranch();
  useEffect(() => {
    if (!allowed) return;
    let current = true;
    const load = () =>
      void api<{ files: ImportFile[] }>("GET", "/api/media/import?names=1").then(
        (r) => current && setFiles(r.files),
        () => undefined,
      );
    load();
    window.addEventListener("focus", load);
    return () => {
      current = false;
      window.removeEventListener("focus", load);
    };
  }, [allowed, again]);
  return allowed ? files : [];
}

/** Les fichiers qui sont sans doute l'image de l'acte, d'après leur nom. */
export function useImportSuggestions(files: ImportFile[], { url, callNumber, view, date, people, department, census }: ImportClues): ImportSuggestion[] {
  return useMemo(
    // Un fichier vide est une copie interrompue.
    () => suggestImportFiles(files.filter((f) => f.size > 0), { url, callNumber, view, date, people, department, census }),
    [files, url, callNumber, view, date, people, department, census],
  );
}

/** Le fichier lui-même, pour l'afficher à côté de la saisie. */
export async function readImportFile(path: string): Promise<File> {
  const response = await fetch(importFileUrl(path), { credentials: "same-origin" });
  if (!response.ok) {
    const answer = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(response.status, answer?.error ?? `http_${response.status}`);
  }
  const blob = await response.blob();
  return new File([blob], path.split("/").pop()!, { type: blob.type });
}

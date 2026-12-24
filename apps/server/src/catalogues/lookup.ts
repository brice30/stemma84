/**
 * Lecture d'une commune dans le catalogue livré avec Stemma84 (catalogues.db),
 * pour créer un lieu choisi pendant la saisie d'un événement : « Vienne (38) »
 * reçoit le nom du département, la région, le code postal et les coordonnées.
 */
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { fold } from "@stemma84/core";

export const DEFAULT_CATALOGUE = fileURLToPath(new URL("../../catalogues/catalogues.db", import.meta.url));
export const cataloguePath = () => process.env.STEMMA_CATALOGUES ?? DEFAULT_CATALOGUE;

export interface CatalogueCommune {
  departmentName: string | null;
  regionName: string | null;
  country: string;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
}

/** La commune de ce nom dans ce département (actuelle d'abord), ou null (catalogue absent, rien trouvé). */
export function catalogueCommune(name: string, departmentCode: string, path = cataloguePath()): CatalogueCommune | null {
  if (!existsSync(path)) return null;
  const catalogue = new DatabaseSync(path, { readOnly: true });
  try {
    const r = catalogue
      .prepare(
        `SELECT department_name, region_name, country, postal_codes, latitude, longitude FROM communes
         WHERE folded = ? AND department_code = ? ORDER BY kind = 'current' DESC LIMIT 1`,
      )
      .get(fold(name).trim(), departmentCode) as Record<string, unknown> | undefined;
    if (!r) return null;
    const str = (v: unknown) => (v === null || v === undefined ? null : String(v));
    return {
      departmentName: str(r.department_name),
      regionName: str(r.region_name),
      country: str(r.country) ?? "France",
      postalCode: str(r.postal_codes)?.split(",")[0]?.trim() ?? null,
      latitude: r.latitude === null ? null : Number(r.latitude),
      longitude: r.longitude === null ? null : Number(r.longitude),
    };
  } finally {
    catalogue.close();
  }
}

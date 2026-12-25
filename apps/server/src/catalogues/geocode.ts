/**
 * Recherche d'un lieu ou d'une adresse sur OpenStreetMap (Nominatim) ou à l'IGN
 * (Géoplateforme, adresses et lieux-dits de France), pour le géolocaliser comme
 * le fait Heredis : on tape le nom, on choisit dans les réponses, puis
 * « Compléter » (remplir ce qui manque) ou « Remplacer » (tout reprendre).
 *
 * La recherche part du serveur de Stemma84 : seul le texte cherché est envoyé,
 * jamais un nom de personne ni d'autre donnée de l'arbre. Nominatim demande
 * au plus une recherche par seconde et un nom d'application : on cherche quand
 * on clique sur « Chercher », jamais pendant la frappe.
 */
import { regionOfDepartment } from "@stemma84/core";

export type GeoSource = "osm" | "ign";

export interface GeoResult {
  source: GeoSource;
  /** Libellé complet de la réponse, tel que le service le donne. */
  label: string;
  /** Nom de la commune (ou du lieu), à reprendre comme nom du lieu. */
  name: string;
  latitude: number;
  longitude: number;
  postalCode: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  regionName: string | null;
  country: string | null;
  /** Ce que désigne la réponse : commune, adresse, rue, lieu-dit… */
  kind: string | null;
}

const USER_AGENT = "Stemma84 (logiciel libre de genealogie)";
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let geoFetch: Fetch = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
/** Pour les tests : remplace l'accès au réseau. */
export function setGeoFetch(f: Fetch) {
  geoFetch = f;
}

// Nominatim : une requête par seconde au plus, pour tout le serveur.
let lastOsm = 0;
async function politeWait() {
  const wait = lastOsm + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastOsm = Date.now();
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const DEPARTMENT = /^(\d{2,3}|2[AB])$/;

export async function geocode(source: GeoSource, query: string): Promise<GeoResult[]> {
  const q = query.trim().slice(0, 200);
  if (q.length < 2) return [];
  if (source === "ign") {
    const url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=10`;
    const response = await geoFetch(url, { headers: { "User-Agent": USER_AGENT } });
    if (!response.ok) throw new Error(`ign ${response.status}`);
    const data = (await response.json()) as { features?: { geometry?: { coordinates?: number[] }; properties?: Record<string, unknown> }[] };
    return (data.features ?? []).flatMap((f) => {
      const [lon, lat] = f.geometry?.coordinates ?? [];
      const p = f.properties ?? {};
      if (typeof lat !== "number" || typeof lon !== "number") return [];
      // context : « 38, Isère, Auvergne-Rhône-Alpes »
      const [dep, depName, region] = String(p.context ?? "").split(",").map((s) => s.trim());
      const code = dep && DEPARTMENT.test(dep) ? dep : null;
      return [
        {
          source: "ign" as const,
          label: str(p.label) ?? q,
          name: str(p.city) ?? str(p.name) ?? q,
          latitude: lat,
          longitude: lon,
          postalCode: str(p.postcode),
          departmentCode: code,
          departmentName: str(depName),
          regionName: str(region) ?? regionOfDepartment(code),
          country: "France",
          kind: str(p.type),
        },
      ];
    });
  }
  await politeWait();
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=10&accept-language=fr`;
  const response = await geoFetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "fr" } });
  if (!response.ok) throw new Error(`osm ${response.status}`);
  const data = (await response.json()) as { display_name?: string; lat?: string; lon?: string; type?: string; addresstype?: string; address?: Record<string, string> }[];
  return data.flatMap((r) => {
    const lat = Number(r.lat);
    const lon = Number(r.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const a = r.address ?? {};
    // Code du département français dans ISO3166-2-lvl6 (« FR-38 »).
    const dep = a.country_code === "fr" ? (a["ISO3166-2-lvl6"] ?? "").replace(/^FR-/, "") : "";
    return [
      {
        source: "osm" as const,
        label: r.display_name ?? q,
        name: str(a.city) ?? str(a.town) ?? str(a.village) ?? str(a.municipality) ?? str(a.hamlet) ?? str(r.display_name?.split(",")[0]) ?? q,
        latitude: lat,
        longitude: lon,
        postalCode: str(a.postcode),
        departmentCode: DEPARTMENT.test(dep) ? dep : null,
        departmentName: str(a.county) ?? str(a.state_district),
        regionName: str(a.state),
        country: str(a.country),
        kind: str(r.addresstype) ?? str(r.type),
      },
    ];
  });
}

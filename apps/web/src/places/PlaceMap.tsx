/**
 * La carte de l'écran Lieux (Leaflet), à la manière de Gramps Web :
 * - des points regroupés par secteur quand on dézoome (chiffre = nombre de lieux) ;
 * - une couche de densité (carte de chaleur) pesée par le nombre d'événements ;
 * - le parcours d'une personne : ses lieux reliés dans l'ordre des dates ;
 * - un clic sur la carte pour placer un lieu (mode « placer »).
 *
 * Fonds de carte : OpenStreetMap, et ceux de l'IGN (Géoplateforme, sans clé) :
 * Plan IGN, carte de l'état-major (1820-1866), carte de Cassini (XVIIIe siècle).
 * Les tuiles viennent d'Internet : hors connexion (application Windows sans réseau),
 * le fond reste vide, les points restent affichés et un message le dit.
 *
 * OpenStreetMap refuse les demandes qui ne disent pas de quel site elles viennent
 * (il envoie alors une image « Access blocked » à la place de chaque tuile). Le
 * reste de l'application ne le dit à personne (Referrer-Policy: same-origin) ;
 * pour ces tuiles seulement, l'adresse du site est jointe, sans la page. S'il
 * refuse quand même, la carte passe au Plan IGN (onRefused).
 */
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MarkerClusterGroup } from "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { HeatLayer } from "leaflet.heat";
import { t } from "../i18n.ts";

export const BASES = ["osm", "ign", "etatmajor", "cassini"] as const;
export type Base = (typeof BASES)[number];

const IGN = (layer: string, matrixSet: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=${matrixSet}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=${format}`;
const IGN_CREDIT = '© <a href="https://www.ign.fr/" target="_blank" rel="noreferrer">IGN</a>';
const TILES: Record<Base, { url: string; minZoom: number; maxZoom: number; attribution: string }> = {
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    minZoom: 2,
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
  },
  ign: { url: IGN("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "PM_0_19", "image/png"), minZoom: 2, maxZoom: 19, attribution: IGN_CREDIT },
  etatmajor: { url: IGN("GEOGRAPHICALGRIDSYSTEMS.ETATMAJOR40", "PM_6_15", "image/jpeg"), minZoom: 6, maxZoom: 15, attribution: IGN_CREDIT },
  cassini: { url: IGN("BNF-IGNF_GEOGRAPHICALGRIDSYSTEMS.CASSINI", "PM_6_14", "image/png"), minZoom: 6, maxZoom: 14, attribution: `${IGN_CREDIT}, BnF` },
};

/** Couleur d'un point selon ce qui s'y est passé (même palette que la frise). */
export const CATEGORY_COLORS = { birth: "#14b8a6", union: "#ec4899", death: "#64748b", other: "#f59e0b" } as const;
export type Category = keyof typeof CATEGORY_COLORS;

export interface MapPoint {
  key: string;
  latitude: number;
  longitude: number;
  /** Nombre d'événements : taille du point et poids dans la densité. */
  count: number;
  category: Category;
  title: string;
  selected?: boolean;
}
export interface JourneyStep {
  latitude: number;
  longitude: number;
  label: string;
}

/** Contenu d'une tuile réduit à 16 × 16 points, ou null (tuile unie, comme la mer, ou illisible). */
function tilePrint(tile: HTMLImageElement): string | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const c = canvas.getContext("2d")!;
    c.drawImage(tile, 0, 0, 16, 16);
    const data = c.getImageData(0, 0, 16, 16).data;
    return data.some((v, i) => v !== data[i % 4]) ? data.join() : null;
  } catch {
    return null;
  }
}
/** Tuiles identiques et non unies à partir desquelles OpenStreetMap est tenu pour bloqué. */
const SAME_TILES = 4;

export function PlaceMap({
  base,
  points,
  density,
  journey,
  picking,
  focus,
  onPointClick,
  onPick,
  onRefused,
}: {
  base: Base;
  /** OpenStreetMap refuse d'envoyer la carte à cet ordinateur. */
  onRefused: () => void;
  points: MapPoint[];
  /** Carte de densité au lieu des points. */
  density: boolean;
  journey: JourneyStep[] | null;
  /** Le prochain clic sur la carte donne des coordonnées (pour placer un lieu). */
  picking: boolean;
  /** Recentrer sur ce point (lieu choisi dans la liste). */
  focus: { latitude: number; longitude: number; zoom?: number } | null;
  onPointClick: (key: string) => void;
  onPick: (latitude: number, longitude: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const offline = useRef<L.Control | null>(null);
  const layer = useRef<L.Layer | null>(null);
  const line = useRef<L.LayerGroup | null>(null);
  const fitted = useRef("");
  // Les rappels changent à chaque rendu : on garde les derniers sans recréer la carte.
  const callbacks = useRef({ onPointClick, onPick, onRefused, picking });
  callbacks.current = { onPointClick, onPick, onRefused, picking };

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: true, worldCopyJump: true }).setView([46.6, 2.4], 6);
    m.on("click", (e: L.LeafletMouseEvent) => {
      if (callbacks.current.picking) callbacks.current.onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });
    map.current = m;
    // La carte est dans une mise en page souple : elle recalcule sa taille quand la boîte change.
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => {
      resize.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current!;
    tiles.current?.remove();
    const spec = TILES[base];
    tiles.current = L.tileLayer(spec.url, { minZoom: spec.minZoom, maxZoom: spec.maxZoom, attribution: spec.attribution, crossOrigin: true, referrerPolicy: "strict-origin-when-cross-origin" }).addTo(m);
    // Aucune tuile reçue pour ce fond : sans doute pas de connexion. Une tuile isolée qui manque
    // (bord d'une carte ancienne) ne compte pas dès qu'une autre est arrivée.
    let loaded = 0;
    const prints = new Map<string, Set<string>>();
    let refused = false;
    const hideOffline = () => {
      offline.current?.remove();
      offline.current = null;
    };
    hideOffline();
    const refuse = () => {
      if (refused) return;
      refused = true;
      callbacks.current.onRefused();
    };
    tiles.current.on("tileload", (e: L.TileEvent) => {
      loaded++;
      hideOffline();
      if (base !== "osm" || refused) return;
      // La même image partout, qui n'est pas une étendue unie : l'avis de blocage, pas une carte.
      const print = tilePrint(e.tile as HTMLImageElement);
      if (!print) return;
      const at = prints.get(print) ?? prints.set(print, new Set()).get(print)!;
      at.add(`${e.coords.z}/${e.coords.x}/${e.coords.y}`);
      if (at.size >= SAME_TILES) refuse();
    });
    tiles.current.on("tileerror", () => {
      if (base === "osm" && loaded === 0 && navigator.onLine) return refuse();
      if (loaded > 0 || offline.current) return;
      const notice = new L.Control({ position: "bottomleft" });
      notice.onAdd = () => {
        const div = L.DomUtil.create("div", "map-offline");
        div.textContent = t("places.mapOffline");
        return div;
      };
      offline.current = notice.addTo(m);
    });
    m.setMinZoom(spec.minZoom);
    m.setMaxZoom(spec.maxZoom);
  }, [base]);

  useEffect(() => {
    const m = map.current!;
    layer.current?.remove();
    if (density) {
      const max = Math.max(1, ...points.map((p) => p.count));
      // Les greffons ont leurs types écrits pour Leaflet 2 : ce sont bien des couches Leaflet.
      layer.current = new HeatLayer(
        // Un lieu où rien ne s'est passé ne compte pas dans la densité.
        points.filter((p) => p.count > 0).map((p) => [p.latitude, p.longitude, Math.max(0.15, p.count / max)] as [number, number, number]),
        { radius: 28, blur: 22, maxZoom: 10, minOpacity: 0.25 },
      ) as unknown as L.Layer;
      m.addLayer(layer.current);
    } else {
      const group = new MarkerClusterGroup<L.Layer>({ showCoverageOnHover: false, maxClusterRadius: 45, spiderfyOnMaxZoom: true });
      for (const p of points) {
        const marker = L.circleMarker([p.latitude, p.longitude], {
          radius: Math.min(16, 5 + Math.sqrt(p.count) * 2),
          color: p.selected ? "#0f172a" : "#ffffff",
          weight: p.selected ? 3 : 1.5,
          fillColor: CATEGORY_COLORS[p.category],
          fillOpacity: 0.9,
        });
        marker.bindTooltip(p.title, { direction: "top", offset: [0, -6] });
        marker.on("click", () => callbacks.current.onPointClick(p.key));
        group.addLayer(marker);
      }
      layer.current = group as unknown as L.Layer;
      m.addLayer(layer.current);
    }
    // Premier affichage (ou autre sélection) : cadrer sur l'ensemble des points.
    const signature = `${points.length}:${density}`;
    if (points.length > 0 && fitted.current !== signature && !journey) {
      fitted.current = signature;
      m.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude])), { padding: [30, 30], maxZoom: 11 });
    }
  }, [points, density, journey]);

  useEffect(() => {
    const m = map.current!;
    line.current?.remove();
    line.current = null;
    if (!journey || journey.length === 0) return;
    const group = L.layerGroup();
    const latlngs = journey.map((s) => [s.latitude, s.longitude] as [number, number]);
    L.polyline(latlngs, { color: "#0f766e", weight: 3, opacity: 0.8, dashArray: "6 6" }).addTo(group);
    journey.forEach((s, i) => {
      L.marker(latlngs[i]!, {
        icon: L.divIcon({ className: "journey-step", html: `<span>${i + 1}</span>`, iconSize: [24, 24] }),
        zIndexOffset: 1000 + i,
      })
        .bindTooltip(s.label, { direction: "top", offset: [0, -10] })
        .addTo(group);
    });
    line.current = group.addTo(m);
    m.fitBounds(L.latLngBounds(latlngs), { padding: [40, 40], maxZoom: 12 });
  }, [journey]);

  useEffect(() => {
    if (focus) map.current!.setView([focus.latitude, focus.longitude], focus.zoom ?? Math.max(map.current!.getZoom(), 12));
  }, [focus]);

  useEffect(() => {
    box.current!.classList.toggle("picking", picking);
  }, [picking]);

  return <div ref={box} className="place-map" />;
}

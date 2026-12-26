/** Suite d'une liste chargée toute seule quand son dernier élément approche de l'écran. */
import { useEffect, useRef } from "react";

/** À poser sur l'élément qui suit la liste ; `length` : ce qui est déjà affiché. */
export function useAutoMore<T extends HTMLElement>(length: number, more: () => void) {
  const ref = useRef<T>(null);
  const latest = useRef(more);
  latest.current = more;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && latest.current(), { rootMargin: "800px" });
    observer.observe(el);
    // Recréé après chaque ajout : si la fin est encore à l'écran, la suite vient aussitôt.
    return () => observer.disconnect();
  }, [length]);
  return ref;
}

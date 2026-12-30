/**
 * Une adresse qui mène à l'image elle-même (fichier JPEG, PDF…, ou service IIIF), et non
 * à la visionneuse d'un site d'archives : Stemma84 peut alors la télécharger.
 * L'extension se lit dans le chemin seulement : « …/registre?img=vue_0004.jpg » est une visionneuse.
 */
export function isDirectImage(url: string | null): boolean {
  if (!url) return false;
  try {
    const { protocol, pathname } = new URL(url);
    return /^https?:$/.test(protocol) && (/\.(jpe?g|png|webp|tiff?|bmp|pdf)$/i.test(pathname) || /\/(full|max|square|(pct:)?[\d.,]+)\/[^/]+\/!?[\d.]+\/\w+\.\w+$/.test(pathname));
  } catch {
    return false;
  }
}

/**
 * Glisser-déposer de fichiers (images, PDF) sur une zone : fiche d'une source,
 * acte d'une personne, formulaire d'un événement. Une vignette de l'arbre que
 * l'on déplace n'est pas un fichier : elle est ignorée ici (voir ImageOrder).
 */
import { useState, type DragEvent } from "react";

export function useFileDrop(enabled: boolean, onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  if (!enabled) return { over: false, props: {} };
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      },
      onDragLeave: (e: DragEvent) => {
        // Passer sur un élément de la zone n'est pas en sortir.
        if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) setOver(false);
      },
      onDrop: (e: DragEvent) => {
        setOver(false);
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        onFiles([...e.dataTransfer.files]);
      },
    },
  };
}

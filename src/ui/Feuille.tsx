import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IcCroix } from "./Icones";

/**
 * Feuille qui monte du bas de l'écran (ville, conditions, filtres…).
 * Elle est rendue à la racine du document, pour passer au-dessus de la barre d'onglets.
 */
export function Feuille({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFermer();
    };
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", surTouche);
    return () => {
      document.body.style.overflow = avant;
      window.removeEventListener("keydown", surTouche);
    };
  }, [onFermer]);

  return createPortal(
    <div className="apparait fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[3px]" onClick={onFermer}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onClick={(e) => e.stopPropagation()}
        className="feuille max-h-[88dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-[34px] bg-haut px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] shadow-[0_-1px_0_0_var(--trait-fort),0_-24px_60px_-10px_rgb(0_0_0/0.6)]"
      >
        <div className="sticky top-0 z-10 -mx-5 bg-haut px-5 pt-2.5 pb-3">
          <span aria-hidden className="mx-auto block h-[5px] w-10 rounded-full bg-trait-fort" />
          <div className="mt-3 flex items-center justify-between gap-3">
            <h2 className="nom text-[24px]">{titre}</h2>
            <button
              type="button"
              onClick={onFermer}
              aria-label="Fermer"
              className="presse inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-texte-2"
            >
              <IcCroix taille={17} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

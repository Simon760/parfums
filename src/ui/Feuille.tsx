import { useEffect, type ReactNode } from "react";
import { IcCroix } from "./Icones";

/** Feuille qui monte du bas de l'écran (choix d'une ville, filtres…). */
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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65" onClick={onFermer}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titre}
        onClick={(e) => e.stopPropagation()}
        className="monte max-h-[86dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-trait bg-surface p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="nom text-[26px]">{titre}</h2>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <IcCroix taille={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

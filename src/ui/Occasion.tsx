import { OCCASIONS } from "../domaine/listes";
import type { Occasion } from "../domaine/schema";
import { LIBELLE_OCCASION } from "../domaine/texte";
import { preciserOccasion, type EntreeJournal } from "../etat/journal";
import { Puce } from "./Composants";
import { Feuille } from "./Feuille";

/**
 * « Pour quelle occasion ? » : précise l'occasion d'un port déjà inscrit au journal.
 * Toujours facultatif : fermer la feuille ne change rien.
 */
export function FeuilleOccasion({ entree, intro, onFermer }: { entree: EntreeJournal; intro: string; onFermer: () => void }) {
  const choisir = (o: Occasion | null) => {
    preciserOccasion(entree.id, o);
    onFermer();
  };
  return (
    <Feuille titre="Pour quelle occasion ?" onFermer={onFermer}>
      <p className="text-[14px] leading-snug text-texte-2">{intro}</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Occasion">
        {OCCASIONS.map((o) => (
          <Puce key={o} actif={entree.occasion === o} onClick={() => choisir(o)}>
            {LIBELLE_OCCASION[o]}
          </Puce>
        ))}
      </div>
      <button
        type="button"
        onClick={() => choisir(null)}
        className="presse mt-5 flex min-h-[52px] w-full items-center justify-center rounded-full border border-trait-fort text-[14.5px] font-bold text-texte-2"
      >
        Sans occasion précise
      </button>
    </Feuille>
  );
}

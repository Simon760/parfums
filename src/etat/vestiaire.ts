/**
 * Mes filtres du vestiaire (Style, Saison, Intensité) : gardés sur ce téléphone et retrouvés à la prochaine
 * ouverture. C'est un réglage d'écran, pas une information sur mes parfums : il ne va ni dans la base, ni
 * dans la synchronisation, ni dans l'export.
 */
import { useMemo } from "react";
import { lireFiltres, SANS_FILTRE, type FiltresVestiaire } from "../domaine/filtres";
import { creerStock, useStock } from "./stock";

/** Ce qui est écrit sur le téléphone n'est jamais cru sur parole : `lireFiltres` écarte ce qui n'existe plus. */
const gardes = creerStock<unknown>(SANS_FILTRE, "olfacto.vestiaire.filtres");

export function filtresVestiaire(): FiltresVestiaire {
  return lireFiltres(gardes.lire());
}

export function changerFiltres(suite: (avant: FiltresVestiaire) => FiltresVestiaire): void {
  gardes.ecrire((avant: unknown) => suite(lireFiltres(avant)));
}

export function effacerFiltres(): void {
  gardes.ecrire(SANS_FILTRE);
}

export function useFiltresVestiaire(): FiltresVestiaire {
  const brut = useStock(gardes);
  return useMemo(() => lireFiltres(brut), [brut]);
}

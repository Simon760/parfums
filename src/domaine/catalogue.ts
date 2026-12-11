/**
 * Le catalogue embarqué dans l'app. Il est validé par `npm run valider` avant chaque build :
 * on ne refait pas la validation au démarrage.
 */
import brut from "../../data/olfactotheque_db.json";
import type { Catalogue, Combo, Parfum } from "./schema";
import { normaliser } from "./texte";

export const catalogue = brut as unknown as Catalogue;
export const parfums: Parfum[] = catalogue.parfums;

const PAR_ID = new Map(parfums.map((p) => [p.id, p]));

export function parfumParId(id: string | undefined): Parfum | undefined {
  return id ? PAR_ID.get(id) : undefined;
}

export function combosDe(id: string): Combo[] {
  return catalogue.layerings.combos.filter((c) => c.base === id || c.dessus === id);
}

export function notesDe(p: Parfum): string[] {
  const py = p.pyramide;
  return [...py.tete, ...py.coeur, ...py.fond, ...py.notes_cles];
}

/** Texte de recherche d'un parfum : nom, alias, marque, notes, accords, parfumeurs. */
const INDEX = new Map(
  parfums.map((p) => [
    p.id,
    normaliser([p.nom, ...p.alias, p.marque, p.ligne ?? "", ...notesDe(p), ...p.accords, ...p.parfumeurs].join(" ")),
  ]),
);

export function correspond(p: Parfum, requete: string): boolean {
  const mots = normaliser(requete).split(" ").filter(Boolean);
  const texte = INDEX.get(p.id) ?? "";
  return mots.every((m) => texte.includes(m));
}

/** Retrouve un parfum de la collection à partir d'un libellé libre (« Erba Pura (Xerjoff) »). */
export function parfumParLibelle(libelle: string): Parfum | undefined {
  const l = normaliser(libelle);
  return parfums.find((p) => l.startsWith(normaliser(p.nom)) || p.alias.some((a) => l.startsWith(normaliser(a))));
}

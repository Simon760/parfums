/**
 * Journal de port, stocké sur l'appareil. Une fois connecté, `src/nuage` le recopie
 * dans la base en ligne (Firestore) et le suit d'un appareil à l'autre.
 */
import type { Moment, Occasion } from "../domaine/schema";
import { historiqueVide, type Historique } from "../domaine/reco";
import { dateLocale } from "./reglages";
import { creerStock } from "./stock";

export interface EntreeJournal {
  id: string;
  /** AAAA-MM-JJ, date locale. */
  date: string;
  creeLe: string;
  parfumId: string;
  comboId: string | null;
  ville: string | null;
  meteo: { temperature: number; humidite: number | null; vent: number | null } | null;
  moment: Moment;
  occasion: Occasion | null;
  dedans: boolean;
}

export const journal = creerStock<EntreeJournal[]>([], "olfacto.journal");

export function ajouterAuJournal(e: Omit<EntreeJournal, "id" | "date" | "creeLe">): EntreeJournal {
  const maintenant = new Date();
  const entree: EntreeJournal = {
    ...e,
    id: `${maintenant.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    date: dateLocale(maintenant),
    creeLe: maintenant.toISOString(),
  };
  journal.ecrire((avant) => [entree, ...avant]);
  return entree;
}

/** Les entrées retirées (identifiant → date du retrait) : la trace qui permet de les retirer aussi ailleurs. */
export const journalRetires = creerStock<Record<string, string>>({}, "olfacto.journal.retires");

export function retirerDuJournal(id: string): void {
  journalRetires.ecrire((avant) => ({ ...avant, [id]: new Date().toISOString() }));
  journal.ecrire((avant) => avant.filter((e) => e.id !== id));
}

export function historiqueDepuis(entrees: EntreeJournal[], aujourdHui = dateLocale()): Historique {
  const h = historiqueVide(aujourdHui);
  for (const e of entrees) {
    const connu = h.dernierPort[e.parfumId];
    if (!connu || e.date > connu) h.dernierPort[e.parfumId] = e.date;
  }
  return h;
}

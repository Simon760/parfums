/**
 * Journal de port, stocké sur l'appareil. Une fois connecté, `src/nuage` le recopie
 * dans la base en ligne (Firestore) et le suit d'un appareil à l'autre.
 */
import type { Moment, NiveauVent, Occasion } from "../domaine/schema";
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
  /** `rafales` et `niveauVent` n'existent que sur les entrées créées depuis la version 1.2. */
  meteo: { temperature: number; humidite: number | null; vent: number | null; rafales?: number | null; niveauVent?: NiveauVent } | null;
  moment: Moment;
  occasion: Occasion | null;
  dedans: boolean;
  /** Ma réponse à « C'était comment ? ». */
  ressenti?: Ressenti;
  /** Date de la dernière modification : entre deux appareils, la version la plus récente l'emporte. */
  modifieLe?: string;
}

export const RESSENTIS = ["parfait", "trop_frais", "trop_lourd", "trop_fort", "pas_assez_de_tenue"] as const;
export type Ressenti = (typeof RESSENTIS)[number];

export const LIBELLE_RESSENTI: Record<Ressenti, string> = {
  parfait: "Parfait",
  trop_frais: "Trop frais, trop froid",
  trop_lourd: "Trop lourd, trop chaud",
  trop_fort: "Trop fort",
  pas_assez_de_tenue: "Pas assez de tenue",
};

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

/** Enregistre ma réponse à « C'était comment ? » sur une entrée ; `null` l'efface. */
export function noterRessenti(id: string, ressenti: Ressenti | null): void {
  const modifieLe = new Date().toISOString();
  journal.ecrire((avant) =>
    avant.map((e) => {
      if (e.id !== id) return e;
      const { ressenti: _ancien, ...reste } = e;
      return ressenti ? { ...reste, ressenti, modifieLe } : { ...reste, modifieLe };
    }),
  );
}

/** id du parfum → date (AAAA-MM-JJ) de son dernier port. */
export function derniersPorts(entrees: EntreeJournal[]): Record<string, string> {
  const dernier: Record<string, string> = {};
  for (const e of entrees) {
    const connu = dernier[e.parfumId];
    if (!connu || e.date > connu) dernier[e.parfumId] = e.date;
  }
  return dernier;
}

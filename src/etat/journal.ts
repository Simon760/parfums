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
  /**
   * Ce que « Que porter ? » en disait quand je l'ai choisi : sa place dans le classement du moment.
   * `null` : il était hors classement (écarté par une de mes règles, huile, en pause, base de layering).
   * Absent sur les entrées créées avant que la liste des compatibles n'existe.
   */
  proposition?: PlaceAuClassement | null;
  /** Date de la dernière modification : entre deux appareils, la version la plus récente l'emporte. */
  modifieLe?: string;
}

export interface PlaceAuClassement {
  /** 1 pour le premier. */
  rang: number;
  /** Nombre de parfums classés ce jour-là. */
  sur: number;
  /** Son adéquation, en pourcentage. */
  adequation: number;
  /** Où il s'affichait : dans mes trois parfums, dans « Aussi compatibles », ou dans le reste du classement. */
  liste: "trois" | "compatibles" | "reste";
}

export const RESSENTIS = ["parfait", "trop_frais", "trop_lourd", "trop_fort", "pas_senti", "pas_assez_de_tenue"] as const;
export type Ressenti = (typeof RESSENTIS)[number];

export const LIBELLE_RESSENTI: Record<Ressenti, string> = {
  parfait: "Parfait",
  trop_frais: "Trop frais, trop froid",
  trop_lourd: "Trop lourd, trop chaud",
  trop_fort: "Trop fort",
  pas_senti: "On ne me sentait pas",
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

/** Précise après coup pour quelle occasion je l'ai porté ; `null` revient à « sans occasion précise ». */
export function preciserOccasion(id: string, occasion: Occasion | null): void {
  const modifieLe = new Date().toISOString();
  journal.ecrire((avant) => avant.map((e) => (e.id === id && e.occasion !== occasion ? { ...e, occasion, modifieLe } : e)));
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

/** Ce que je porte, compté parfum par parfum : le décompte que l'export joint au journal. */
export interface PortsDUnParfum {
  parfum: string;
  nom: string;
  ports: number;
  /** AAAA-MM-JJ. */
  dernier_port: string;
  par_moment: Partial<Record<Moment, number>>;
  /** `non_precisee` : les ports inscrits sans occasion. */
  par_occasion: Partial<Record<Occasion | "non_precisee", number>>;
  dehors: number;
  dedans: number;
  /** Réponses à « C'était comment ? ». */
  ressentis: Partial<Record<Ressenti, number>>;
  /** Ports dont l'app a retenu ce que « Que porter ? » en disait (entrées créées depuis la liste des compatibles). */
  avis_connu: number;
  /** Parmi eux : il était dans mes trois parfums ; dans « Aussi compatibles » ; ailleurs (moins adapté, écarté, hors classement). */
  dans_les_trois: number;
  parmi_les_compatibles: number;
  ailleurs: number;
}

export interface BilanDesPorts {
  ports: number;
  /** Premier et dernier jour du journal, AAAA-MM-JJ ; `null` si le journal est vide. */
  du: string | null;
  au: string | null;
  /** Du plus porté au moins porté ; à égalité, le plus récemment porté d'abord. */
  par_parfum: PortsDUnParfum[];
}

/** Compte les ports du journal. Rien d'autre que des additions : aucune donnée n'est déduite. */
export function bilanDesPorts(entrees: EntreeJournal[], nomDe: (id: string) => string = (id) => id): BilanDesPorts {
  const parParfum = new Map<string, PortsDUnParfum>();
  const plus = <K extends string>(compte: Partial<Record<K, number>>, cle: K) => {
    compte[cle] = (compte[cle] ?? 0) + 1;
  };
  let du: string | null = null;
  let au: string | null = null;
  for (const e of entrees) {
    if (du === null || e.date < du) du = e.date;
    if (au === null || e.date > au) au = e.date;
    let x = parParfum.get(e.parfumId);
    if (!x) {
      x = { parfum: e.parfumId, nom: nomDe(e.parfumId), ports: 0, dernier_port: e.date, par_moment: {}, par_occasion: {}, dehors: 0, dedans: 0, ressentis: {}, avis_connu: 0, dans_les_trois: 0, parmi_les_compatibles: 0, ailleurs: 0 };
      parParfum.set(e.parfumId, x);
    }
    x.ports += 1;
    if (e.date > x.dernier_port) x.dernier_port = e.date;
    plus(x.par_moment, e.moment);
    plus(x.par_occasion, e.occasion ?? "non_precisee");
    if (e.dedans) x.dedans += 1;
    else x.dehors += 1;
    if (e.ressenti) plus(x.ressentis, e.ressenti);
    if (e.proposition !== undefined) {
      x.avis_connu += 1;
      if (e.proposition?.liste === "trois") x.dans_les_trois += 1;
      else if (e.proposition?.liste === "compatibles") x.parmi_les_compatibles += 1;
      else x.ailleurs += 1;
    }
  }
  const par_parfum = [...parParfum.values()].sort(
    (a, b) => b.ports - a.ports || (a.dernier_port < b.dernier_port ? 1 : a.dernier_port > b.dernier_port ? -1 : 0) || (a.parfum < b.parfum ? -1 : 1),
  );
  return { ports: entrees.length, du, au, par_parfum };
}

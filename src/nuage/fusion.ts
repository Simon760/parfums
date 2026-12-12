/**
 * Rapprochement entre les données de l'appareil et celles de la base en ligne.
 * Fonctions pures : ni réseau ni stockage, pour pouvoir les tester.
 *
 * Principe : on n'efface jamais une entrée parce qu'elle manque en face (une liste vide peut
 * seulement vouloir dire « pas encore chargée »). Un retrait laisse une trace, et c'est elle qui voyage.
 */
import type { EntreeJournal } from "../etat/journal";
import type { Ville } from "../etat/reglages";

/** Un document de `users/{uid}/journal` : une entrée, ou la trace de son retrait. */
export type FicheJournal =
  | { id: string; supprime: false; entree: EntreeJournal }
  | { id: string; supprime: true; retireLe: string };

export interface FusionJournal {
  journal: EntreeJournal[];
  retires: Record<string, string>;
  /** Ce que la base en ligne n'a pas encore. */
  aEnvoyer: FicheJournal[];
  /** Vrai si l'appareil doit être mis à jour. */
  change: boolean;
}

export function fusionnerJournal(local: EntreeJournal[], retires: Record<string, string>, distant: FicheJournal[]): FusionJournal {
  const enFace = new Set(distant.map((f) => f.id));
  const traces = { ...retires };
  const aEnvoyer: FicheJournal[] = [];
  let change = false;

  // Les retraits faits sur un autre appareil.
  for (const f of distant) {
    if (f.supprime && !(f.id in traces)) {
      traces[f.id] = f.retireLe;
      change = true;
    }
  }

  const garde = local.filter((e) => !(e.id in traces));
  if (garde.length !== local.length) change = true;
  const presents = new Set(garde.map((e) => e.id));

  for (const f of distant) {
    if (f.supprime) continue;
    if (f.id in traces) {
      // Retirée ici, encore vivante en face : on envoie la trace.
      aEnvoyer.push({ id: f.id, supprime: true, retireLe: traces[f.id]! });
    } else if (!presents.has(f.id)) {
      garde.push(f.entree);
      presents.add(f.id);
      change = true;
    }
  }

  for (const e of garde) {
    if (!enFace.has(e.id)) aEnvoyer.push({ id: e.id, supprime: false, entree: e });
  }

  if (!change) return { journal: local, retires, aEnvoyer, change };
  garde.sort((a, b) => (a.creeLe < b.creeLe ? 1 : a.creeLe > b.creeLe ? -1 : 0));
  return { journal: garde, retires: traces, aEnvoyer, change };
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Lit un document du journal en ligne ; `null` s'il n'a pas la forme attendue (il est alors ignoré). */
export function lireFiche(id: string, donnees: unknown): FicheJournal | null {
  if (!estObjet(donnees)) return null;
  if (donnees.supprime === true) {
    return { id, supprime: true, retireLe: typeof donnees.retireLe === "string" ? donnees.retireLe : new Date(0).toISOString() };
  }
  const e = donnees.entree;
  if (!estObjet(e) || e.id !== id) return null;
  if (typeof e.date !== "string" || typeof e.creeLe !== "string" || typeof e.parfumId !== "string" || typeof e.moment !== "string") return null;
  return { id, supprime: false, entree: e as unknown as EntreeJournal };
}

/** Le document `users/{uid}/reglages/app`. */
export interface ReglagesEnLigne {
  villes: Ville[];
  villeCourante: string;
  theme: "sombre" | "clair";
  modifieLe: string;
}

export function lireReglages(donnees: unknown): ReglagesEnLigne | null {
  if (!estObjet(donnees)) return null;
  const { villes, villeCourante, theme, modifieLe } = donnees;
  if (!Array.isArray(villes) || villes.length === 0 || typeof villeCourante !== "string" || typeof modifieLe !== "string") return null;
  if (theme !== "sombre" && theme !== "clair") return null;
  const valides = villes.every((v) => estObjet(v) && typeof v.id === "string" && typeof v.nom === "string" && typeof v.latitude === "number" && typeof v.longitude === "number");
  if (!valides) return null;
  return { villes: villes as Ville[], villeCourante, theme, modifieLe };
}

/** Les réglages les plus récents l'emportent, d'où qu'ils viennent. */
export function arbitrerReglages(localModifieLe: string | null, distant: ReglagesEnLigne | null): "recevoir" | "envoyer" | "rien" {
  if (!distant) return localModifieLe ? "envoyer" : "rien";
  if (!localModifieLe || distant.modifieLe > localModifieLe) return "recevoir";
  return distant.modifieLe < localModifieLe ? "envoyer" : "rien";
}

/**
 * Rapprochement entre les données de l'appareil et celles de la base en ligne.
 * Fonctions pures : ni réseau ni stockage, pour pouvoir les tester.
 *
 * Principe : on n'efface jamais une entrée parce qu'elle manque en face (une liste vide peut
 * seulement vouloir dire « pas encore chargée »). Un retrait laisse une trace, et c'est elle qui voyage.
 */
import { ENDROITS, LIEUX_FLACON } from "../domaine/flacons";
import { NIVEAUX_ETRE_SENTI } from "../domaine/listes";
import type { EntreeJournal } from "../etat/journal";
import type { FichePerso } from "../etat/perso";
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
    } else {
      // Présente des deux côtés : la version modifiée le plus récemment l'emporte (réponse à « C'était comment ? »).
      const rang = garde.findIndex((e) => e.id === f.id);
      const ici = garde[rang]!.modifieLe ?? "";
      const enFaceLe = f.entree.modifieLe ?? "";
      if (enFaceLe > ici) {
        garde[rang] = f.entree;
        change = true;
      } else if (ici > enFaceLe) {
        aEnvoyer.push({ id: f.id, supprime: false, entree: garde[rang]! });
      }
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

/** Une fiche datée : entre deux copies de même identifiant, la plus récente l'emporte. */
export interface FicheDatee {
  id: string;
  modifieLe: string;
}

export interface FusionFiches<T> {
  fiches: T[];
  /** Ce que la base en ligne n'a pas encore, ou a dans une version plus ancienne. */
  aEnvoyer: T[];
  /** Vrai si l'appareil doit être mis à jour. */
  change: boolean;
}

/**
 * Rapproche deux listes de fiches datées (mes données personnelles : `users/{uid}/perso`, ou une sauvegarde importée).
 * Rien n'est jamais effacé : une fiche absente d'un côté y est recopiée, et un retrait est lui-même une fiche
 * (marquée `supprime`) qui voyage comme les autres.
 *
 * `priorite` : « recent » (la version la plus récente gagne), ou « distant » pour le tout premier rapprochement
 * d'un appareil avec un compte : ce qui est déjà en ligne l'emporte alors sur un appareil qui vient de démarrer.
 */
export function fusionnerFiches<T extends FicheDatee>(local: T[], distant: T[], priorite: "recent" | "distant" = "recent"): FusionFiches<T> {
  const ici = new Map(local.map((f) => [f.id, f]));
  const enFace = new Map(distant.map((f) => [f.id, f]));
  let change = false;
  for (const d of distant) {
    const l = ici.get(d.id);
    if (!l || d.modifieLe > l.modifieLe || (priorite === "distant" && d.modifieLe !== l.modifieLe)) {
      ici.set(d.id, d);
      change = true;
    }
  }
  if (!change) {
    return { fiches: local, aEnvoyer: local.filter((l) => !enFace.has(l.id) || l.modifieLe > enFace.get(l.id)!.modifieLe), change };
  }
  const fiches = [...ici.values()];
  return { fiches, aEnvoyer: fiches.filter((f) => !enFace.has(f.id) || f.modifieLe > enFace.get(f.id)!.modifieLe), change };
}

const estNote = (v: unknown) => v === null || (typeof v === "number" && v >= 0 && v <= 10);

/** Lit un document de `users/{uid}/perso` (ou d'une sauvegarde) ; `null` s'il n'a pas la forme attendue : il est alors ignoré. */
export function lireFichePerso(id: string, donnees: unknown): FichePerso | null {
  if (!estObjet(donnees) || donnees.id !== id || typeof donnees.modifieLe !== "string") return null;
  if (donnees.supprime !== undefined && donnees.supprime !== true) return null;
  const d = donnees;
  switch (d.genre) {
    case "appreciation": {
      const note = d.note;
      const valide = note === null || (typeof note === "number" && Number.isInteger(note) && note >= 1 && note <= 5);
      return typeof d.parfumId === "string" && valide ? (d as unknown as FichePerso) : null;
    }
    case "impression":
      return typeof d.parfumId === "string" && typeof d.noteeLe === "string" && typeof d.commentaire === "string" && estNote(d.tenue) && estNote(d.sillage) && estNote(d.projection)
        ? (d as unknown as FichePerso)
        : null;
    case "regle": {
      const r = d.regle;
      const valide = estObjet(r) && estObjet(r.si) && typeof r.raison === "string" && (r.effet === "ecarter" || (r.effet === "malus" && typeof r.points === "number") || (r.effet === "dosage" && typeof r.dosage === "string"));
      return typeof d.parfumId === "string" && typeof d.creeLe === "string" && valide ? (d as unknown as FichePerso) : null;
    }
    case "gouts": {
      if (!(d.grille === null || estObjet(d.grille)) || !Array.isArray(d.coupes) || !d.coupes.every((x) => typeof x === "string")) return null;
      // « Être senti » : absent sur les fiches d'avant la 1.3. Une valeur inconnue est ignorée, pas la fiche.
      const niveau = d.etreSenti;
      if (niveau === undefined || niveau === null || (NIVEAUX_ETRE_SENTI as readonly unknown[]).includes(niveau)) return d as unknown as FichePerso;
      const { etreSenti: _inconnu, ...reste } = d;
      return reste as unknown as FichePerso;
    }
    case "climat":
      return typeof d.villeId === "string" && typeof d.decalage === "number" && Number.isFinite(d.decalage) ? (d as unknown as FichePerso) : null;
    case "flacon":
      return typeof d.parfumId === "string" && (LIEUX_FLACON as readonly unknown[]).includes(d.lieu) ? (d as unknown as FichePerso) : null;
    case "endroit":
      return typeof d.villeId === "string" && (ENDROITS as readonly unknown[]).includes(d.endroit) ? (d as unknown as FichePerso) : null;
    default:
      return null;
  }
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

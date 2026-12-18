/**
 * Tenue, sillage et puissance d'un parfum : quelle valeur retenir, et d'où elle vient.
 *
 * Une seule règle de priorité, critère par critère, partout où une note s'affiche ou sert à un calcul :
 *   1. l'impression de Simon sur sa peau ;
 *   2. la note agrégée d'un site (avec son nombre de votes) ;
 *   3. la note globale (synthèse d'avis) ;
 *   4. rien.
 */
import type { ImpressionPeau, Parfum, Puissance } from "./schema";

/** Les notes que Simon donne sur sa peau, sur 10 par demi-point. Chacune peut rester vide. */
export interface NotesPeau {
  tenue: number | null;
  sillage: number | null;
  projection: number | null;
}

export type Critere = "tenue" | "sillage";
export type Origine = "peau" | "site" | "globale";

export interface NoteRetenue {
  valeur: number;
  origine: Origine;
  /** Pour une note de site. */
  votes?: number;
  source?: string;
}

/** Règle de `echelles.puissance.regle` : d'une note de sillage sur 10 à une puissance de 1 à 4. */
export function puissanceAttendue(noteSillage: number): Puissance {
  if (noteSillage <= 6.4) return 1;
  if (noteSillage <= 7.4) return 2;
  if (noteSillage <= 8.2) return 3;
  return 4;
}

export function notesDeLaBase(impression: ImpressionPeau | null): NotesPeau | null {
  if (!impression) return null;
  return { tenue: impression.tenue_sur_10, sillage: impression.sillage_sur_10, projection: impression.projection_sur_10 };
}

/** Les notes de Simon : celles saisies dans l'app passent devant celles de la base. */
export function notesPeauDe(p: Parfum, saisies: NotesPeau | null | undefined): NotesPeau | null {
  return saisies ?? notesDeLaBase(p.perso.impression_peau);
}

/** Ce que disent les avis : la note du site, sinon la note globale. */
export function noteDesAvis(p: Parfum, critere: Critere): NoteRetenue | null {
  const site = p.performance[critere];
  if (site) return { valeur: site.note_sur_10, origine: "site", votes: site.votes, source: site.source };
  const globale = p.performance.note_globale;
  if (globale) return { valeur: critere === "tenue" ? globale.tenue_sur_10 : globale.sillage_sur_10, origine: "globale" };
  return null;
}

/** La note retenue pour un critère : la peau de Simon d'abord, puis les avis. */
export function noteRetenue(p: Parfum, critere: Critere, peau: NotesPeau | null): NoteRetenue | null {
  const mienne = peau?.[critere];
  if (mienne !== null && mienne !== undefined) return { valeur: mienne, origine: "peau" };
  return noteDesAvis(p, critere);
}

/**
 * Puissance utilisée par le moteur : recalculée à partir de la moyenne du sillage et de la projection
 * de Simon (ou de celui qu'il a noté) ; sinon, la puissance de la fiche.
 */
export function puissanceUtilisee(p: Parfum, peau: NotesPeau | null): Puissance {
  const notes = [peau?.sillage, peau?.projection].filter((n): n is number => n !== null && n !== undefined);
  if (!notes.length) return p.performance.puissance;
  return puissanceAttendue(notes.reduce((a, b) => a + b, 0) / notes.length);
}

/**
 * La puissance utilisée, et d'où elle vient : `surMaPeau` quand Simon a noté son sillage ou sa projection.
 * Une seule fonction pour le moteur (« être senti ») et pour le vestiaire (la ligne Intensité).
 */
export function projectionUtilisee(p: Parfum, peau: NotesPeau | null): { puissance: Puissance; surMaPeau: boolean } {
  return { puissance: puissanceUtilisee(p, peau), surMaPeau: peau?.sillage != null || peau?.projection != null };
}

/** Écart entre la note de Simon et celle des avis ; `null` sous 2 points, ou s'il manque l'une des deux. */
export function ecartAvecLesAvis(p: Parfum, critere: Critere, peau: NotesPeau | null): number | null {
  const mienne = peau?.[critere];
  const avis = noteDesAvis(p, critere);
  if (mienne === null || mienne === undefined || !avis) return null;
  const ecart = mienne - avis.valeur;
  return Math.abs(ecart) >= 2 ? ecart : null;
}

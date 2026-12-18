/**
 * Les filtres du vestiaire (mise à jour 1.5) : trois lignes, Style, Saison, Intensité.
 * Portage de la référence de `docs/maj-1.5.md` (§4), qui doit donner les mêmes résultats au parfum près.
 *
 *  - Entre les lignes : « et ». Un parfum s'affiche s'il passe chaque ligne où un choix est fait.
 *  - Dans une même ligne : « ou ». Une ligne sans choix ne filtre rien.
 *  - Coup de cœur (mon appréciation vaut 5) s'ajoute aux familles en « et ».
 *  - L'intensité est la puissance utilisée par le moteur : la même fonction, pas une copie.
 *
 * Partout, ce que Simon a saisi dans l'app (appréciation, impression sur sa peau) passe devant la base.
 * Sans interface ni réseau.
 */
import { GROUPES, GROUPE_PAR_PARFUM, type GroupeId } from "./familles";
import { SAISONS } from "./listes";
import { notesPeauDe, projectionUtilisee, type NotesPeau } from "./notes";
import type { Appreciation, Parfum, Puissance, Saison } from "./schema";

/** Les quatre cases de la ligne Intensité, de « Léger » à « Très fort ». */
export const INTENSITES: readonly Puissance[] = [1, 2, 3, 4];
const STYLES: readonly GroupeId[] = GROUPES.map((g) => g.id);

export interface FiltresVestiaire {
  /** Ligne Style : mes coups de cœur seulement. */
  coupDeCoeur: boolean;
  /** Ligne Style : les grandes familles choisies. */
  styles: GroupeId[];
  /** Ligne Saison. */
  saisons: Saison[];
  /** Ligne Intensité : les puissances utilisées retenues. */
  intensites: Puissance[];
}

export const SANS_FILTRE: FiltresVestiaire = { coupDeCoeur: false, styles: [], saisons: [], intensites: [] };

export type LigneDeFiltres = "style" | "saison" | "intensite";

/** Une puce d'une ligne. « Tous » et « Toutes » n'en sont pas : elles vident leur ligne. */
export type PuceFiltre =
  | { ligne: "coupDeCoeur" }
  | { ligne: "styles"; valeur: GroupeId }
  | { ligne: "saisons"; valeur: Saison }
  | { ligne: "intensites"; valeur: Puissance };

/** Ce que Simon a saisi dans l'app, parfum par parfum. `VuePerso` en a la forme. */
export interface MesSaisies {
  appreciation: Readonly<Record<string, Appreciation>>;
  /** Les notes de sa dernière impression sur sa peau. */
  notes: Readonly<Record<string, NotesPeau>>;
}

export const AUCUNE_SAISIE: MesSaisies = { appreciation: {}, notes: {} };

export function appreciationDe(p: Parfum, saisies: MesSaisies = AUCUNE_SAISIE): Appreciation | null {
  return saisies.appreciation[p.id] ?? p.perso.appreciation;
}

/** L'intensité d'un parfum : la puissance utilisée par le moteur, et si elle vient de ma peau. */
export function intensiteDe(p: Parfum, saisies: MesSaisies = AUCUNE_SAISIE): { puissance: Puissance; surMaPeau: boolean } {
  return projectionUtilisee(p, notesPeauDe(p, saisies.notes[p.id]));
}

/**
 * La règle des familles de la ligne Style, celle d'avant la 1.5 : chaque parfum est rangé dans une seule
 * grande famille (`familles.ts`), et il passe si c'est l'une de celles choisies.
 */
export function styleOk(p: Parfum, styles: readonly GroupeId[]): boolean {
  const famille = GROUPE_PAR_PARFUM[p.id];
  return famille !== undefined && styles.includes(famille);
}

export function passe(p: Parfum, filtres: FiltresVestiaire, saisies: MesSaisies = AUCUNE_SAISIE): boolean {
  if (filtres.coupDeCoeur && appreciationDe(p, saisies) !== 5) return false;
  if (filtres.styles.length > 0 && !styleOk(p, filtres.styles)) return false;
  if (filtres.saisons.length > 0 && !filtres.saisons.some((s) => p.usage.saisons.includes(s))) return false;
  if (filtres.intensites.length > 0 && !filtres.intensites.includes(intensiteDe(p, saisies).puissance)) return false;
  return true;
}

/** Les parfums qui passent, dans l'ordre où ils sont donnés. */
export function filtrer(parfums: readonly Parfum[], filtres: FiltresVestiaire, saisies: MesSaisies = AUCUNE_SAISIE): Parfum[] {
  return parfums.filter((p) => passe(p, filtres, saisies));
}

export function estActive(filtres: FiltresVestiaire, puce: PuceFiltre): boolean {
  if (puce.ligne === "coupDeCoeur") return filtres.coupDeCoeur;
  if (puce.ligne === "styles") return filtres.styles.includes(puce.valeur);
  if (puce.ligne === "saisons") return filtres.saisons.includes(puce.valeur);
  return filtres.intensites.includes(puce.valeur);
}

/** Garde l'ordre des puces à l'écran, sans doublon : deux mêmes choix s'écrivent toujours pareil. */
function dansLOrdre<T>(connues: readonly T[], choisies: readonly T[]): T[] {
  return connues.filter((c) => choisies.includes(c));
}

/** Les filtres si je touchais cette puce alors qu'elle est éteinte. */
export function avecPuce(filtres: FiltresVestiaire, puce: PuceFiltre): FiltresVestiaire {
  if (puce.ligne === "coupDeCoeur") return { ...filtres, coupDeCoeur: true };
  if (puce.ligne === "styles") return { ...filtres, styles: dansLOrdre(STYLES, [...filtres.styles, puce.valeur]) };
  if (puce.ligne === "saisons") return { ...filtres, saisons: dansLOrdre(SAISONS, [...filtres.saisons, puce.valeur]) };
  return { ...filtres, intensites: dansLOrdre(INTENSITES, [...filtres.intensites, puce.valeur]) };
}

export function sansPuce(filtres: FiltresVestiaire, puce: PuceFiltre): FiltresVestiaire {
  if (puce.ligne === "coupDeCoeur") return { ...filtres, coupDeCoeur: false };
  if (puce.ligne === "styles") return { ...filtres, styles: filtres.styles.filter((v) => v !== puce.valeur) };
  if (puce.ligne === "saisons") return { ...filtres, saisons: filtres.saisons.filter((v) => v !== puce.valeur) };
  return { ...filtres, intensites: filtres.intensites.filter((v) => v !== puce.valeur) };
}

/** Toucher une puce : l'allume, ou l'éteint si elle l'était. */
export function basculer(filtres: FiltresVestiaire, puce: PuceFiltre): FiltresVestiaire {
  return estActive(filtres, puce) ? sansPuce(filtres, puce) : avecPuce(filtres, puce);
}

/** Le nombre affiché sur une puce éteinte : combien de parfums si je la touchais. */
export function compteur(parfums: readonly Parfum[], filtres: FiltresVestiaire, puce: PuceFiltre, saisies: MesSaisies = AUCUNE_SAISIE): number {
  return filtrer(parfums, avecPuce(filtres, puce), saisies).length;
}

/** Vrai si rien n'est choisi dans cette ligne : « Tous » ou « Toutes » est alors allumé. */
export function ligneVide(filtres: FiltresVestiaire, ligne: LigneDeFiltres): boolean {
  if (ligne === "style") return !filtres.coupDeCoeur && filtres.styles.length === 0;
  if (ligne === "saison") return filtres.saisons.length === 0;
  return filtres.intensites.length === 0;
}

/** Toucher « Tous » ou « Toutes » : vide cette ligne, et elle seulement. */
export function viderLigne(filtres: FiltresVestiaire, ligne: LigneDeFiltres): FiltresVestiaire {
  if (ligne === "style") return { ...filtres, coupDeCoeur: false, styles: [] };
  if (ligne === "saison") return { ...filtres, saisons: [] };
  return { ...filtres, intensites: [] };
}

export function filtreActif(filtres: FiltresVestiaire): boolean {
  return !ligneVide(filtres, "style") || !ligneVide(filtres, "saison") || !ligneVide(filtres, "intensite");
}

/**
 * Relit des filtres gardés sur le téléphone. Une valeur qui n'existe plus (une famille, une saison ou une
 * intensité inconnue) est ignorée ; un contenu illisible redonne « aucun filtre ».
 */
export function lireFiltres(brut: unknown): FiltresVestiaire {
  const lu: Record<string, unknown> = typeof brut === "object" && brut !== null ? (brut as Record<string, unknown>) : {};
  const liste = <T>(valeur: unknown, connues: readonly T[]): T[] => (Array.isArray(valeur) ? dansLOrdre(connues, valeur as T[]) : []);
  return {
    coupDeCoeur: lu.coupDeCoeur === true,
    styles: liste(lu.styles, STYLES),
    saisons: liste(lu.saisons, SAISONS),
    intensites: liste(lu.intensites, INTENSITES),
  };
}

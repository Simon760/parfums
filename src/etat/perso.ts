/**
 * Mes données personnelles sur les parfums : appréciations, impressions sur ma peau, règles peau, goûts,
 * et mon ressenti du climat de chaque ville.
 *
 * Elles sont rangées sur l'appareil, à part de la base (qui n'est jamais modifiée par l'app), sous la forme
 * d'une seule liste de « fiches ». Chaque fiche porte un identifiant et la date de sa dernière modification :
 * entre deux appareils, ou à l'import d'une sauvegarde, la version la plus récente d'une fiche l'emporte.
 * Une fiche retirée reste dans la liste, marquée `supprime` : c'est cette trace qui la retire aussi ailleurs.
 *
 * Une fois connecté, `src/nuage` recopie ces fiches sous `users/{uid}/perso` dans la base en ligne.
 */
import { useMemo } from "react";
import { catalogue } from "../domaine/catalogue";
import type { NotesPeau } from "../domaine/notes";
import { donneesPersoVides, type DonneesPerso, type Grille } from "../domaine/reco";
import type { Appreciation, NiveauEtreSenti, ReglePeau } from "../domaine/schema";
import { derniersPorts, type EntreeJournal } from "./journal";
import { dateLocale } from "./reglages";
import { creerStock, useStock } from "./stock";

interface Commun {
  id: string;
  /** Date et heure ISO de la dernière modification. */
  modifieLe: string;
  supprime?: true;
}

/** Mon appréciation d'un parfum, de 1 à 5. `null` : je l'ai retirée, celle de la base revient. */
export interface FicheAppreciation extends Commun {
  genre: "appreciation";
  parfumId: string;
  note: Appreciation | null;
}

/** Ce qu'un parfum donne sur ma peau, un jour donné. Chaque note peut rester vide. */
export interface FicheImpression extends Commun {
  genre: "impression";
  parfumId: string;
  tenue: number | null;
  sillage: number | null;
  projection: number | null;
  commentaire: string;
  /** AAAA-MM-JJ, date locale. */
  noteeLe: string;
  ville: string | null;
  temperature: number | null;
}

/** Une règle peau que j'ai acceptée dans l'app. Même format que `perso.regles_peau` dans la base. */
export interface FicheRegle extends Commun {
  genre: "regle";
  parfumId: string;
  regle: ReglePeau;
  creeLe: string;
}

/** Mes goûts : la grille modifiée (null = celle de la base), les ajustements coupés, « être senti », la validation. */
export interface FicheGouts extends Commun {
  genre: "gouts";
  grille: Grille | null;
  /** Identifiants des ajustements de contexte que j'ai coupés. */
  coupes: string[];
  /** Date à laquelle j'ai validé ma grille ; null tant que ce n'est pas fait. */
  valideLe: string | null;
  /** Date à laquelle j'ai fini (ou passé) le parcours de premier lancement. */
  parcoursLe: string | null;
  /**
   * Ma priorité « être senti », réglée dans l'app. `null` ou absent (fiches d'avant la 1.3) : celle de la base.
   */
  etreSenti?: NiveauEtreSenti | null;
}

/**
 * Mon ressenti du climat d'une ville : 25 °C à Dubaï ne se vivent pas comme 25 °C en France.
 * `decalage` est ce qu'on retire au thermomètre du lieu pour retrouver l'échelle des fiches
 * (habitué à la chaleur de Dubaï : 8, et 25 °C y comptent pour 17).
 */
export interface FicheClimat extends Commun {
  genre: "climat";
  villeId: string;
  decalage: number;
}

export type FichePerso = FicheAppreciation | FicheImpression | FicheRegle | FicheGouts | FicheClimat;

export const fichesPerso = creerStock<FichePerso[]>([], "olfacto.perso");

const ID_GOUTS = "gouts";
const maintenant = () => new Date().toISOString();
const nouvelId = (prefixe: string) => `${prefixe}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Remplace la fiche de même identifiant, ou l'ajoute. */
function poser(fiche: FichePerso): void {
  fichesPerso.ecrire((avant) => (avant.some((f) => f.id === fiche.id) ? avant.map((f) => (f.id === fiche.id ? fiche : f)) : [...avant, fiche]));
}

function retirer(id: string): void {
  fichesPerso.ecrire((avant) => avant.map((f) => (f.id === id ? { ...f, supprime: true as const, modifieLe: maintenant() } : f)));
}

// ——— Appréciation ———

export function noterAppreciation(parfumId: string, note: Appreciation | null): void {
  poser({ id: `app-${parfumId}`, genre: "appreciation", parfumId, note, modifieLe: maintenant() });
}

// ——— Impression sur ma peau ———

export interface SaisieImpression extends NotesPeau {
  commentaire: string;
}

/**
 * Enregistre mon impression du jour. Une seule fiche par parfum et par jour : corriger dans la journée
 * modifie la fiche du jour ; un autre jour, une nouvelle fiche s'ajoute et la précédente reste consultable.
 */
export function enregistrerImpression(
  parfumId: string,
  saisie: SaisieImpression,
  contexte: { date?: string; ville: string | null; temperature: number | null },
): FicheImpression | null {
  const commentaire = saisie.commentaire.trim();
  if (saisie.tenue === null && saisie.sillage === null && saisie.projection === null && !commentaire) return null;
  const noteeLe = contexte.date ?? dateLocale();
  const duJour = fichesPerso.lire().find((f) => f.genre === "impression" && !f.supprime && f.parfumId === parfumId && f.noteeLe === noteeLe);
  const fiche: FicheImpression = {
    id: duJour?.id ?? nouvelId("imp"),
    genre: "impression",
    parfumId,
    tenue: saisie.tenue,
    sillage: saisie.sillage,
    projection: saisie.projection,
    commentaire,
    noteeLe,
    ville: contexte.ville,
    temperature: contexte.temperature,
    modifieLe: maintenant(),
  };
  poser(fiche);
  return fiche;
}

export function retirerImpression(id: string): void {
  retirer(id);
}

// ——— Règles peau ———

export function ajouterRegle(parfumId: string, regle: ReglePeau): FicheRegle {
  const le = maintenant();
  const fiche: FicheRegle = { id: nouvelId("reg"), genre: "regle", parfumId, regle, creeLe: le, modifieLe: le };
  poser(fiche);
  return fiche;
}

export function modifierRegle(id: string, regle: ReglePeau): void {
  const fiche = fichesPerso.lire().find((f) => f.id === id);
  if (fiche?.genre === "regle") poser({ ...fiche, regle, modifieLe: maintenant() });
}

export function retirerRegle(id: string): void {
  retirer(id);
}

// ——— Goûts ———

function goutsCourants(): FicheGouts {
  const fiche = fichesPerso.lire().find((f) => f.id === ID_GOUTS);
  return fiche?.genre === "gouts" ? fiche : { id: ID_GOUTS, genre: "gouts", grille: null, coupes: [], valideLe: null, parcoursLe: null, modifieLe: "" };
}

function modifierGouts(changement: Partial<Pick<FicheGouts, "grille" | "coupes" | "valideLe" | "parcoursLe" | "etreSenti">>): void {
  poser({ ...goutsCourants(), ...changement, modifieLe: maintenant() });
}

/** Change une case de ma grille : -2 (« je n'en veux pas ») à +2 (« j'adore »). */
export function changerGout(famille: string, bande: string, valeur: number): void {
  const grille = structuredClone(goutsCourants().grille ?? catalogue.preferences.grille);
  grille[famille] = { ...grille[famille], [bande]: Math.max(-2, Math.min(2, Math.round(valeur))) };
  modifierGouts({ grille });
}

/** Coupe ou rétablit un ajustement de contexte (le soir, le vent, la chaleur humide). */
export function basculerAjustement(id: string): void {
  const { coupes } = goutsCourants();
  modifierGouts({ coupes: coupes.includes(id) ? coupes.filter((x) => x !== id) : [...coupes, id] });
}

/** Règle ma priorité « être senti » : le classement change aussitôt. */
export function reglerEtreSenti(niveau: NiveauEtreSenti): void {
  modifierGouts({ etreSenti: niveau });
}

/** Revient aux valeurs de départ de la base : grille, ajustements et priorité « être senti ». */
export function reinitialiserGouts(): void {
  modifierGouts({ grille: null, coupes: [], etreSenti: null });
}

export function validerGouts(): void {
  modifierGouts({ valideLe: maintenant() });
}

export function terminerParcours(): void {
  modifierGouts({ parcoursLe: maintenant() });
}

// ——— Mon ressenti du climat, ville par ville ———

/**
 * Réglages de départ, tirés de ce que Simon a dit : à Dubaï, « il fait frais avec 25 degrés » et il ne porte
 * Afternoon Swim « que quand il fait plus de 32 » (sa plage commence à 24 °C dans la base). Les deux donnent 8.
 * Toute autre ville part de 0, et chaque valeur se règle dans l'app.
 */
export const DECALAGES_DE_DEPART: Record<string, number> = { dubai: 8 };
export const DECALAGE_MIN = -8;
export const DECALAGE_MAX = 15;

export function decalageDeDepart(villeId: string): number {
  return DECALAGES_DE_DEPART[villeId] ?? 0;
}

export function reglerClimat(villeId: string, decalage: number): void {
  const borne = Math.max(DECALAGE_MIN, Math.min(DECALAGE_MAX, Math.round(decalage)));
  poser({ id: `climat-${villeId}`, genre: "climat", villeId, decalage: borne, modifieLe: maintenant() });
}

/** Oublie mon réglage : la ville retrouve sa valeur de départ. */
export function oublierClimat(villeId: string): void {
  retirer(`climat-${villeId}`);
}

// ——— Lecture ———

export interface VuePerso {
  /** id du parfum → mon appréciation saisie dans l'app. */
  appreciation: Record<string, Appreciation>;
  /** id du parfum → mes impressions, la plus récente d'abord. */
  impressions: Record<string, FicheImpression[]>;
  /** id du parfum → les notes de mon impression la plus récente. */
  notes: Record<string, NotesPeau>;
  /** id du parfum → mes règles, la plus ancienne d'abord. */
  regles: Record<string, FicheRegle[]>;
  gouts: FicheGouts | null;
  /** id de la ville → le décalage que j'ai réglé moi-même. */
  climat: Record<string, number>;
}

export function vueDe(fiches: FichePerso[]): VuePerso {
  const vue: VuePerso = { appreciation: {}, impressions: {}, notes: {}, regles: {}, gouts: null, climat: {} };
  for (const f of fiches) {
    if (f.supprime) continue;
    if (f.genre === "appreciation") {
      if (f.note !== null) vue.appreciation[f.parfumId] = f.note;
    } else if (f.genre === "impression") {
      (vue.impressions[f.parfumId] ??= []).push(f);
    } else if (f.genre === "regle") {
      (vue.regles[f.parfumId] ??= []).push(f);
    } else if (f.genre === "gouts") {
      vue.gouts = f;
    } else if (f.genre === "climat") {
      vue.climat[f.villeId] = f.decalage;
    }
  }
  for (const [id, liste] of Object.entries(vue.impressions)) {
    liste.sort((a, b) => (a.noteeLe !== b.noteeLe ? (a.noteeLe < b.noteeLe ? 1 : -1) : a.modifieLe < b.modifieLe ? 1 : -1));
    const { tenue, sillage, projection } = liste[0]!;
    vue.notes[id] = { tenue, sillage, projection };
  }
  for (const liste of Object.values(vue.regles)) liste.sort((a, b) => (a.creeLe < b.creeLe ? -1 : 1));
  return vue;
}

export function usePerso(): VuePerso {
  const fiches = useStock(fichesPerso);
  return useMemo(() => vueDe(fiches), [fiches]);
}

/** Le décalage de climat d'une ville : mon réglage, sinon la valeur de départ. */
export function decalageDe(vue: VuePerso, villeId: string): number {
  return vue.climat[villeId] ?? decalageDeDepart(villeId);
}

/** Vrai si j'ai donné au moins une note (tenue, sillage ou projection) sur ce parfum. */
export function estNote(vue: VuePerso, parfumId: string): boolean {
  const n = vue.notes[parfumId];
  return !!n && (n.tenue !== null || n.sillage !== null || n.projection !== null);
}

/** Ce que le moteur « Que porter ? » reçoit de mes données personnelles. */
export function donneesPourMoteur(vue: VuePerso, entrees: EntreeJournal[], aujourdHui = dateLocale()): DonneesPerso {
  const regles: DonneesPerso["regles"] = {};
  for (const [id, liste] of Object.entries(vue.regles)) regles[id] = liste.map((f) => f.regle);
  return {
    ...donneesPersoVides(aujourdHui),
    dernierPort: derniersPorts(entrees),
    appreciation: vue.appreciation,
    impression: vue.notes,
    regles,
    grille: vue.gouts?.grille ?? null,
    modificateursCoupes: vue.gouts?.coupes ?? [],
    etreSenti: vue.gouts?.etreSenti ?? null,
  };
}

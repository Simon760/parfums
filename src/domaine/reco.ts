/**
 * Moteur « Que porter ? », version 3 : déterministe, explicable, sans réseau ni stockage.
 *
 * C'est le portage, à l'identique, de l'implémentation de référence livrée avec la mise à jour 1.2
 * (`docs/maj-1.2.md`, section 5), où la mise à jour 1.3 (`docs/maj-1.3.md`, section 3) remplace le terme
 * « puissance » par « être senti ». Trois principes, dans cet ordre :
 *   1. les règles peau de Simon passent avant tout (une règle « écarter » sort le parfum des propositions) ;
 *   2. viennent son appréciation, ses goûts et sa priorité « être senti » ;
 *   3. le profil technique du parfum (plage de température, climat, occasion, moment) fait le reste.
 *
 * Le barème chiffré est lu dans `regles_reco.score`, les goûts dans `preferences`. Chaque terme du score
 * est un entier et laisse une trace (`Facteur`) qui sert à l'expliquer derrière « Pourquoi ? ».
 */
import { MOMENTS } from "./listes";
import { noteRetenue, notesPeauDe, puissanceUtilisee, type NotesPeau } from "./notes";
import type {
  Appreciation,
  Catalogue,
  Combo,
  Conditions,
  ContexteDosage,
  FacteurClimat,
  Moment,
  NiveauEtreSenti,
  NiveauVent,
  Occasion,
  Parfum,
  Puissance,
  ReglePeau,
} from "./schema";
import { LIBELLE_OCCASION, nombre, plage } from "./texte";

const DE_MOMENT: Record<Moment, string> = { jour: "de jour", soir: "du soir", nuit: "de nuit" };
const LE_MOMENT: Record<Moment, string> = { jour: "le jour", soir: "le soir", nuit: "la nuit" };
const RANG_VENT: Record<NiveauVent, number> = { calme: 0, sensible: 1, fort: 2 };

export interface Contexte {
  /** Température extérieure, en °C. */
  temperature: number;
  /** Humidité relative en %, ou null si inconnue. */
  humidite: number | null;
  /** Niveau de vent : celui de la météo, ou celui que Simon a choisi. */
  vent: NiveauVent;
  moment: Moment;
  occasion: Occasion | null;
  /** true = « surtout dedans » (intérieur climatisé ou chauffé). */
  dedans: boolean;
  /**
   * Mon ressenti du climat du lieu, en °C : ce qu'on retire à la température du dehors avant de la comparer
   * aux plages idéales et aux bandes de goûts. Habitué à la chaleur de Dubaï : 8, et 25 °C y comptent pour 17.
   * Absent ou 0 : aucune correction (c'est l'hypothèse des scénarios de référence).
   * Ce qui tient au parfum lui-même lit toujours le vrai thermomètre : l'effet de la forte chaleur et du froid,
   * le dosage, et les conditions des règles peau.
   */
  decalage?: number;
}

/** Grille de goûts : famille de goût → bande de température → valeur de -2 à +2. */
export type Grille = Record<string, Record<string, number>>;

/** Ce que les données personnelles de l'app apportent au moteur. Elles passent devant celles de la base. */
export interface DonneesPerso {
  /** Date du jour (AAAA-MM-JJ), injectée pour que le moteur reste testable. */
  aujourdHui: string;
  /** id du parfum → date (AAAA-MM-JJ) de son dernier port. */
  dernierPort: Record<string, string>;
  /** id du parfum → appréciation saisie dans l'app. */
  appreciation: Record<string, Appreciation>;
  /** id du parfum → impression sur la peau saisie dans l'app. */
  impression: Record<string, NotesPeau>;
  /** id du parfum → règles peau créées dans l'app ; elles s'ajoutent à celles de la base. */
  regles: Record<string, ReglePeau[]>;
  /** La grille de goûts modifiée dans l'app, ou null pour celle de la base. */
  grille: Grille | null;
  /** Identifiants des ajustements de goûts que Simon a coupés. */
  modificateursCoupes: string[];
  /** Paires validées dans l'app, sous la forme « idA + idB » triée. */
  combosValides: string[];
  /** Ma priorité « être senti » réglée dans l'app, ou null pour celle de la base. */
  etreSenti: NiveauEtreSenti | null;
}

export function donneesPersoVides(aujourdHui = "1970-01-01"): DonneesPerso {
  return {
    aujourdHui,
    dernierPort: {},
    appreciation: {},
    impression: {},
    regles: {},
    grille: null,
    modificateursCoupes: [],
    combosValides: [],
    etreSenti: null,
  };
}

/** Les termes du score, comme dans la référence. Leur somme, base comprise, donne le score. */
export interface DetailPoints {
  base: number;
  regle_peau?: number;
  temperature: number;
  climat: number;
  occasion?: number;
  moment: number;
  etre_senti: number;
  gouts: number;
  appreciation: number;
  layering: number;
  journal: number;
}

export type CleFacteur = "regle_peau" | "temperature" | FacteurClimat | "occasion" | "moment" | "etre_senti" | "gouts" | "appreciation" | "layering" | "journal";

export interface Facteur {
  cle: CleFacteur;
  points: number;
  texte: string;
  /** true quand le facteur vient d'un retour peau : il s'affiche toujours. */
  perso?: boolean;
}

export interface OptionLayering {
  combo: Combo;
  partenaire: Parfum;
}

export interface Proposition {
  parfum: Parfum;
  score: number;
  /** Score ramené à un pourcentage du maximum atteignable dans ce contexte. */
  adequation: number;
  detail: DetailPoints;
  /** Tous les termes du score, en clair, dans l'ordre du calcul. */
  facteurs: Facteur[];
  /**
   * Sa fiche coche tout ce que je demande : le moment, sa plage de température et, si j'en ai choisi une,
   * l'occasion. C'est un oui ou un non lu sur la fiche, pas un seuil de points.
   */
  compatible: boolean;
  /** Deux ou trois raisons en clair, les plus importantes d'abord. */
  raisons: Facteur[];
  /** La puissance utilisée pour « être senti », et si elle vient de mon impression sur ma peau. */
  projection: { puissance: Puissance; surMaPeau: boolean };
  /**
   * `regle` : la règle peau qui a remplacé le dosage de la fiche, s'il y en a une.
   * `reduitAuBureau` : au bureau, un parfum qui projette très fort se dose à 1 ou 2 sprays.
   */
  dosage: { contexte: ContexteDosage; sprays: string; regle: ReglePeau | null; reduitAuBureau: boolean };
  /** Les retours peau de la fiche : affichés sur chaque proposition, pour que toute contradiction se voie. */
  retoursPeau: string[];
  layering: OptionLayering | null;
}

/** Un parfum sorti des propositions par une règle peau. */
export interface Ecarte {
  parfum: Parfum;
  regle: ReglePeau;
  raison: string;
}

export interface Resultat {
  temperatureRessentie: number;
  /** La ressentie, corrigée de mon habitude du climat du lieu : c'est elle qui donne la bande. */
  temperatureDeReference: number;
  /** Identifiant de la bande de température (froid, frais, doux, chaud, canicule). */
  bande: string;
  /** Tous les parfums proposables, du meilleur au moins bon. Les écartés n'y figurent pas. */
  classement: Proposition[];
  /** Les trois propositions, couvrant au moins deux familles. */
  propositions: Proposition[];
  /** Tous les autres parfums compatibles (voir `Proposition.compatible`), dans l'ordre du classement. */
  compatibles: Proposition[];
  /** Le reste du classement : ceux à qui il manque le moment, la température ou l'occasion. */
  moinsAdaptes: Proposition[];
  /** Écartés par une règle peau : à afficher en tête de « À éviter aujourd'hui », avec leur raison. */
  ecartes: Ecarte[];
  /** Les deux plus mal classés de `moinsAdaptes`, avec ce qui joue contre eux. */
  aEviter: Proposition[];
}

/** Part de la température intérieure dans le ressenti « surtout dedans » (texte du barème). */
const POIDS_INTERIEUR = 0.85;

export function cleDePaire(a: string, b: string): string {
  return [a, b].sort().join(" + ");
}

/** Niveau de vent à partir du vent moyen et des rafales ; `null` si la météo ne donne ni l'un ni l'autre. */
export function niveauDeVent(db: Catalogue, ventMoyen: number | null, rafales: number | null): NiveauVent | null {
  if (ventMoyen === null && rafales === null) return null;
  const v = db.regles_reco.seuils.vent;
  const moyen = ventMoyen ?? 0;
  const pointe = rafales ?? 0;
  if (moyen >= v.fort.vent_moyen_kmh || pointe >= v.fort.rafales_kmh) return "fort";
  if (moyen >= v.sensible.vent_moyen_kmh || pointe >= v.sensible.rafales_kmh) return "sensible";
  return "calme";
}

export function temperatureRessentie(db: Catalogue, ctx: Contexte): number {
  if (!ctx.dedans) return ctx.temperature;
  const interieur = db.regles_reco.seuils.temperature_interieur_c;
  return POIDS_INTERIEUR * interieur + 0.15 * ctx.temperature;
}

/**
 * La température comparée aux plages idéales et aux bandes de goûts : la ressentie, corrigée de mon habitude
 * du climat du lieu. La correction porte sur la température du dehors ; dedans, c'est surtout celle de la pièce
 * qui compte, et elle ne bouge presque pas.
 */
export function temperatureDeReference(db: Catalogue, ctx: Contexte): number {
  const d = ctx.decalage ?? 0;
  return d === 0 ? temperatureRessentie(db, ctx) : temperatureRessentie(db, { ...ctx, temperature: ctx.temperature - d });
}

/** La plage idéale d'un parfum, dite en degrés du lieu : « 11 à 36 °C », « 32 °C et plus ». */
export function plageDuLieu(min: number, max: number, decalage: number): string {
  // Au-delà de 50 °C, la borne haute ne dit plus rien.
  return max + decalage > 50 ? `${nombre(min + decalage)} °C et plus` : plage(min + decalage, max + decalage);
}

/** Bande de température d'une température de référence. */
export function bandeDe(db: Catalogue, te: number): string {
  const bandes = db.regles_reco.bandes_temperature_c;
  const b = bandes.find((x) => (x.min ?? -999) <= te && te < (x.max ?? 999));
  return (b ?? bandes[bandes.length - 1]!).id;
}

export function contexteDosage(db: Catalogue, ctx: Contexte): ContexteDosage {
  const s = db.regles_reco.seuils;
  if (ctx.dedans) return "doux_ou_climatise";
  if (ctx.temperature >= s.chaleur_c) return "exterieur_chaud";
  if (ctx.temperature < s.froid_c) return "froid";
  return "doux_ou_climatise";
}

/** Les conditions « si » d'une règle peau ou d'un ajustement de goûts : toutes facultatives, et cumulées. */
export function conditionsReunies(si: Conditions, ctx: Contexte): boolean {
  if (si.dehors !== undefined && si.dehors !== !ctx.dedans) return false;
  if (si.vent_min !== undefined && RANG_VENT[ctx.vent] < RANG_VENT[si.vent_min]) return false;
  if (si.temperature_max_c !== undefined && ctx.temperature > si.temperature_max_c) return false;
  if (si.temperature_min_c !== undefined && ctx.temperature < si.temperature_min_c) return false;
  if (si.humidite_min_pct !== undefined && !(ctx.humidite !== null && ctx.humidite >= si.humidite_min_pct)) return false;
  if (si.moment !== undefined && !si.moment.includes(ctx.moment)) return false;
  if (si.occasion !== undefined && !(ctx.occasion !== null && si.occasion.includes(ctx.occasion))) return false;
  return true;
}

function joursEntre(avant: string, apres: string): number {
  return Math.round((Date.parse(apres) - Date.parse(avant)) / 86_400_000);
}

/** Porté hier ou avant-hier. Le port du jour ne compte pas : choisir un parfum le matin ne doit pas le faire reculer. */
function porteRecemment(perso: DonneesPerso, id: string): number | null {
  const dernier = perso.dernierPort[id];
  if (!dernier) return null;
  const jours = joursEntre(dernier, perso.aujourdHui);
  return jours === 1 || jours === 2 ? jours : null;
}

export function appreciationDe(p: Parfum, perso: DonneesPerso): Appreciation | null {
  return perso.appreciation[p.id] ?? p.perso.appreciation;
}

/** Les règles peau d'un parfum : celles de la base, puis celles créées dans l'app. */
export function reglesDe(p: Parfum, perso: DonneesPerso): ReglePeau[] {
  return [...p.perso.regles_peau, ...(perso.regles[p.id] ?? [])];
}

export interface PartGout {
  accord: string;
  famille: string;
  poids: number;
  valeur: number;
}

/** Valeur de chaque famille de goût dans ce contexte : la grille, plus les ajustements actifs, bornée à ±2. */
export function valeursDesFamilles(db: Catalogue, ctx: Contexte, te: number, perso: DonneesPerso): Record<string, number> {
  const pr = db.preferences;
  const grille = perso.grille ?? pr.grille;
  const b = bandeDe(db, te);
  const valeur: Record<string, number> = {};
  for (const famille of Object.keys(pr.familles_de_gout)) valeur[famille] = grille[famille]?.[b] ?? pr.grille[famille]?.[b] ?? 0;
  for (const m of pr.modificateurs) {
    const actif = (m.actif ?? true) && !perso.modificateursCoupes.includes(m.id);
    if (!actif || !conditionsReunies(m.si, ctx)) continue;
    for (const [famille, delta] of Object.entries(m.deltas)) valeur[famille] = (valeur[famille] ?? 0) + delta;
  }
  for (const famille of Object.keys(valeur)) valeur[famille] = Math.max(-2, Math.min(2, valeur[famille]!));
  return valeur;
}

/** Points de goûts : 7,5 × la moyenne pondérée des cinq premiers accords classés, de -15 à +15. */
export function pointsGouts(db: Catalogue, p: Parfum, ctx: Contexte, te: number, perso: DonneesPerso): { points: number; parts: PartGout[] } {
  const pr = db.preferences;
  const familleDe = new Map<string, string>();
  for (const [famille, f] of Object.entries(pr.familles_de_gout)) for (const a of f.accords) familleDe.set(a, famille);
  const valeur = valeursDesFamilles(db, ctx, te, perso);
  const accords = p.accords.filter((a) => !pr.accords_ignores.includes(a) && familleDe.has(a)).slice(0, 5);
  if (!accords.length) return { points: 0, parts: [] };
  // Poids entiers : le calcul reste exact d'un langage à l'autre.
  const poids = [5, 4, 3, 2, 1].slice(0, accords.length);
  const parts = accords.map((accord, i) => {
    const famille = familleDe.get(accord)!;
    return { accord, famille, poids: poids[i]!, valeur: valeur[famille] ?? 0 };
  });
  const somme = parts.reduce((s, x) => s + x.poids * x.valeur, 0);
  const total = poids.reduce((a, b) => a + b, 0);
  return { points: Math.round((pr.calcul.points_max * somme) / (2 * total)), parts };
}

const TEXTE_CLIMAT: Record<Exclude<FacteurClimat, "vent">, { favorable: string; defavorable: string }> = {
  chaleur: { favorable: "Forte chaleur : il y rayonne", defavorable: "Forte chaleur : elle l'alourdit" },
  humidite: { favorable: "Humidité élevée : il reste net", defavorable: "Humidité élevée : son sucre risque de monter" },
  froid: { favorable: "Froid : il s'y déploie", defavorable: "Froid : il s'y éteint" },
};
const TEXTE_VENT: Record<Exclude<NiveauVent, "calme">, { favorable: string; defavorable: string }> = {
  sensible: { favorable: "Un peu de vent : il y résiste", defavorable: "Un peu de vent : il s'y disperse" },
  fort: { favorable: "Vent fort : il y résiste", defavorable: "Vent fort : il s'y disperse" },
};

/** Ma priorité « être senti » : celle réglée dans l'app, sinon celle de la base. */
export function niveauEtreSenti(db: Catalogue, perso: DonneesPerso): NiveauEtreSenti {
  return perso.etreSenti ?? db.preferences.etre_senti.niveau;
}

/** Ce qui module « être senti » dehors : la chaleur fait déjà diffuser, le froid et le vent fort étouffent. */
function facteurDehors(db: Catalogue, ctx: Contexte): "chaleur" | "froid" | "vent_fort" | null {
  const seuils = db.regles_reco.seuils;
  if (ctx.dedans) return null;
  // Le vrai thermomètre, pas mon ressenti du lieu : c'est l'évaporation du parfum qui est en jeu.
  if (ctx.temperature >= seuils.chaleur_c) return "chaleur";
  if (ctx.temperature < seuils.froid_c) return "froid";
  return ctx.vent === "fort" ? "vent_fort" : null;
}

/**
 * Le terme « être senti » (référence : `points_etre_senti`, `docs/maj-1.3.md`) : la table du lieu pour cette
 * puissance, modulée dehors par la météo, puis par ma priorité. Au bureau, une puissance 4 ne rapporte rien.
 */
export function pointsEtreSenti(db: Catalogue, puissance: Puissance, ctx: Contexte, niveau: NiveauEtreSenti): number {
  const P = db.regles_reco.score.etre_senti;
  const coef = db.preferences.etre_senti.coefficients[niveau];
  if (ctx.occasion === "bureau" && puissance === 4) return 0;
  const cle = String(puissance) as "1" | "2" | "3" | "4";
  const base = ctx.dedans ? P.dedans[cle] : P.dehors[cle];
  const quoi = facteurDehors(db, ctx);
  const facteur = quoi === "chaleur" ? P.facteurs_dehors.chaleur : quoi ? P.facteurs_dehors.froid_ou_vent_fort : 1;
  // Au plus proche, demis vers le haut ; « + 0 » pour ne jamais rendre −0.
  return Math.round(base * facteur * coef) + 0;
}

const PROJECTION: Record<Puissance, string> = {
  1: "reste très près de la peau",
  2: "reste près de la peau",
  3: "se fait sentir",
  4: "projette fort",
};

/** La raison courte affichée derrière « Pourquoi ? » : « Projette fort, et il fait froid dehors ». */
function texteEtreSenti(db: Catalogue, puissance: Puissance, ctx: Contexte, niveau: NiveauEtreSenti, surMaPeau: boolean): string {
  const debut = surMaPeau ? `Sur ma peau, ${PROJECTION[puissance]}` : PROJECTION[puissance].charAt(0).toUpperCase() + PROJECTION[puissance].slice(1);
  if (db.preferences.etre_senti.coefficients[niveau] === 0) return `${debut} : ne compte pas (être senti réglé sur « peu important »)`;
  if (ctx.occasion === "bureau" && puissance === 4) return `${debut} : pas de bonus au bureau`;
  if (ctx.dedans) return `${debut}, à l'intérieur`;
  const quoi = facteurDehors(db, ctx);
  if (quoi === "chaleur") return `${debut}, et la chaleur fait déjà diffuser`;
  if (quoi === "froid") return `${debut}, et il fait froid dehors`;
  if (quoi === "vent_fort") return `${debut}, et il y a beaucoup de vent`;
  return `${debut}, dehors`;
}

/** Au bureau, un parfum de puissance 4 se dose à 1 ou 2 sprays : on ne monte jamais le dosage de la fiche. */
export function dosageAuBureau(sprays: string): string {
  const nombres = (sprays.match(/\d+/g) ?? []).map(Number);
  return nombres.length && Math.max(...nombres) > 2 ? "1–2" : sprays;
}

function estSpecialiste(p: Parfum, moment: Moment): boolean {
  const m = p.usage.moments;
  if (moment === "jour") return !m.includes("soir") && !m.includes("nuit");
  return !m.includes("jour");
}

function idsAvecComboValide(db: Catalogue, perso: DonneesPerso): Set<string> {
  const ids = new Set<string>();
  const validesApp = new Set(perso.combosValides);
  for (const c of db.layerings.combos) {
    if (c.statut === "a_eviter") continue;
    if (c.statut === "valide" || validesApp.has(cleDePaire(c.base, c.dessus))) {
      ids.add(c.base);
      ids.add(c.dessus);
    }
  }
  return ids;
}

/** Jamais proposé seul : une huile, un parfum en pause, une base de layering. */
export function estProposable(p: Parfum): boolean {
  return p.format !== "huile" && p.perso.reco !== "en_pause" && p.perso.reco !== "base_layering";
}

export type Evaluation =
  | { ecarte: ReglePeau }
  | {
      ecarte?: undefined;
      score: number;
      detail: DetailPoints;
      facteurs: Facteur[];
      dosageForce: ReglePeau | null;
      compatible: boolean;
      projection: { puissance: Puissance; surMaPeau: boolean };
    };

/** Applique le barème à un parfum. Ne tient pas compte des exclusions (voir `estProposable`). */
export function evaluer(
  db: Catalogue,
  p: Parfum,
  ctx: Contexte,
  perso: DonneesPerso,
  avecCombo: Set<string> = idsAvecComboValide(db, perso),
): Evaluation {
  const S = db.regles_reco.score;
  const seuils = db.regles_reco.seuils;
  const facteurs: Facteur[] = [];
  const dehors = !ctx.dedans;

  // 1. Les retours de Simon d'abord.
  let reglePeau: number | undefined;
  let dosageForce: ReglePeau | null = null;
  for (const regle of reglesDe(p, perso)) {
    if (!conditionsReunies(regle.si, ctx)) continue;
    if (regle.effet === "ecarter") return { ecarte: regle };
    if (regle.effet === "malus") {
      reglePeau = (reglePeau ?? 0) + regle.points;
      facteurs.push({ cle: "regle_peau", points: regle.points, texte: regle.raison, perso: true });
    } else {
      dosageForce = regle;
    }
  }

  // 2. Température.
  const T = ctx.temperature;
  const te = temperatureDeReference(db, ctx);
  const { min, max } = p.usage.temperature_ideale_c;
  const ou = ctx.dedans ? `Intérieur (≈ ${nombre(Math.round(te))} °C)` : `${nombre(T)} °C`;
  // Dehors, avec mon ressenti du lieu, la plage se dit en degrés d'ici : c'est le vrai thermomètre qu'on lit.
  const d = ctx.dedans ? 0 : (ctx.decalage ?? 0);
  let temperature: number;
  const dansSaPlage = min <= te && te <= max;
  if (dansSaPlage) {
    const centre = (min + max) / 2;
    const demi = (max - min) / 2;
    const centrage = Math.round(10 * (1 - Math.abs(te - centre) / demi));
    temperature = S.temperature.dans_plage + centrage;
    const position = centrage >= 7 ? "au cœur de sa plage idéale" : centrage >= 3 ? "dans sa plage idéale" : "en bord de sa plage idéale";
    facteurs.push({ cle: "temperature", points: temperature, texte: `${ou} : ${position} (${d ? `${plageDuLieu(min, max, d)} ici` : plage(min, max)})` });
  } else {
    const ecart = Math.min(Math.abs(te - min), Math.abs(te - max));
    temperature = -Math.round(Math.min(S.temperature.malus_max, ecart * S.temperature.malus_par_degre_hors_plage));
    const degres = Math.max(1, Math.round(ecart));
    const borne = te < min ? `à partir de ${nombre(min + d)} °C ici` : `jusqu'à ${nombre(max + d)} °C ici`;
    facteurs.push({ cle: "temperature", points: temperature, texte: `${ou} : ${degres}° ${te < min ? "sous" : "au-dessus de"} sa plage (${d ? borne : plage(min, max)})` });
  }

  // 3. Climat, seulement dehors.
  const cl = p.usage.climat;
  let climat = 0;
  const climatique = (cle: Exclude<FacteurClimat, "vent">) => {
    const effet = cl[cle];
    climat += S.climat[effet];
    if (effet !== "neutre") facteurs.push({ cle, points: S.climat[effet], texte: TEXTE_CLIMAT[cle][effet] });
  };
  if (dehors) {
    if (T >= seuils.chaleur_c) climatique("chaleur");
    if (ctx.humidite !== null && ctx.humidite >= seuils.humidite_elevee_pct) climatique("humidite");
    if (T < seuils.froid_c) climatique("froid");
    if (ctx.vent !== "calme") {
      // Vent fort : la valeur entière. Vent sensible : la moitié.
      const points = ctx.vent === "fort" ? S.climat[cl.vent] : Math.floor(S.climat[cl.vent] / 2);
      climat += points;
      if (cl.vent !== "neutre") facteurs.push({ cle: "vent", points, texte: TEXTE_VENT[ctx.vent][cl.vent] });
    }
  }

  // 4. Occasion.
  let occasion: number | undefined;
  const dansSonRegistre = !ctx.occasion || p.usage.occasions.includes(ctx.occasion);
  if (ctx.occasion) {
    const libelle = LIBELLE_OCCASION[ctx.occasion].toLowerCase();
    const correspond = dansSonRegistre;
    occasion = correspond ? S.occasion.correspond : S.occasion.ne_correspond_pas;
    facteurs.push({ cle: "occasion", points: occasion, texte: correspond ? `Dans son registre : ${libelle}` : `Pas pensé pour : ${libelle}` });
  }

  // 5. Moment.
  let moment: number;
  const aSonMoment = p.usage.moments.includes(ctx.moment);
  if (aSonMoment) {
    moment = S.moment.correspond;
    if (estSpecialiste(p, ctx.moment)) {
      moment += S.moment.specialiste;
      facteurs.push({ cle: "moment", points: moment, texte: `Parfum ${DE_MOMENT[ctx.moment]} : c'est son moment` });
    } else {
      facteurs.push({ cle: "moment", points: moment, texte: `Se porte aussi bien ${LE_MOMENT[ctx.moment]}` });
    }
  } else {
    moment = S.moment.ne_correspond_pas;
    const siens = MOMENTS.filter((m) => p.usage.moments.includes(m)).map((m) => DE_MOMENT[m]);
    facteurs.push({ cle: "moment", points: moment, texte: `Plutôt un parfum ${siens.join(" et ")}` });
  }

  // 6. Être senti : la projection, selon le lieu et la météo. La puissance est celle que Simon ressent
  //    s'il a noté son sillage ou sa projection.
  const peau = notesPeauDe(p, perso.impression[p.id]);
  const pw = puissanceUtilisee(p, peau);
  const surMaPeau = peau?.sillage != null || peau?.projection != null;
  const niveau = niveauEtreSenti(db, perso);
  const etreSenti = pointsEtreSenti(db, pw, ctx, niveau);
  facteurs.push({ cle: "etre_senti", points: etreSenti, texte: texteEtreSenti(db, pw, ctx, niveau, surMaPeau) });

  // 7. Les goûts de Simon.
  const g = pointsGouts(db, p, ctx, te, perso);
  facteurs.push({ cle: "gouts", points: g.points, texte: texteGouts(db, g) });

  // 8. Son appréciation.
  const a = appreciationDe(p, perso);
  const appreciation = a ? S.appreciation.points[String(a) as "1" | "2" | "3" | "4" | "5"] : 0;
  facteurs.push({
    cle: "appreciation",
    points: appreciation,
    texte: a ? `Mon appréciation : ${db.echelles.appreciation[String(a) as "1" | "2" | "3" | "4" | "5"].toLowerCase()}` : "Mon appréciation : pas encore donnée",
  });

  const layering = avecCombo.has(p.id) ? S.layering.combo_valide_disponible : 0;
  if (layering) facteurs.push({ cle: "layering", points: layering, texte: "Un layering validé existe" });

  const jours = porteRecemment(perso, p.id);
  const journal = jours ? S.journal.porte_dans_les_2_derniers_jours : 0;
  if (jours) facteurs.push({ cle: "journal", points: journal, texte: jours === 1 ? "Porté hier" : "Porté avant-hier" });

  const detail: DetailPoints = { base: S.base, temperature, climat, moment, etre_senti: etreSenti, gouts: g.points, appreciation, layering, journal };
  if (reglePeau !== undefined) detail.regle_peau = reglePeau;
  if (occasion !== undefined) detail.occasion = occasion;
  // Tous les termes sont des entiers : le total est exact.
  const score = Object.values(detail).reduce((s, x) => s + x, 0);
  return { score, detail, facteurs, dosageForce, compatible: dansSaPlage && aSonMoment && dansSonRegistre, projection: { puissance: pw, surMaPeau } };
}

/** « Mes goûts : ambré, vanillé, gourmand (j'adore) » : la famille qui pèse le plus dans le sens du total. */
function texteGouts(db: Catalogue, g: { points: number; parts: PartGout[] }): string {
  if (!g.parts.length) return "Mes goûts : aucun de ses accords n'est classé";
  if (g.points === 0) return "Mes goûts : neutre dans ces conditions";
  const sens = Math.sign(g.points);
  const parFamille = new Map<string, number>();
  for (const x of g.parts) parFamille.set(x.famille, (parFamille.get(x.famille) ?? 0) + x.poids * x.valeur);
  const [famille] = [...parFamille].sort((x, y) => sens * (y[1] - x[1]))[0]!;
  const valeur = g.parts.find((x) => x.famille === famille)!.valeur;
  const libelle = db.preferences.familles_de_gout[famille]!.libelle.toLowerCase();
  const mot = db.preferences.echelle[String(valeur) as "-2" | "-1" | "0" | "1" | "2"].toLowerCase();
  return `Mes goûts : ${libelle} (${mot})`;
}

/** Score maximal atteignable dans ce contexte : sert au pourcentage d'adéquation. */
export function scoreMaximal(db: Catalogue, ctx: Contexte, niveau: NiveauEtreSenti = db.preferences.etre_senti.niveau): number {
  const S = db.regles_reco.score;
  const seuils = db.regles_reco.seuils;
  let climat = 0;
  if (!ctx.dedans) {
    if (ctx.temperature >= seuils.chaleur_c) climat += S.climat.favorable;
    if (ctx.humidite !== null && ctx.humidite >= seuils.humidite_elevee_pct) climat += S.climat.favorable;
    if (ctx.temperature < seuils.froid_c) climat += S.climat.favorable;
    if (ctx.vent === "fort") climat += S.climat.favorable;
    if (ctx.vent === "sensible") climat += Math.floor(S.climat.favorable / 2);
  }
  return (
    S.base +
    S.temperature.dans_plage +
    10 +
    S.moment.correspond +
    S.moment.specialiste +
    (ctx.occasion ? S.occasion.correspond : 0) +
    climat +
    Math.max(...([1, 2, 3, 4] as const).map((pw) => pointsEtreSenti(db, pw, ctx, niveau))) +
    db.preferences.calcul.points_max +
    S.appreciation.points["5"]
  );
}

function raisons(facteurs: Facteur[], sens: "pour" | "contre"): Facteur[] {
  const utiles = facteurs.filter((f) => f.points !== 0);
  const temperature = utiles.find((f) => f.cle === "temperature");
  const perso = utiles.filter((f) => f.perso);
  const reste = utiles
    .filter((f) => f !== temperature && !f.perso)
    .filter((f) => (sens === "pour" ? true : f.points < 0))
    .sort((a, b) => (sens === "pour" ? Math.abs(b.points) - Math.abs(a.points) : a.points - b.points));
  const choisis: Facteur[] = [];
  if (temperature && (sens === "pour" || temperature.points < 0)) choisis.push(temperature);
  choisis.push(...perso);
  for (const f of reste) {
    if (choisis.length >= 3) break;
    choisis.push(f);
  }
  return choisis;
}

function optionLayering(db: Catalogue, p: Parfum, ctx: Contexte, perso: DonneesPerso, ecartes: Set<string>): OptionLayering | null {
  const parId = new Map(db.parfums.map((x) => [x.id, x]));
  const te = temperatureDeReference(db, ctx);
  const validesApp = new Set(perso.combosValides);
  let meilleur: { option: OptionLayering; rang: number } | null = null;
  for (const combo of db.layerings.combos) {
    if (combo.statut === "a_eviter") continue;
    if (combo.base !== p.id && combo.dessus !== p.id) continue;
    const partenaire = parId.get(combo.base === p.id ? combo.dessus : combo.base);
    // Un partenaire écarté aujourd'hui par une règle peau ne revient pas par le layering.
    if (!partenaire || partenaire.perso.reco === "en_pause" || ecartes.has(partenaire.id)) continue;
    const t = partenaire.usage.temperature_ideale_c;
    const adapte = te >= t.min && te <= t.max && (partenaire.format === "huile" || partenaire.usage.moments.includes(ctx.moment));
    if (!adapte) continue;
    const valide = combo.statut === "valide" || validesApp.has(cleDePaire(combo.base, combo.dessus));
    const centre = (t.min + t.max) / 2;
    const rang = (valide ? 1000 : 0) - Math.abs(te - centre);
    if (!meilleur || rang > meilleur.rang) meilleur = { option: { combo, partenaire }, rang };
  }
  return meilleur?.option ?? null;
}

export function recommander(db: Catalogue, ctx: Contexte, perso: DonneesPerso = donneesPersoVides()): Resultat {
  const avecCombo = idsAvecComboValide(db, perso);
  const maximum = scoreMaximal(db, ctx, niveauEtreSenti(db, perso));
  const contexte = contexteDosage(db, ctx);
  const te = temperatureDeReference(db, ctx);

  const classement: Proposition[] = [];
  const ecartes: Ecarte[] = [];
  for (const parfum of db.parfums) {
    if (!estProposable(parfum)) continue;
    const e = evaluer(db, parfum, ctx, perso, avecCombo);
    if (e.ecarte) {
      ecartes.push({ parfum, regle: e.ecarte, raison: e.ecarte.raison });
      continue;
    }
    const force = e.dosageForce?.effet === "dosage" ? e.dosageForce : null;
    // Ma règle de dosage passe devant ; sinon, au bureau, un parfum qui projette très fort se dose moins.
    const fiche = parfum.usage.dosage_sprays[contexte];
    const auBureau = ctx.occasion === "bureau" && e.projection.puissance === 4 ? dosageAuBureau(fiche) : fiche;
    classement.push({
      parfum,
      score: e.score,
      adequation: Math.max(0, Math.min(100, Math.round((e.score / maximum) * 100))),
      detail: e.detail,
      facteurs: e.facteurs,
      compatible: e.compatible,
      raisons: raisons(e.facteurs, "pour"),
      projection: e.projection,
      dosage: { contexte, sprays: force ? force.dosage : auBureau, regle: force, reduitAuBureau: !force && auBureau !== fiche },
      retoursPeau: parfum.perso.retour_peau,
      layering: null,
    });
  }

  // Départage : appréciation, le moins récemment porté, tenue la plus haute, identifiant.
  const appreciation = (p: Parfum) => appreciationDe(p, perso) ?? 0;
  const tenue = (p: Parfum) => noteRetenue(p, "tenue", notesPeauDe(p, perso.impression[p.id]))?.valeur ?? 0;
  classement.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (appreciation(b.parfum) !== appreciation(a.parfum)) return appreciation(b.parfum) - appreciation(a.parfum);
    const da = perso.dernierPort[a.parfum.id] ?? "";
    const dbb = perso.dernierPort[b.parfum.id] ?? "";
    if (da !== dbb) return da < dbb ? -1 : 1;
    if (tenue(b.parfum) !== tenue(a.parfum)) return tenue(b.parfum) - tenue(a.parfum);
    return a.parfum.id < b.parfum.id ? -1 : a.parfum.id > b.parfum.id ? 1 : 0;
  });

  // Diversité : au moins deux familles dans les trois propositions.
  const propositions = classement.slice(0, 2);
  for (const x of classement.slice(2)) {
    if (new Set([...propositions, x].map((y) => y.parfum.famille)).size >= 2) {
      propositions.push(x);
      break;
    }
  }
  const idsEcartes = new Set(ecartes.map((x) => x.parfum.id));
  for (const prop of propositions) prop.layering = optionLayering(db, prop.parfum, ctx, perso, idsEcartes);

  // Sous les trois : tous ceux qui conviennent aussi, puis le reste, ce qui joue contre eux en premier.
  const retenus = new Set(propositions);
  const suite = classement.filter((x) => !retenus.has(x));
  const compatibles = suite.filter((x) => x.compatible);
  const moinsAdaptes = suite.filter((x) => !x.compatible).map((x) => ({ ...x, raisons: raisons(x.facteurs, "contre") }));
  const aEviter = moinsAdaptes.slice(-2).reverse();

  return {
    temperatureRessentie: temperatureRessentie(db, ctx),
    temperatureDeReference: te,
    bande: bandeDe(db, te),
    classement,
    propositions,
    compatibles,
    moinsAdaptes,
    ecartes,
    aEviter,
  };
}

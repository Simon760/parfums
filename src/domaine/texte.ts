import type { ContexteDosage, EffetClimat, FacteurClimat, Moment, NiveauEtreSenti, Occasion, Puissance, Saison } from "./schema";

/** Minuscules, sans accents ni ponctuation : pour la recherche et les comparaisons. */
export function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[œ]/g, "oe")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export const LIBELLE_SAISON: Record<Saison, string> = {
  printemps: "Printemps",
  ete: "Été",
  automne: "Automne",
  hiver: "Hiver",
};

export const LIBELLE_MOMENT: Record<Moment, string> = { jour: "Jour", soir: "Soir", nuit: "Nuit" };

/** Ma priorité à la projection (« être senti »). */
export const LIBELLE_ETRE_SENTI: Record<NiveauEtreSenti, string> = {
  peu_important: "Peu important",
  important: "Important",
  essentiel: "Essentiel",
};

/** Le petit libellé d'une proposition : puissance 3 ou 4, ou bien 1 ou 2. */
export function libelleProjection(puissance: Puissance): string {
  return puissance >= 3 ? "Se fait sentir" : "Près de la peau";
}

export const LIBELLE_OCCASION: Record<Occasion, string> = {
  quotidien: "Quotidien",
  bureau: "Bureau",
  "rendez-vous": "Rendez-vous",
  soiree: "Soirée",
  evenement: "Événement",
  detente: "Détente",
  "sport-plage": "Sport, plage",
  voyage: "Voyage",
};

export const LIBELLE_FACTEUR: Record<FacteurClimat, string> = {
  chaleur: "Chaleur",
  humidite: "Humidité",
  vent: "Vent",
  froid: "Froid",
};

export const LIBELLE_EFFET: Record<EffetClimat, string> = {
  favorable: "favorable",
  neutre: "neutre",
  defavorable: "défavorable",
};

export const LIBELLE_DOSAGE: Record<ContexteDosage, string> = {
  exterieur_chaud: "Dehors, temps chaud",
  doux_ou_climatise: "Temps doux ou intérieur",
  froid: "Temps froid",
};

/** « 24 », « −5 », « 6,8 » : nombre à la française, avec un vrai signe moins. */
export function nombre(n: number, decimales = 0): string {
  const s = Math.abs(n).toFixed(decimales).replace(".", ",");
  return n < 0 ? `−${s}` : s;
}

export function plage(min: number, max: number): string {
  return `${nombre(min)} à ${nombre(max)} °C`;
}

/** Note sur 10 par demi-point : « 7 », « 6,5 ». */
export function demiPoint(n: number): string {
  return nombre(n, Number.isInteger(n) ? 0 : 1);
}

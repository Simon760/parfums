/**
 * Règles peau : les dire en clair, et préparer celle que l'app propose après un retour du Journal.
 * Rien n'est créé ici : une règle n'existe que lorsque Simon l'a acceptée.
 */
import { MOMENTS } from "./listes";
import type { Conditions, Moment, NiveauVent, Occasion, ReglePeau } from "./schema";
import { LIBELLE_OCCASION, nombre } from "./texte";

export const LIBELLE_VENT: Record<NiveauVent, string> = {
  calme: "Pas de vent",
  sensible: "Un peu de vent",
  fort: "Beaucoup de vent",
};

const LE_MOMENT: Record<Moment, string> = { jour: "le jour", soir: "le soir", nuit: "la nuit" };

/** Malus d'une règle « Seulement le pénaliser ». */
export const MALUS_PENALISER = -15;

/** « dehors, jusqu'à 26 °C, dès qu'il y a un peu de vent » ; « dans tous les cas » sans condition. */
export function conditionsEnClair(si: Conditions): string {
  const c: string[] = [];
  if (si.dehors === true) c.push("dehors");
  if (si.dehors === false) c.push("à l'intérieur");
  if (si.temperature_min_c !== undefined && si.temperature_max_c !== undefined) {
    c.push(`entre ${nombre(si.temperature_min_c)} et ${nombre(si.temperature_max_c)} °C`);
  } else if (si.temperature_min_c !== undefined) {
    c.push(`à partir de ${nombre(si.temperature_min_c)} °C`);
  } else if (si.temperature_max_c !== undefined) {
    c.push(`jusqu'à ${nombre(si.temperature_max_c)} °C`);
  }
  if (si.vent_min === "sensible") c.push("dès qu'il y a un peu de vent");
  if (si.vent_min === "fort") c.push("par vent fort");
  if (si.humidite_min_pct !== undefined) c.push(`humidité de ${si.humidite_min_pct} % ou plus`);
  if (si.moment?.length) c.push(MOMENTS.filter((m) => si.moment!.includes(m)).map((m) => LE_MOMENT[m]).join(" ou "));
  if (si.occasion?.length) c.push(`pour : ${si.occasion.map((o) => LIBELLE_OCCASION[o].toLowerCase()).join(", ")}`);
  return c.length ? c.join(", ") : "dans tous les cas";
}

/** L'effet d'une règle, en trois mots. */
export function effetEnClair(regle: ReglePeau): string {
  if (regle.effet === "ecarter") return "Écarté des propositions";
  if (regle.effet === "malus") return `${nombre(regle.points)} points`;
  return `Dosage : ${regle.dosage}`;
}

/**
 * « 2–3 » → « 1–2 sprays », « 4 » → « 3 sprays », « 1–2 » → « 1 spray ».
 * `null` quand on ne peut pas doser moins (déjà 1) ou que le dosage n'est pas un nombre (« peu adapté »).
 */
export function unSprayDeMoins(dosage: string): string | null {
  const m = dosage.match(/^(\d+)(?:[–-](\d+))?(?:\s*(touches?))?/);
  if (!m) return null;
  const bas = Number(m[1]);
  const haut = m[2] ? Number(m[2]) : bas;
  if (haut <= 1) return null;
  const b = Math.max(1, bas - 1);
  const h = haut - 1;
  const unite = m[3] ? (h > 1 ? "touches" : "touche") : h > 1 ? "sprays" : "spray";
  return `${b === h ? b : `${b}–${h}`} ${unite}`;
}

export type RetourAvecRegle = "trop_frais" | "trop_lourd" | "trop_fort" | "pas_senti";

/** Les conditions du jour où le parfum a été porté. */
export interface JourPorte {
  /** AAAA-MM-JJ. */
  date: string;
  temperature: number | null;
  vent: NiveauVent | null;
  dedans: boolean;
  occasion: Occasion | null;
}

/**
 * Conditions préremplies d'une règle, à partir du jour du retour. Simon les modifie avant de valider.
 *   - « trop frais » : cette température ou moins ; avec le vent du jour s'il y en avait (dehors).
 *   - « trop lourd » et « trop fort » : cette température ou plus.
 *   - « on ne me sentait pas » : le lieu du jour ; dehors, cette température ou moins (le froid garde le parfum
 *     près de la peau), et le vent seulement s'il était fort (lui aussi étouffe la projection).
 * Porté à l'intérieur, la règle ne vaut que pour l'intérieur ; « trop lourd » ou « trop fort » dehors, que pour dehors.
 */
export function conditionsDuJour(retour: RetourAvecRegle, jour: JourPorte): Conditions {
  const si: Conditions = {};
  if (retour === "pas_senti") {
    si.dehors = !jour.dedans;
    if (!jour.dedans && jour.temperature !== null) si.temperature_max_c = Math.round(jour.temperature);
    if (!jour.dedans && jour.vent === "fort") si.vent_min = "fort";
    return si;
  }
  if (jour.dedans) si.dehors = false;
  else if (retour !== "trop_frais") si.dehors = true;
  if (jour.temperature !== null) {
    const t = Math.round(jour.temperature);
    if (retour === "trop_frais") si.temperature_max_c = t;
    else si.temperature_min_c = t;
  }
  if (retour === "trop_frais" && !jour.dedans && jour.vent && jour.vent !== "calme") si.vent_min = jour.vent;
  return si;
}

const MOT_RETOUR: Record<RetourAvecRegle, string> = {
  trop_frais: "trop frais, trop froid",
  trop_lourd: "trop lourd, trop chaud",
  trop_fort: "trop fort",
  pas_senti: "on ne me sentait pas",
};

/** « Retour du 12 décembre 2026 : trop frais, trop froid (24 °C, un peu de vent, dehors). » */
export function raisonDuRetour(retour: RetourAvecRegle, jour: JourPorte, dateEnClair: (iso: string) => string): string {
  const details = [
    jour.temperature !== null && `${nombre(Math.round(jour.temperature))} °C`,
    !jour.dedans && jour.vent && jour.vent !== "calme" && LIBELLE_VENT[jour.vent].toLowerCase(),
    jour.dedans ? "à l'intérieur" : "dehors",
  ].filter(Boolean);
  return `Retour du ${dateEnClair(jour.date)} : ${MOT_RETOUR[retour]} (${details.join(", ")}).`;
}

/** La question posée avant de créer la règle : « Ne plus proposer ce parfum jusqu'à 24 °C, dès qu'il y a un peu de vent ? » */
export function questionDeLaRegle(effet: ReglePeau["effet"], si: Conditions, dosage?: string, points: number = MALUS_PENALISER): string {
  const quand = conditionsEnClair(si);
  if (effet === "dosage") return `Passer à ${dosage ?? "un spray de moins"} ${quand} ?`;
  if (effet === "malus") return `Lui retirer ${nombre(Math.abs(points))} points ${quand} ?`;
  return `Ne plus proposer ce parfum ${quand} ?`;
}

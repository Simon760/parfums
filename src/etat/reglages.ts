import type { Moment, Occasion } from "../domaine/schema";
import { creerStock } from "./stock";

export interface Ville {
  id: string;
  nom: string;
  pays: string;
  region: string | null;
  latitude: number;
  longitude: number;
}

export const VILLES_PREREGLEES: Ville[] = [
  { id: "dubai", nom: "Dubaï", pays: "Émirats arabes unis", region: null, latitude: 25.2048, longitude: 55.2708 },
  { id: "rouen", nom: "Rouen", pays: "France", region: "Normandie", latitude: 49.4432, longitude: 1.0999 },
];

export interface Releve {
  temperature: number;
  humidite: number | null;
  vent: number | null;
  /** « auto » : relevé par la météo ; « manuel » : saisi à la main, prioritaire. */
  source: "auto" | "manuel";
  /** Date et heure ISO du relevé ou de la saisie. */
  le: string;
}

export const villes = creerStock<Ville[]>(VILLES_PREREGLEES, "olfacto.villes");
export const villeCourante = creerStock<string>("dubai", "olfacto.ville");
export const releves = creerStock<Record<string, Releve>>({}, "olfacto.meteo");
export const theme = creerStock<"sombre" | "clair">("sombre", "olfacto.theme");

/** Choix du moment : non persistés, ils repartent de l'heure qu'il est à chaque ouverture. */
export interface ChoixDuMoment {
  moment: Moment | null;
  occasion: Occasion | null;
  dedans: boolean;
}
export const choix = creerStock<ChoixDuMoment>({ moment: null, occasion: null, dedans: false });

export function momentDeLHeure(date = new Date()): Moment {
  const h = date.getHours();
  if (h >= 6 && h < 18) return "jour";
  if (h >= 18 && h < 23) return "soir";
  return "nuit";
}

/** Date locale AAAA-MM-JJ (et non UTC : à Dubaï, minuit n'est pas minuit à Londres). */
export function dateLocale(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Météo et recherche de ville par Open-Meteo : service gratuit, sans clé ni compte.
 * C'est le seul appel réseau de l'app ; la saisie manuelle reste toujours possible.
 */
import type { Releve, Ville } from "../etat/reglages";

const METEO = "https://api.open-meteo.com/v1/forecast";
const GEOCODAGE = "https://geocoding-api.open-meteo.com/v1/search";

interface ReponseMeteo {
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_gusts_10m?: number;
  };
}

interface ReponseGeocodage {
  results?: {
    id: number;
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
  }[];
}

class ErreurMeteo extends Error {
  constructor(readonly statut: number) {
    super(`Open-Meteo a répondu ${statut}`);
  }
}

async function lireJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const reponse = await fetch(url, { signal });
  if (!reponse.ok) throw new ErreurMeteo(reponse.status);
  return (await reponse.json()) as T;
}

/**
 * Vent moyen et rafales sont deux variables distinctes chez Open-Meteo : `wind_speed_10m` (valeur du moment)
 * et `wind_gusts_10m` (rafale la plus forte de l'heure écoulée). Le moteur a besoin des deux.
 */
const VARIABLES = ["temperature_2m", "relative_humidity_2m", "wind_speed_10m", "wind_gusts_10m"];

function adresseMeteo(ville: Pick<Ville, "latitude" | "longitude">, variables: string[]): string {
  const params = new URLSearchParams({
    latitude: String(ville.latitude),
    longitude: String(ville.longitude),
    current: variables.join(","),
    wind_speed_unit: "kmh",
    timezone: "auto",
  });
  return `${METEO}?${params}`;
}

export async function meteoActuelle(ville: Pick<Ville, "latitude" | "longitude">, signal?: AbortSignal): Promise<Releve> {
  let json: ReponseMeteo;
  try {
    json = await lireJson<ReponseMeteo>(adresseMeteo(ville, VARIABLES), signal);
  } catch (e) {
    // Requête refusée telle quelle (400) : on garde au moins la température et le vent moyen.
    if (!(e instanceof ErreurMeteo) || e.statut !== 400) throw e;
    json = await lireJson<ReponseMeteo>(adresseMeteo(ville, VARIABLES.filter((v) => v !== "wind_gusts_10m")), signal);
  }
  const c = json.current;
  if (!c || typeof c.temperature_2m !== "number") throw new Error("Réponse météo incomplète");
  return {
    temperature: Math.round(c.temperature_2m),
    humidite: typeof c.relative_humidity_2m === "number" ? Math.round(c.relative_humidity_2m) : null,
    vent: typeof c.wind_speed_10m === "number" ? Math.round(c.wind_speed_10m) : null,
    rafales: typeof c.wind_gusts_10m === "number" ? Math.round(c.wind_gusts_10m) : null,
    source: "auto",
    le: new Date().toISOString(),
  };
}

export async function chercherVilles(requete: string, signal?: AbortSignal): Promise<Ville[]> {
  const q = requete.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ name: q, count: "8", language: "fr", format: "json" });
  const json = await lireJson<ReponseGeocodage>(`${GEOCODAGE}?${params}`, signal);
  return (json.results ?? []).map((r) => ({
    id: `om-${r.id}`,
    nom: r.name,
    pays: r.country ?? "",
    region: r.admin1 ?? null,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
}

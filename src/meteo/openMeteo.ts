/**
 * Météo et recherche de ville par Open-Meteo : service gratuit, sans clé ni compte.
 * C'est le seul appel réseau de l'app ; la saisie manuelle reste toujours possible.
 */
import type { Releve, Ville } from "../etat/reglages";

const METEO = "https://api.open-meteo.com/v1/forecast";
const GEOCODAGE = "https://geocoding-api.open-meteo.com/v1/search";

interface ReponseMeteo {
  current?: { time?: string; temperature_2m?: number; relative_humidity_2m?: number; wind_speed_10m?: number };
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

async function lireJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const reponse = await fetch(url, { signal });
  if (!reponse.ok) throw new Error(`Open-Meteo a répondu ${reponse.status}`);
  return (await reponse.json()) as T;
}

export async function meteoActuelle(ville: Pick<Ville, "latitude" | "longitude">, signal?: AbortSignal): Promise<Releve> {
  const params = new URLSearchParams({
    latitude: String(ville.latitude),
    longitude: String(ville.longitude),
    current: "temperature_2m,relative_humidity_2m,wind_speed_10m",
    wind_speed_unit: "kmh",
    timezone: "auto",
  });
  const json = await lireJson<ReponseMeteo>(`${METEO}?${params}`, signal);
  const c = json.current;
  if (!c || typeof c.temperature_2m !== "number") throw new Error("Réponse météo incomplète");
  return {
    temperature: Math.round(c.temperature_2m),
    humidite: typeof c.relative_humidity_2m === "number" ? Math.round(c.relative_humidity_2m) : null,
    vent: typeof c.wind_speed_10m === "number" ? Math.round(c.wind_speed_10m) : null,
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

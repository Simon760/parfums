import { useEffect, useState } from "react";

export function useEnLigne(): boolean {
  const [enLigne, setEnLigne] = useState(() => navigator.onLine);
  useEffect(() => {
    const oui = () => setEnLigne(true);
    const non = () => setEnLigne(false);
    window.addEventListener("online", oui);
    window.addEventListener("offline", non);
    return () => {
      window.removeEventListener("online", oui);
      window.removeEventListener("offline", non);
    };
  }, []);
  return enLigne;
}

const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const JOUR_COURT = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const JOUR_LONG = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const JOUR_COMPLET = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function jourLong(d = new Date()): string {
  return JOUR_LONG.format(d);
}

/** « 11 décembre 2026 » à partir de « 2026-12-11 » (ou « décembre 2026 » à partir de « 2026-12 »). */
export function dateEnClair(iso: string): string {
  if (/^\d{4}-\d{2}$/.test(iso)) {
    return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date(`${iso}-01T12:00:00`));
  }
  return JOUR_COMPLET.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
}

/** « à 14:32 », « hier à 18:10 », « le 10 déc. à 09:05 ». */
export function quand(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  const jour = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ecart = Math.round((jour(maintenant) - jour(d)) / 86_400_000);
  const heure = HEURE.format(d);
  if (ecart === 0) return `à ${heure}`;
  if (ecart === 1) return `hier à ${heure}`;
  return `le ${JOUR_COURT.format(d)} à ${heure}`;
}

/** « 2–3 » → « 2–3 sprays », « 1 » → « 1 spray » ; les autres libellés restent tels quels. */
export function dosageEnClair(valeur: string): string {
  const m = valeur.match(/^([\d–-]+)(\s*\(.*\))?$/);
  if (!m) return valeur.charAt(0).toUpperCase() + valeur.slice(1);
  const unite = m[1] === "1" ? "spray" : "sprays";
  return `${m[1]} ${unite}${m[2] ?? ""}`;
}

export function milliers(n: number): string {
  return n.toLocaleString("fr-FR");
}

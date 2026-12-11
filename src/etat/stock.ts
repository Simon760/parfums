/** Petits magasins d'état observables, persistés ou non dans le stockage du navigateur. */
import { useSyncExternalStore } from "react";

export interface Stock<T> {
  lire(): T;
  ecrire(valeur: T | ((avant: T) => T)): void;
  abonner(rappel: () => void): () => void;
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function creerStock<T>(defaut: T, cle?: string): Stock<T> {
  let valeur = defaut;
  if (cle) {
    try {
      const brut = localStorage.getItem(cle);
      if (brut !== null) {
        const lu = JSON.parse(brut) as T;
        valeur = estObjet(defaut) && estObjet(lu) ? ({ ...defaut, ...lu } as T) : lu;
      }
    } catch {
      // Stockage indisponible ou illisible : on garde la valeur par défaut.
    }
  }
  const abonnes = new Set<() => void>();
  return {
    lire: () => valeur,
    ecrire(v) {
      valeur = typeof v === "function" ? (v as (avant: T) => T)(valeur) : v;
      if (cle) {
        try {
          localStorage.setItem(cle, JSON.stringify(valeur));
        } catch {
          // Quota dépassé ou navigation privée : l'état reste en mémoire.
        }
      }
      for (const a of abonnes) a();
    },
    abonner(rappel) {
      abonnes.add(rappel);
      return () => abonnes.delete(rappel);
    },
  };
}

export function useStock<T>(stock: Stock<T>): T {
  return useSyncExternalStore(stock.abonner, stock.lire, stock.lire);
}

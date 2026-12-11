/**
 * Routeur minimal par fragment d'URL (#/vestiaire, #/parfum/<id>) : GitHub Pages ne sait
 * pas rediriger les routes d'une app à page unique, et le fragment fonctionne hors ligne.
 */
import { useLayoutEffect, useSyncExternalStore, type AnchorHTMLAttributes } from "react";

function lire(): string {
  const h = window.location.hash.replace(/^#/, "");
  return h.startsWith("/") ? h : "/";
}

function abonner(rappel: () => void): () => void {
  window.addEventListener("hashchange", rappel);
  return () => window.removeEventListener("hashchange", rappel);
}

export function useChemin(): string {
  return useSyncExternalStore(abonner, lire, () => "/");
}

/** Position de défilement par écran, pour la retrouver au retour arrière. */
const positions = new Map<string, number>();
let courant = typeof window === "undefined" ? "/" : lire();
let parLien = false;

if (typeof window !== "undefined") {
  history.scrollRestoration = "manual";
  window.addEventListener("scroll", () => positions.set(courant, window.scrollY), { passive: true });
}

export function aller(chemin: string, options: { remplacer?: boolean } = {}): void {
  parLien = true;
  if (options.remplacer) {
    window.location.replace(`#${chemin}`);
  } else {
    window.location.hash = chemin;
  }
}

export function retour(defaut = "/"): void {
  if (window.history.length > 1) window.history.back();
  else aller(defaut);
}

/** En tête d'écran : revient en haut après un lien, restaure la position après un retour. */
export function useDefilement(chemin: string): void {
  useLayoutEffect(() => {
    courant = chemin;
    const y = parLien ? 0 : (positions.get(chemin) ?? 0);
    parLien = false;
    window.scrollTo(0, y);
  }, [chemin]);
}

export function Lien({ vers, onClick, ...reste }: { vers: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={`#${vers}`}
      onClick={(e) => {
        parLien = true;
        onClick?.(e);
      }}
      {...reste}
    />
  );
}

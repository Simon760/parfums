import type { ReactNode } from "react";
import { Lien } from "../routeur";
import { IcFlacon, IcJournal, IcLayering, IcPlus3, IcSoleil } from "./Icones";

const ONGLETS: { vers: string; libelle: string; icone: ReactNode }[] = [
  { vers: "/", libelle: "Aujourd'hui", icone: <IcSoleil taille={23} /> },
  { vers: "/vestiaire", libelle: "Vestiaire", icone: <IcFlacon taille={23} /> },
  { vers: "/layering", libelle: "Layering", icone: <IcLayering taille={23} /> },
  { vers: "/journal", libelle: "Journal", icone: <IcJournal taille={23} /> },
  { vers: "/plus", libelle: "Plus", icone: <IcPlus3 taille={23} /> },
];

export function ongletDe(chemin: string): string {
  if (chemin.startsWith("/parfum/") || chemin.startsWith("/vestiaire")) return "/vestiaire";
  const trouve = ONGLETS.find((o) => o.vers !== "/" && chemin.startsWith(o.vers));
  return trouve?.vers ?? "/";
}

/** Barre d'onglets flottante : une capsule de verre, la pastille glisse sous l'onglet courant. */
export function BarreOnglets({ chemin }: { chemin: string }) {
  const actif = ongletDe(chemin);
  const rang = Math.max(0, ONGLETS.findIndex((o) => o.vers === actif));
  return (
    <>
      <div aria-hidden className="fondu-bas pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[calc(env(safe-area-inset-bottom)+7rem)]" />
      <nav
        aria-label="Navigation principale"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(env(safe-area-inset-bottom)+0.6rem)]"
      >
        <ul className="barre-flottante pointer-events-auto relative mx-auto grid max-w-[26rem] grid-cols-5 rounded-[30px] p-1.5">
          <li
            aria-hidden
            className="absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-0.75rem)/5)] rounded-[24px] bg-surface-2 transition-transform duration-300 ease-souple"
            style={{ transform: `translateX(${rang * 100}%)` }}
          />
          {ONGLETS.map((o) => {
            const courant = o.vers === actif;
            return (
              <li key={o.vers} className="relative">
                <Lien
                  vers={o.vers}
                  aria-current={courant ? "page" : undefined}
                  className={`presse flex min-h-[54px] flex-col items-center justify-center gap-[3px] text-[10px] font-semibold tracking-[0.01em] transition-colors duration-200 ${
                    courant ? "text-texte" : "text-sourdine"
                  }`}
                >
                  <span className={courant ? "text-accent-fort" : ""}>{o.icone}</span>
                  {o.libelle}
                </Lien>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

import type { ReactNode } from "react";
import { Lien } from "../routeur";
import { IcFlacon, IcJournal, IcLayering, IcPlus3, IcSoleil } from "./Icones";

const ONGLETS: { vers: string; libelle: string; icone: ReactNode }[] = [
  { vers: "/", libelle: "Aujourd'hui", icone: <IcSoleil /> },
  { vers: "/vestiaire", libelle: "Vestiaire", icone: <IcFlacon /> },
  { vers: "/layering", libelle: "Layering", icone: <IcLayering /> },
  { vers: "/journal", libelle: "Journal", icone: <IcJournal /> },
  { vers: "/plus", libelle: "Plus", icone: <IcPlus3 /> },
];

export function ongletDe(chemin: string): string {
  if (chemin.startsWith("/parfum/") || chemin.startsWith("/vestiaire")) return "/vestiaire";
  const trouve = ONGLETS.find((o) => o.vers !== "/" && chemin.startsWith(o.vers));
  return trouve?.vers ?? "/";
}

export function BarreOnglets({ chemin }: { chemin: string }) {
  const actif = ongletDe(chemin);
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-trait bg-fond/85 backdrop-blur-xl"
    >
      <ul className="mx-auto flex max-w-xl px-1 pb-[env(safe-area-inset-bottom)]">
        {ONGLETS.map((o) => {
          const courant = o.vers === actif;
          return (
            <li key={o.vers} className="flex-1">
              <Lien
                vers={o.vers}
                aria-current={courant ? "page" : undefined}
                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition-colors ${
                  courant ? "text-accent-fort" : "text-sourdine"
                }`}
              >
                {o.icone}
                {o.libelle}
              </Lien>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

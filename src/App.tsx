import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Aujourdhui } from "./ecrans/Aujourdhui";
import { Fiche } from "./ecrans/Fiche";
import { Journal } from "./ecrans/Journal";
import { Layering } from "./ecrans/Layering";
import { Plus } from "./ecrans/Plus";
import { Vestiaire } from "./ecrans/Vestiaire";
import { theme } from "./etat/reglages";
import { useStock } from "./etat/stock";
import { useChemin, useDefilement } from "./routeur";
import { BarreOnglets } from "./ui/Navigation";

function Ecran({ chemin }: { chemin: string }) {
  if (chemin === "/") return <Aujourdhui />;
  if (chemin === "/vestiaire") return <Vestiaire />;
  if (chemin.startsWith("/parfum/")) return <Fiche id={decodeURIComponent(chemin.slice("/parfum/".length))} />;
  if (chemin === "/layering") return <Layering />;
  if (chemin === "/journal") return <Journal />;
  if (chemin === "/plus") return <Plus />;
  return <Aujourdhui />;
}

const COULEUR_BARRE = { sombre: "#120e0b", clair: "#f4ecdf" } as const;

export function App() {
  const chemin = useChemin();
  useDefilement(chemin);

  const t = useStock(theme);
  useEffect(() => {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COULEUR_BARRE[t]);
  }, [t]);

  const {
    needRefresh: [nouvelleVersion, setNouvelleVersion],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <>
      <main key={chemin} className="mx-auto min-h-dvh max-w-xl pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
        <Ecran chemin={chemin} />
      </main>

      {nouvelleVersion && (
        <div
          role="status"
          className="monte fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+4.6rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-trait bg-surface-2 p-3 pl-4 shadow-carte"
        >
          <p className="flex-1 text-[14px] font-medium">Nouvelle version disponible</p>
          <button type="button" onClick={() => setNouvelleVersion(false)} className="min-h-11 px-2 text-[13.5px] text-sourdine">
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="min-h-11 rounded-full bg-accent px-4 text-[13.5px] font-semibold text-sur-accent"
          >
            Mettre à jour
          </button>
        </div>
      )}

      <BarreOnglets chemin={chemin} />
    </>
  );
}

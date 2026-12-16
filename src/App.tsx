import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Aujourdhui } from "./ecrans/Aujourdhui";
import { Fiche } from "./ecrans/Fiche";
import { Gouts } from "./ecrans/Gouts";
import { Journal } from "./ecrans/Journal";
import { Layering } from "./ecrans/Layering";
import { Parcours } from "./ecrans/Parcours";
import { Plus } from "./ecrans/Plus";
import { Vestiaire } from "./ecrans/Vestiaire";
import { questionFlacons, usePerso } from "./etat/perso";
import { theme } from "./etat/reglages";
import { useStock } from "./etat/stock";
import { useChemin, useDefilement } from "./routeur";
import { FeuilleFlacons, useVilleCourante } from "./ui/Flacons";
import { BarreOnglets } from "./ui/Navigation";

function Ecran({ chemin }: { chemin: string }) {
  if (chemin === "/") return <Aujourdhui />;
  if (chemin === "/vestiaire") return <Vestiaire />;
  if (chemin.startsWith("/parfum/")) return <Fiche id={decodeURIComponent(chemin.slice("/parfum/".length))} />;
  if (chemin === "/layering") return <Layering />;
  if (chemin === "/journal") return <Journal />;
  if (chemin === "/plus/gouts") return <Gouts />;
  if (chemin === "/plus") return <Plus />;
  return <Aujourdhui />;
}

const COULEUR_BARRE = { sombre: "#0b0a09", clair: "#f6f1e9" } as const;

export function App() {
  const chemin = useChemin();
  useDefilement(chemin);

  const t = useStock(theme);
  useEffect(() => {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", COULEUR_BARRE[t]);
  }, [t]);

  // Premier lancement après la mise à jour 1.2 : valider ses goûts, noter ses parfums. Passable.
  const perso = usePerso();
  const parcoursAFaire = !perso.gouts?.parcoursLe;

  // Premier lancement après la mise à jour 1.4 : « Quels flacons as-tu avec toi ? ». Une seule fois, et jamais
  // si j'ai déjà situé un flacon (sur un autre appareil, par exemple). Une fois ouverte, la liste reste jusqu'à ma réponse.
  const ville = useVilleCourante();
  const dejaDemande = useStock(questionFlacons) !== null;
  const aDemander = !parcoursAFaire && !dejaDemande && Object.keys(perso.flacons).length === 0;
  const [questionOuverte, setQuestionOuverte] = useState(false);
  useEffect(() => {
    if (aDemander) setQuestionOuverte(true);
  }, [aDemander]);
  const fermerQuestion = () => {
    questionFlacons.ecrire(new Date().toISOString());
    setQuestionOuverte(false);
  };

  const {
    needRefresh: [nouvelleVersion, setNouvelleVersion],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <>
      <main key={chemin} className="apparait relative isolate mx-auto min-h-dvh max-w-xl pb-[calc(env(safe-area-inset-bottom)+7rem)]">
        <Ecran chemin={chemin} />
      </main>

      {nouvelleVersion && (
        <div
          role="status"
          className="barre-flottante monte fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.4rem)] z-40 mx-auto flex max-w-[26rem] items-center gap-2 rounded-[26px] p-2 pl-5"
        >
          <p className="min-w-0 flex-1 text-[13.5px] leading-tight font-semibold">Nouvelle version disponible</p>
          <button type="button" onClick={() => setNouvelleVersion(false)} className="presse min-h-11 shrink-0 px-2 text-[13px] font-semibold text-sourdine">
            Plus tard
          </button>
          <button
            type="button"
            onClick={() => void updateServiceWorker(true)}
            className="presse min-h-11 shrink-0 rounded-full bg-encre px-4 text-[13px] font-bold text-sur-encre"
          >
            Mettre à jour
          </button>
        </div>
      )}

      <BarreOnglets chemin={chemin} />

      {parcoursAFaire && <Parcours />}
      {questionOuverte && !parcoursAFaire && <FeuilleFlacons ville={ville} premiere onFermer={fermerQuestion} />}
    </>
  );
}

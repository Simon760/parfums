import { useEffect, useRef, useState } from "react";
import { catalogue, parfums } from "../domaine/catalogue";
import type { Appreciation } from "../domaine/schema";
import { noterAppreciation, terminerParcours, usePerso, validerGouts } from "../etat/perso";
import { PastilleFamille } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { ChoixAppreciation, libelleAppreciation } from "../ui/Perso";
import { GrilleGouts, OngletsBandes } from "./Gouts";

const BANDES = catalogue.regles_reco.bandes_temperature_c;

/**
 * Le parcours du premier lancement après la mise à jour 1.2 : deux étapes courtes, que je peux passer.
 *   1. « Valide tes goûts » : la grille de départ, bande par bande.
 *   2. « Note tes parfums » : une carte par parfum, une note de 1 à 5 en un appui.
 * Rien n'est obligatoire : passer le parcours ne valide pas la grille, et le rappel reste sur « Aujourd'hui ».
 */
export function Parcours() {
  const [etape, setEtape] = useState<1 | 2>(1);
  const haut = useRef<HTMLDivElement>(null);
  const remonter = () => haut.current?.scrollTo({ top: 0 });

  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);

  return (
    <div ref={haut} role="dialog" aria-modal="true" aria-label="Nouveautés à régler" className="apparait fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-fond">
      <div className="mx-auto flex min-h-full max-w-xl flex-col px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p className="surtitre">Étape {etape} sur 2</p>
          <button type="button" onClick={terminerParcours} className="presse min-h-11 px-1 text-[13.5px] font-semibold text-sourdine underline decoration-trait-fort underline-offset-4">
            Passer
          </button>
        </div>
        {etape === 1 ? (
          <EtapeGouts
            onSuite={() => {
              setEtape(2);
              remonter();
            }}
            remonter={remonter}
          />
        ) : (
          <EtapeNotes onFin={terminerParcours} />
        )}
      </div>
    </div>
  );
}

function EtapeGouts({ onSuite, remonter }: { onSuite: () => void; remonter: () => void }) {
  const [rang, setRang] = useState(0);
  const bande = BANDES[rang]!;
  const derniere = rang === BANDES.length - 1;
  const aller = (r: number) => {
    setRang(r);
    remonter();
  };
  return (
    <>
      <h1 className="nom mt-3 text-[34px]">Valide tes goûts</h1>
      <p className="mt-3 text-[14px] leading-snug text-texte-2">
        Voici la grille déduite de ce que tu as dit : ce que tu as envie de porter selon la température. Regarde-la bande par bande et corrige ce qui ne te
        ressemble pas. Tu pourras y revenir quand tu veux, depuis « Plus ».
      </p>
      <div className="mt-6">
        <OngletsBandes bande={bande.id} onChange={(id) => aller(BANDES.findIndex((b) => b.id === id))} />
      </div>
      <div className="mt-4">
        <GrilleGouts bande={bande.id} />
      </div>
      <div className="sticky bottom-0 -mx-5 mt-6 grid grid-cols-1 gap-2 bg-fond px-5 pt-3 pb-1">
        {derniere ? (
          <button
            type="button"
            onClick={() => {
              validerGouts();
              onSuite();
            }}
            className="presse min-h-14 rounded-full bg-encre text-[15.5px] font-bold text-sur-encre"
          >
            Valider ma grille
          </button>
        ) : (
          <button type="button" onClick={() => aller(rang + 1)} className="presse min-h-14 rounded-full bg-encre text-[15.5px] font-bold text-sur-encre">
            Bande suivante : {BANDES[rang + 1]!.libelle.toLowerCase()}
          </button>
        )}
        <button type="button" onClick={onSuite} className="presse min-h-12 rounded-full text-[14px] font-bold text-texte-2">
          Passer cette étape
        </button>
      </div>
    </>
  );
}

function EtapeNotes({ onFin }: { onFin: () => void }) {
  const vue = usePerso();
  // Ceux qui n'ont pas encore de note d'abord ; l'ordre est figé à l'ouverture.
  const [liste] = useState(() => {
    const sans = parfums.filter((p) => (vue.appreciation[p.id] ?? p.perso.appreciation) === null);
    const avec = parfums.filter((p) => (vue.appreciation[p.id] ?? p.perso.appreciation) !== null);
    return [...sans, ...avec];
  });
  const [rang, setRang] = useState(0);
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuteur.current), []);

  const p = liste[rang]!;
  const mienne = vue.appreciation[p.id] ?? null;
  const valeur = mienne ?? p.perso.appreciation;
  const dernier = rang === liste.length - 1;
  const suivant = () => (dernier ? onFin() : setRang((r) => r + 1));
  const noter = (n: Appreciation) => {
    noterAppreciation(p.id, n);
    // Le temps de voir sa note s'allumer, puis le parfum suivant.
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(suivant, 380);
  };

  return (
    <>
      <h1 className="nom mt-3 text-[34px]">Note tes parfums</h1>
      <p className="mt-3 text-[14px] leading-snug text-texte-2">
        De 1 à 5, en un appui. Cette note remplace l'ancien favori et pèse dans les propositions. Tu peux t'arrêter quand tu veux : le reste se note sur
        chaque fiche.
      </p>

      <div className="mt-5 flex items-center gap-3">
        <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((rang + 1) / liste.length) * 100}%` }} />
        </div>
        <p className="text-[12.5px] font-semibold text-sourdine tabular-nums">
          {rang + 1} / {liste.length}
        </p>
      </div>

      <article key={p.id} className="apparait mt-5">
        <Flacon parfum={p} prioritaire className="mx-auto aspect-square max-h-[30dvh] rounded-[32px] [--marge:10%_20%_12%]" />
        <p className="surtitre mt-5">{p.marque}</p>
        <h2 className="nom mt-1.5 text-[28px]">{p.nom}</h2>
        <p className="mt-2 text-[12.5px] font-medium text-texte-2">
          <PastilleFamille idParfum={p.id} />
        </p>
        <p className={`mt-5 text-[14px] font-bold ${valeur ? "text-accent-fort" : "font-medium text-sourdine italic"}`} aria-live="polite">
          {valeur ? libelleAppreciation(valeur) : "pas encore notée"}
          {mienne === null && valeur !== null && <span className="ml-2 text-[12px] font-medium text-sourdine not-italic">valeur de la base</span>}
        </p>
        <div className="mt-3">
          <ChoixAppreciation valeur={valeur} onChange={noter} grand />
        </div>
        {mienne === null && p.perso.appreciation_source && <p className="mt-2.5 text-[12px] leading-snug text-sourdine">D'après : {p.perso.appreciation_source}</p>}
      </article>

      <div className="mt-auto grid grid-cols-2 gap-2.5 pt-7">
        <button type="button" disabled={rang === 0} onClick={() => setRang((r) => r - 1)} className="presse min-h-[52px] rounded-full bg-surface text-[14.5px] font-bold disabled:opacity-35">
          Précédent
        </button>
        <button type="button" onClick={suivant} className="presse min-h-[52px] rounded-full bg-surface-2 text-[14.5px] font-bold">
          {dernier ? "Terminer" : "Suivant"}
        </button>
        <button type="button" onClick={onFin} className="presse col-span-2 min-h-[52px] rounded-full bg-encre text-[14.5px] font-bold text-sur-encre">
          J'ai fini pour l'instant
        </button>
      </div>
    </>
  );
}

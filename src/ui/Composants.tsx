import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { groupeDe } from "../domaine/familles";

export function PastilleFamille({ idParfum, className = "" }: { idParfum: string; className?: string }) {
  const g = groupeDe(idParfum);
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="size-[7px] shrink-0 rounded-full" style={{ background: g.couleur, boxShadow: `0 0 10px ${g.couleur}` }} />
      {g.libelle}
    </span>
  );
}

type Ton = "neutre" | "accent" | "plein" | "bon" | "mauvais" | "pointille" | "verre";

const TONS: Record<Ton, string> = {
  neutre: "bg-surface-2 text-texte-2",
  accent: "bg-accent/16 text-accent-fort",
  plein: "bg-accent text-sur-accent",
  bon: "bg-bon/14 text-bon",
  mauvais: "bg-mauvais/14 text-mauvais",
  pointille: "border border-dashed border-trait-fort text-texte-2",
  verre: "pastille-verre text-texte",
};

export function Badge({ ton = "neutre", children, className = "" }: { ton?: Ton; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-[26px] items-center gap-1 rounded-full px-2.5 text-[11px] font-bold tracking-[0.02em] whitespace-nowrap ${TONS[ton]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Puce({
  actif,
  onClick,
  children,
  className = "",
  grisee = false,
  libelle,
}: {
  actif: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  /** Grisée : elle ne mènerait à rien, elle ne se touche pas. */
  grisee?: boolean;
  /** Ce que lit un lecteur d'écran, quand le contenu de la puce ne suffit pas. */
  libelle?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      aria-label={libelle}
      disabled={grisee}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors duration-200 ${
        grisee ? "opacity-40" : "presse"
      } ${actif ? "bg-encre text-sur-encre" : "bg-surface text-texte-2"} ${className}`}
    >
      {children}
    </button>
  );
}

/** Sélecteur à segments : la pastille glisse sous le choix courant. */
export function Segmente<T extends string>({
  valeur,
  options,
  onChange,
  libelle,
}: {
  valeur: T;
  options: { valeur: T; libelle: ReactNode }[];
  onChange: (v: T) => void;
  libelle: string;
}) {
  const rang = Math.max(0, options.findIndex((o) => o.valeur === valeur));
  return (
    <div
      role="radiogroup"
      aria-label={libelle}
      className="relative grid rounded-full bg-surface p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-full bg-surface-2 shadow-[inset_0_0_0_1px_var(--trait),0_4px_12px_-4px_rgb(0_0_0/0.4)] transition-transform duration-300 ease-souple"
        style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${rang * 100}%)` }}
      />
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(o.valeur)}
            className={`relative inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-2 text-center text-[13.5px] leading-[1.15] font-semibold transition-colors duration-200 ${
              actif ? "text-texte" : "text-sourdine"
            }`}
          >
            {o.libelle}
          </button>
        );
      })}
    </div>
  );
}

/** Anneau d'adéquation : le score ramené à un pourcentage. */
export function Anneau({ valeur, taille = 52, className = "" }: { valeur: number; taille?: number; className?: string }) {
  const r = 22;
  const tour = 2 * Math.PI * r;
  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: taille, height: taille }} role="img" aria-label={`Adéquation ${valeur} %`}>
      <svg viewBox="0 0 50 50" className="size-full -rotate-90">
        <circle cx="25" cy="25" r={r} fill="none" stroke="var(--trait)" strokeWidth="2.4" />
        <circle
          cx="25"
          cy="25"
          r={r}
          fill="none"
          stroke="var(--accent-fort)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={`${(valeur / 100) * tour} ${tour}`}
        />
      </svg>
      <span className={`absolute inset-0 flex items-center justify-center font-bold tabular-nums ${valeur >= 100 ? "text-[12px]" : "text-[14px]"}`}>
        {valeur}
        <span className="ml-px text-[8.5px] font-semibold text-texte-2">%</span>
      </span>
    </div>
  );
}

/**
 * Les trois natures d'information de la fiche, traitées différemment à l'œil :
 * un fait sourcé repose sur du verre plein, une recommandation est cernée d'un pointillé,
 * un retour sur ma peau baigne dans l'ambre.
 */
export type Nature = "source" | "reco" | "peau";

const NATURES: Record<Nature, { etiquette: string; marque: string; panneau: string }> = {
  source: {
    etiquette: "Fait sourcé",
    marque: "text-sourdine before:bg-sourdine",
    panneau: "bg-surface",
  },
  reco: {
    etiquette: "Recommandation",
    marque: "text-texte-2 before:border before:border-dashed before:border-texte-2",
    panneau: "border border-dashed border-trait-fort",
  },
  peau: {
    etiquette: "Ma peau",
    marque: "text-accent-fort before:bg-accent",
    panneau: "bg-linear-to-br from-accent/20 to-accent/5 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_30%,transparent)]",
  },
};

export function EtiquetteNature({ nature }: { nature: Nature }) {
  const n = NATURES[nature];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 text-[10.5px] font-bold tracking-[0.14em] uppercase before:size-[7px] before:rounded-full before:content-[''] ${n.marque}`}
    >
      {n.etiquette}
    </span>
  );
}

export function Section({
  titre,
  nature,
  children,
  sansPanneau = false,
}: {
  titre: string;
  nature?: Nature;
  children: ReactNode;
  sansPanneau?: boolean;
}) {
  return (
    <section className="mt-11">
      <header className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 className="nom text-[24px]">{titre}</h2>
        {nature && <EtiquetteNature nature={nature} />}
      </header>
      {sansPanneau ? children : <div className={`rounded-[26px] p-[18px] ${nature ? NATURES[nature].panneau : "bg-surface"}`}>{children}</div>}
    </section>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return <p className="mt-3.5 text-[11.5px] leading-snug text-sourdine">{children}</p>;
}

export function NonRenseigne({ children = "non renseigné" }: { children?: ReactNode }) {
  return <span className="text-sourdine italic">{children}</span>;
}

/** Barre remplie de gauche à droite, de 0 à 1. */
export function Barre({ part, couleur = "var(--accent)", className = "" }: { part: number; couleur?: string; className?: string }) {
  return (
    <div className={`h-[5px] overflow-hidden rounded-full bg-surface-2 ${className}`}>
      <div
        className="remplit h-full rounded-full"
        style={{ width: `${Math.max(0, Math.min(1, part)) * 100}%`, background: couleur } as CSSProperties}
      />
    </div>
  );
}

/** Grand titre d'écran. */
export function Titre({ children, sur, sous }: { children: ReactNode; sur?: ReactNode; sous?: ReactNode }) {
  return (
    <header className="px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      {sur && <p className="surtitre">{sur}</p>}
      <h1 className="nom mt-1.5 text-[36px]">{children}</h1>
      {sous && <p className="mt-2 text-[13.5px] text-sourdine">{sous}</p>}
    </header>
  );
}

/** Bouton rond de verre (retour, réglages, photo…). */
export function BoutonRond({
  libelle,
  surImage = false,
  className = "",
  children,
  ...reste
}: { libelle: string; surImage?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={libelle}
      className={`presse inline-flex size-11 shrink-0 items-center justify-center rounded-full ${surImage ? "pastille-verre text-texte" : "bg-surface text-texte-2"} ${className}`}
      {...reste}
    >
      {children}
    </button>
  );
}

/** Titre de rubrique dans un écran, avec une mention à droite. */
export function Rubrique({ children, mention }: { children: ReactNode; mention?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5">
      <h2 className="nom text-[22px]">{children}</h2>
      {mention && <span className="text-[12.5px] font-medium text-sourdine tabular-nums">{mention}</span>}
    </div>
  );
}

/** État vide : une phrase en serif, une explication, une action. */
export function Vide({ titre, children, action }: { titre: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-5 mt-10 rounded-[30px] bg-surface px-7 py-10 text-center">
      <p className="nom text-[23px]">{titre}</p>
      <p className="mx-auto mt-3 max-w-[28ch] text-[14px] leading-relaxed text-texte-2">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Interrupteur : un réglage qui s'allume ou se coupe. */
export function Interrupteur({ actif, onChange, libelle }: { actif: boolean; onChange: (v: boolean) => void; libelle: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={libelle}
      onClick={() => onChange(!actif)}
      className={`presse relative inline-flex h-[31px] w-[52px] shrink-0 items-center rounded-full transition-colors duration-200 ${actif ? "bg-accent" : "bg-surface-2 shadow-[inset_0_0_0_1px_var(--trait-fort)]"}`}
    >
      <span
        aria-hidden
        className={`absolute left-[3px] size-[25px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.35)] transition-transform duration-200 ease-souple ${actif ? "translate-x-[21px]" : ""}`}
      />
    </button>
  );
}

/** Compteur à deux boutons : une valeur entière qu'on monte ou descend d'un cran. */
export function Compteur({
  valeur,
  onChange,
  min,
  max,
  pas = 1,
  libelle,
  children,
}: {
  valeur: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  pas?: number;
  libelle: string;
  children: ReactNode;
}) {
  const bouton = "presse inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[20px] font-semibold disabled:opacity-35";
  return (
    <div className="flex items-center justify-between gap-3" role="group" aria-label={libelle}>
      <button type="button" aria-label="Moins" disabled={valeur - pas < min} onClick={() => onChange(valeur - pas)} className={bouton}>
        −
      </button>
      <p className="nom text-[22px] tabular-nums" aria-live="polite">
        {children}
      </p>
      <button type="button" aria-label="Plus" disabled={valeur + pas > max} onClick={() => onChange(valeur + pas)} className={bouton}>
        +
      </button>
    </div>
  );
}

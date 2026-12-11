import type { CSSProperties, ReactNode } from "react";
import { groupeDe } from "../domaine/familles";

export function PastilleFamille({ idParfum, className = "" }: { idParfum: string; className?: string }) {
  const g = groupeDe(idParfum);
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: g.couleur }} />
      {g.libelle}
    </span>
  );
}

type Ton = "neutre" | "accent" | "plein" | "bon" | "mauvais" | "pointille";

const TONS: Record<Ton, string> = {
  neutre: "border border-trait text-texte-2",
  accent: "bg-accent/15 text-accent-fort",
  plein: "bg-accent text-sur-accent",
  bon: "bg-bon/15 text-bon",
  mauvais: "bg-mauvais/15 text-mauvais",
  pointille: "border border-dashed border-sourdine/70 text-texte-2",
};

export function Badge({ ton = "neutre", children, className = "" }: { ton?: Ton; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold tracking-wide whitespace-nowrap ${TONS[ton]} ${className}`}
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
}: {
  actif: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors ${
        actif ? "border-accent bg-accent text-sur-accent" : "border-trait bg-surface text-texte-2 active:bg-surface-2"
      } ${className}`}
    >
      {children}
    </button>
  );
}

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
  return (
    <div role="radiogroup" aria-label={libelle} className="flex rounded-full border border-trait bg-surface p-1">
      {options.map((o) => {
        const actif = o.valeur === valeur;
        return (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={actif}
            onClick={() => onChange(o.valeur)}
            className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[14px] font-medium transition-colors ${
              actif ? "bg-surface-2 text-texte shadow-[inset_0_0_0_1px_var(--trait)]" : "text-sourdine"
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
export function Anneau({ valeur, taille = 54 }: { valeur: number; taille?: number }) {
  const r = 21;
  const tour = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: taille, height: taille }} aria-label={`Adéquation ${valeur} %`}>
      <svg viewBox="0 0 50 50" className="size-full -rotate-90">
        <circle cx="25" cy="25" r={r} fill="none" stroke="var(--trait)" strokeWidth="3.2" />
        <circle
          cx="25"
          cy="25"
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={`${(valeur / 100) * tour} ${tour}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[14px] font-semibold tabular-nums">
        {valeur}
        <span className="ml-px text-[9px] font-medium text-sourdine">%</span>
      </span>
    </div>
  );
}

/** Les trois natures d'information de la fiche, traitées différemment à l'œil. */
export type Nature = "source" | "reco" | "peau";

const NATURES: Record<Nature, { etiquette: string; ton: Ton; carte: string }> = {
  source: { etiquette: "Fait sourcé", ton: "neutre", carte: "border border-trait bg-surface" },
  reco: { etiquette: "Recommandation", ton: "pointille", carte: "border border-dashed border-sourdine/60" },
  peau: { etiquette: "Ma peau", ton: "plein", carte: "border-l-2 border-accent bg-accent/10" },
};

export function EtiquetteNature({ nature }: { nature: Nature }) {
  const n = NATURES[nature];
  return <Badge ton={n.ton}>{n.etiquette}</Badge>;
}

export function Section({
  titre,
  nature,
  children,
  sansCarte = false,
}: {
  titre: string;
  nature?: Nature;
  children: ReactNode;
  sansCarte?: boolean;
}) {
  return (
    <section className="mt-9">
      <header className="mb-3 flex items-center justify-between gap-3">
        <h2 className="nom text-[25px]">{titre}</h2>
        {nature && <EtiquetteNature nature={nature} />}
      </header>
      {sansCarte ? children : <div className={`rounded-2xl p-4 ${nature ? NATURES[nature].carte : "border border-trait bg-surface"}`}>{children}</div>}
    </section>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-[12px] leading-snug text-sourdine">{children}</p>;
}

export function NonRenseigne({ children = "non renseigné" }: { children?: ReactNode }) {
  return <span className="text-sourdine italic">{children}</span>;
}

/** Barre remplie de gauche à droite, de 0 à 1. */
export function Barre({ part, couleur = "var(--accent)", className = "" }: { part: number; couleur?: string; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-trait ${className}`}>
      <div
        className="remplit h-full rounded-full"
        style={{ width: `${Math.max(0, Math.min(1, part)) * 100}%`, background: couleur } as CSSProperties}
      />
    </div>
  );
}

export function Titre({ children, sous }: { children: ReactNode; sous?: ReactNode }) {
  return (
    <header className="px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
      <h1 className="nom text-[38px]">{children}</h1>
      {sous && <p className="mt-1 text-[13px] text-sourdine">{sous}</p>}
    </header>
  );
}

import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement> & { taille?: number };

function Icone({ taille = 22, children, ...reste }: Props & { children: ReactNode }) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...reste}
    >
      {children}
    </svg>
  );
}

export const IcSoleil = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="3.8" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
  </Icone>
);
export const IcFlacon = (p: Props) => (
  <Icone {...p}>
    <path d="M10 3h4v3.2h-4z" />
    <path d="M8.2 10.2c0-1.7 1-2.6 1.8-4h4c.8 1.4 1.8 2.3 1.8 4V19a2 2 0 0 1-2 2h-3.6a2 2 0 0 1-2-2z" />
    <path d="M8.2 13.5h7.6" />
  </Icone>
);
export const IcLayering = (p: Props) => (
  <Icone {...p}>
    <circle cx="9" cy="12" r="5.6" />
    <circle cx="15" cy="12" r="5.6" />
  </Icone>
);
export const IcJournal = (p: Props) => (
  <Icone {...p}>
    <path d="M7 3.8h10a1.2 1.2 0 0 1 1.2 1.2v15.2H7.4A2.4 2.4 0 0 1 5 17.8V5.8a2 2 0 0 1 2-2z" />
    <path d="M5 17.8a2.4 2.4 0 0 1 2.4-2.4h10.8M9.2 8h5.2" />
  </Icone>
);
export const IcPlus3 = (p: Props) => (
  <Icone {...p}>
    <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
  </Icone>
);
export const IcGauche = (p: Props) => (
  <Icone {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icone>
);
export const IcDroite = (p: Props) => (
  <Icone {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icone>
);
export const IcActualiser = (p: Props) => (
  <Icone {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.8 4.2v4.4h-4.4" />
  </Icone>
);
export const IcRecherche = (p: Props) => (
  <Icone {...p}>
    <circle cx="11" cy="11" r="6.3" />
    <path d="M20 20l-4.3-4.3" />
  </Icone>
);
export const IcCoeur = ({ plein, ...p }: Props & { plein?: boolean }) => (
  <Icone {...p} fill={plein ? "currentColor" : "none"}>
    <path d="M12 20s-7.2-4.5-7.2-10.1A4.1 4.1 0 0 1 12 7.3a4.1 4.1 0 0 1 7.2 2.6C19.2 15.5 12 20 12 20z" />
  </Icone>
);
export const IcGoutte = (p: Props) => (
  <Icone {...p}>
    <path d="M12 3.6s6 6.1 6 10.4a6 6 0 0 1-12 0c0-4.3 6-10.4 6-10.4z" />
  </Icone>
);
export const IcVent = (p: Props) => (
  <Icone {...p}>
    <path d="M3 9.2h10.2a2.8 2.8 0 1 0-2.8-2.8M3 14.2h15a2.8 2.8 0 1 1-2.8 2.8M3 11.7h5.5" />
  </Icone>
);
export const IcFlocon = (p: Props) => (
  <Icone {...p}>
    <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.8 4.6L12 6.6l2.2-2M9.8 19.4l2.2-2 2.2 2" />
  </Icone>
);
export const IcCoche = (p: Props) => (
  <Icone {...p}>
    <path d="M5 12.6l4.4 4.4L19 7.4" />
  </Icone>
);
export const IcCroix = (p: Props) => (
  <Icone {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icone>
);
export const IcPlus = (p: Props) => (
  <Icone {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icone>
);
export const IcMoins = (p: Props) => (
  <Icone {...p}>
    <path d="M5 12h14" />
  </Icone>
);
export const IcLieu = (p: Props) => (
  <Icone {...p}>
    <path d="M12 21s-6.4-5.6-6.4-10.9a6.4 6.4 0 0 1 12.8 0C18.4 15.4 12 21 12 21z" />
    <circle cx="12" cy="10" r="2.3" />
  </Icone>
);
export const IcExterne = (p: Props) => (
  <Icone {...p}>
    <path d="M14 5h5v5M19 5l-8 8M11 7H6.5v10.5H17V13" />
  </Icone>
);
export const IcHorsLigne = (p: Props) => (
  <Icone {...p}>
    <path d="M4 4l16 16M8.6 13.4a5 5 0 0 1 2-1.2M5.4 10.3A9.5 9.5 0 0 1 8 8.6M11.2 7.6a9.6 9.6 0 0 1 7.6 2.7M14.6 12.6c.3.2.6.5.9.8" />
    <circle cx="12" cy="17.4" r="0.9" fill="currentColor" />
  </Icone>
);
export const IcInfo = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 11v5M12 7.8v.2" />
  </Icone>
);
export const IcLune = (p: Props) => (
  <Icone {...p}>
    <path d="M19.6 14.2A8 8 0 1 1 9.8 4.4a6.4 6.4 0 0 0 9.8 9.8z" />
  </Icone>
);
export const IcBas = (p: Props) => (
  <Icone {...p}>
    <path d="M5.5 9l6.5 6.5L18.5 9" />
  </Icone>
);
export const IcAppareil = (p: Props) => (
  <Icone {...p}>
    <path d="M4.6 8.2h2.6l1.5-2.4h6.6l1.5 2.4h2.6a1.6 1.6 0 0 1 1.6 1.6v7.6a1.6 1.6 0 0 1-1.6 1.6H4.6A1.6 1.6 0 0 1 3 17.4V9.8a1.6 1.6 0 0 1 1.6-1.6z" />
    <circle cx="12" cy="13.3" r="3.3" />
  </Icone>
);
export const IcCurseurs = (p: Props) => (
  <Icone {...p}>
    <path d="M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9" />
    <circle cx="15.2" cy="7.5" r="2.2" />
    <circle cx="8.8" cy="16.5" r="2.2" />
  </Icone>
);
export const IcSablier = (p: Props) => (
  <Icone {...p}>
    <path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.6 8 4.9 8 8.5s-8 3.9-8 8.5M16 3.5c0 4.6-8 4.9-8 8.5s8 3.9 8 8.5" />
  </Icone>
);
export const IcOnde = (p: Props) => (
  <Icone {...p}>
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    <path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.4 5.4a9.3 9.3 0 0 0 0 13.2M18.6 5.4a9.3 9.3 0 0 1 0 13.2" />
  </Icone>
);

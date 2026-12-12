import { useId, type CSSProperties } from "react";
import { groupeDe } from "../domaine/familles";
import type { Parfum } from "../domaine/schema";
import visuels from "../domaine/visuels.json";
import { photosPerso } from "../etat/photos";
import { useStock } from "../etat/stock";

const PRESENTES = new Set(__IMAGES__);
/** Registre écrit par `npm run images` : provenance et nature du fond de chaque visuel. */
const REGISTRE = visuels as Record<string, { fond: "blanc" | "photo" } | undefined>;

/** Le visuel officiel du flacon est-il en place ? (Ma photo, elle, se lit dans `photosPerso`.) */
export function aUnePhoto(p: Parfum): boolean {
  return PRESENTES.has(p.id);
}

/** Initiales de la marque, gravées sur le visuel de remplacement. */
export function initiales(marque: string): string {
  const nette = marque.replace(/\(.*?\)/g, "").trim();
  if (nette.length <= 4) return nette.toUpperCase();
  const mots = nette.split(/[\s'’-]+/).filter(Boolean);
  // Un sigle déjà présent dans le nom (« HSA Perfumes ») est repris tel quel.
  const sigle = mots.find((m) => m.length >= 2 && m.length <= 4 && m === m.toUpperCase() && /^[A-ZÀ-Ý]+$/.test(m));
  if (sigle) return sigle;
  const lettres = mots.filter((m) => /^[A-ZÀ-Ý]/.test(m)).map((m) => m[0]);
  return (lettres.length ? lettres : [nette[0] ?? "?"]).slice(0, 3).join("");
}

/** Mélange une couleur #rrggbb avec du blanc (t > 0) ou du noir (t < 0). */
function nuance(hex: string, t: number): string {
  const vers = t > 0 ? 255 : 0;
  const part = Math.abs(t);
  const canal = (i: number) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part) + vers * part);
  return `rgb(${canal(1)} ${canal(3)} ${canal(5)})`;
}

type Forme = "carre" | "epaule" | "colonne" | "huile";
const FORMES_SPRAY: Forme[] = ["carre", "epaule", "colonne"];

/** La forme du flacon de remplacement : toujours la même pour un parfum donné. */
function formeDe(p: Parfum): Forme {
  if (p.format === "huile") return "huile";
  let h = 0;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return FORMES_SPRAY[h % FORMES_SPRAY.length]!;
}

/**
 * Flacon de verre dessiné, en attendant la vraie photo : le jus prend la couleur de la
 * famille, l'étiquette porte les initiales de la marque. Ce n'est pas le flacon réel.
 */
function Remplacement({ parfum, couleur }: { parfum: Parfum; couleur: string }) {
  const cle = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sigle = initiales(parfum.marque);
  const forme = formeDe(parfum);
  const corps =
    forme === "carre" ? (
      <>
        <rect x="76" y="14" width="48" height="50" rx="4" fill={`url(#b${cle})`} />
        <rect x="84" y="64" width="32" height="9" rx="1.5" fill={`url(#o${cle})`} />
        <rect x="42" y="73" width="116" height="170" rx="16" fill={`url(#v${cle})`} stroke="rgb(255 255 255 / 0.42)" strokeWidth="1.2" />
        <rect x="50" y="98" width="100" height="137" rx="10" fill={`url(#j${cle})`} />
        <rect x="56" y="86" width="6" height="146" rx="3" fill="rgb(255 255 255 / 0.34)" />
        <rect x="141" y="92" width="3" height="136" rx="1.5" fill="rgb(255 255 255 / 0.16)" />
      </>
    ) : forme === "epaule" ? (
      <>
        <rect x="79" y="10" width="42" height="46" rx="20" fill={`url(#o${cle})`} />
        <rect x="88" y="56" width="24" height="11" rx="1.5" fill={`url(#b${cle})`} />
        <path d="M100 67c-38 0-60 30-60 64v88q0 25 26 25h68q26 0 26-25v-88c0-34-22-64-60-64z" fill={`url(#v${cle})`} stroke="rgb(255 255 255 / 0.42)" strokeWidth="1.2" />
        <path d="M100 88c-31 0-50 23-50 50v80q0 18 18 18h64q18 0 18-18v-80c0-27-19-50-50-50z" fill={`url(#j${cle})`} />
        <path d="M57 134v82" stroke="rgb(255 255 255 / 0.34)" strokeWidth="5.5" strokeLinecap="round" />
        <path d="M143 140v74" stroke="rgb(255 255 255 / 0.16)" strokeWidth="3" strokeLinecap="round" />
      </>
    ) : forme === "colonne" ? (
      <>
        <rect x="80" y="8" width="40" height="64" rx="5" fill={`url(#b${cle})`} />
        <rect x="86" y="72" width="28" height="8" rx="1.5" fill={`url(#o${cle})`} />
        <rect x="56" y="80" width="88" height="166" rx="11" fill={`url(#v${cle})`} stroke="rgb(255 255 255 / 0.42)" strokeWidth="1.2" />
        <rect x="63" y="102" width="74" height="137" rx="7" fill={`url(#j${cle})`} />
        <rect x="68" y="92" width="5.5" height="142" rx="2.75" fill="rgb(255 255 255 / 0.34)" />
        <rect x="129" y="98" width="3" height="132" rx="1.5" fill="rgb(255 255 255 / 0.16)" />
      </>
    ) : (
      <>
        <rect x="82" y="20" width="36" height="70" rx="6" fill={`url(#b${cle})`} />
        <rect x="82" y="84" width="36" height="8" rx="1.5" fill={`url(#o${cle})`} />
        <rect x="74" y="92" width="52" height="152" rx="15" fill={`url(#v${cle})`} stroke="rgb(255 255 255 / 0.42)" strokeWidth="1.2" />
        <rect x="81" y="110" width="38" height="127" rx="10" fill={`url(#j${cle})`} />
        <rect x="85" y="104" width="4.5" height="128" rx="2.25" fill="rgb(255 255 255 / 0.36)" />
      </>
    );
  const etiquette =
    forme === "epaule" ? (
      <>
        <circle cx="100" cy="170" r="30" fill="#f6efe2" opacity="0.95" />
        <circle cx="100" cy="170" r="26.5" fill="none" stroke="#1d1711" strokeOpacity="0.28" strokeWidth="0.7" />
      </>
    ) : forme === "huile" ? (
      <rect x="83" y="150" width="34" height="42" rx="2" fill="#f6efe2" opacity="0.95" />
    ) : (
      <>
        <rect x={forme === "colonne" ? 74 : 69} y="134" width={forme === "colonne" ? 52 : 62} height="66" rx="2" fill="#f6efe2" opacity="0.95" />
        <rect x={forme === "colonne" ? 77.5 : 72.5} y="137.5" width={forme === "colonne" ? 45 : 55} height="59" fill="none" stroke="#1d1711" strokeOpacity="0.28" strokeWidth="0.7" />
      </>
    );
  const corpsDuTexte = forme === "huile" ? (sigle.length > 2 ? 10 : 13) : forme === "colonne" ? (sigle.length > 2 ? 15 : 21) : sigle.length > 2 ? 17 : 23;
  return (
    <svg viewBox="0 0 200 260" role="img" aria-label={`Visuel de remplacement : ${parfum.nom}`}>
      <defs>
        <linearGradient id={`v${cle}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.72" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id={`j${cle}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={nuance(couleur, 0.28)} stopOpacity="0.92" />
          <stop offset="0.55" stopColor={couleur} stopOpacity="0.95" />
          <stop offset="1" stopColor={nuance(couleur, -0.42)} stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id={`b${cle}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#5a4f45" />
          <stop offset="0.22" stopColor="#1c1713" />
          <stop offset="0.62" stopColor="#0f0c0a" />
          <stop offset="1" stopColor="#473d34" />
        </linearGradient>
        <linearGradient id={`o${cle}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#f6e3bb" />
          <stop offset="0.3" stopColor="#c19f63" />
          <stop offset="0.7" stopColor="#806539" />
          <stop offset="1" stopColor="#e2c890" />
        </linearGradient>
      </defs>
      {corps}
      {etiquette}
      <text
        x="100"
        y={forme === "huile" ? 176 : forme === "epaule" ? 179 : 176}
        textAnchor="middle"
        fontSize={corpsDuTexte}
        fontWeight="700"
        letterSpacing="-0.6"
        style={{ fontFamily: "var(--font-sans)" }}
        fill="#1d1711"
      >
        {sigle}
      </text>
    </svg>
  );
}

interface Props {
  parfum: Parfum;
  className?: string;
  /** Charge l'image tout de suite (haut de page) plutôt qu'à l'approche. */
  prioritaire?: boolean;
  /** Petit format (listes, layering). */
  vignette?: boolean;
  /** Sans liseré : la scène se fond dans la page (haut de fiche). */
  nue?: boolean;
  /** Le flacon flotte doucement (une seule scène par écran). */
  flotte?: boolean;
}

/**
 * Le flacon sur sa scène : un halo dans la couleur de sa grande famille.
 * Ordre de priorité : ma photo, le visuel officiel (détouré, ou plein cadre pour une photo
 * d'ambiance), le flacon dessiné de remplacement.
 */
export function Flacon({ parfum, className = "", prioritaire = false, vignette = false, nue = false, flotte = false }: Props) {
  const groupe = groupeDe(parfum.id);
  const maPhoto = useStock(photosPerso)[parfum.id];
  const pleinCadre = REGISTRE[parfum.id]?.fond === "photo";
  return (
    <div
      className={`scene ${vignette ? "scene-vignette" : ""} ${nue ? "scene-nue" : ""} ${className}`}
      style={{ "--fam": groupe.couleur } as CSSProperties}
    >
      {maPhoto ? (
        <img src={maPhoto} alt={`Ma photo de ${parfum.nom}`} className="plein-cadre" decoding="async" />
      ) : aUnePhoto(parfum) ? (
        <img
          src={`${import.meta.env.BASE_URL}${parfum.image.fichier}`}
          alt={`Flacon ${parfum.nom}`}
          className={pleinCadre ? "plein-cadre" : `detoure ${flotte ? "flotte" : ""}`}
          loading={prioritaire ? "eager" : "lazy"}
          decoding="async"
        />
      ) : (
        <Remplacement parfum={parfum} couleur={groupe.couleur} />
      )}
    </div>
  );
}

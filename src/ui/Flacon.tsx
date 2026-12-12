import type { CSSProperties } from "react";
import { groupeDe } from "../domaine/familles";
import type { Parfum } from "../domaine/schema";
import visuels from "../domaine/visuels.json";

const PRESENTES = new Set(__IMAGES__);
/** Registre écrit par `npm run images` : provenance et nature du fond de chaque visuel. */
const REGISTRE = visuels as Record<string, { fond: "blanc" | "photo" } | undefined>;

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

/** Silhouette de flacon dans la couleur de la famille, en attendant la vraie photo. */
function Silhouette({ parfum, couleur }: { parfum: Parfum; couleur: string }) {
  const sigle = initiales(parfum.marque);
  if (parfum.format === "huile") {
    return (
      <svg viewBox="0 0 120 160" role="img" aria-label={`Visuel de remplacement : ${parfum.nom}`}>
        <rect x="51" y="20" width="18" height="34" rx="3" fill="#2b2119" />
        <rect x="54" y="54" width="12" height="5" fill="#b8a488" />
        <rect x="44" y="59" width="32" height="86" rx="10" fill="rgb(255 255 255 / 0.6)" stroke="rgb(70 48 26 / 0.22)" />
        <rect x="48" y="74" width="24" height="67" rx="7" fill={couleur} opacity="0.62" />
        <rect x="49.5" y="64" width="3.5" height="70" rx="1.75" fill="#fff" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 160" role="img" aria-label={`Visuel de remplacement : ${parfum.nom}`}>
      <rect x="47" y="17" width="26" height="25" rx="3.5" fill="#2b2119" />
      <rect x="53" y="42" width="14" height="7" fill="#b8a488" />
      <rect x="27" y="49" width="66" height="96" rx="13" fill="rgb(255 255 255 / 0.6)" stroke="rgb(70 48 26 / 0.22)" />
      <rect x="32.5" y="66" width="55" height="74" rx="9" fill={couleur} opacity="0.6" />
      <rect x="35" y="56" width="4.5" height="80" rx="2.25" fill="#fff" opacity="0.7" />
      <text
        x="61"
        y="110"
        textAnchor="middle"
        fontFamily="Cormorant Garamond, Georgia, serif"
        fontWeight="600"
        fontSize={sigle.length > 2 ? 17 : 21}
        letterSpacing="1"
        fill="#2b2119"
        opacity="0.82"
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
}

/** Le flacon dans son écrin, teinté par la couleur de sa grande famille. */
export function Flacon({ parfum, className = "", prioritaire = false }: Props) {
  const groupe = groupeDe(parfum.id);
  // Un packshot sur fond blanc se fond dans l'écrin ; une photo d'ambiance s'affiche plein cadre.
  const pleinCadre = aUnePhoto(parfum) && REGISTRE[parfum.id]?.fond === "photo";
  return (
    <div className={`ecrin ${pleinCadre ? "ecrin-photo" : ""} ${className}`} style={{ "--fam": groupe.couleur } as CSSProperties}>
      {aUnePhoto(parfum) ? (
        <img
          src={`${import.meta.env.BASE_URL}${parfum.image.fichier}`}
          alt={`Flacon ${parfum.nom}`}
          loading={prioritaire ? "eager" : "lazy"}
          decoding="async"
        />
      ) : (
        <Silhouette parfum={parfum} couleur={groupe.couleur} />
      )}
    </div>
  );
}

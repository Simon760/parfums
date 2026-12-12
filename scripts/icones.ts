/**
 * Génère les icônes de l'app (écran d'accueil iPhone, manifeste) à partir d'un dessin vectoriel.
 * À relancer seulement si le dessin change : `npm run icones`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DOSSIER = resolve(dirname(fileURLToPath(import.meta.url)), "../public/icons");

/**
 * Le flacon de verre de l'app (le même dessin que le visuel de remplacement), sur son halo d'ambre.
 * `marge` : part du côté laissée vide autour du flacon (les icônes « masquables » en demandent plus).
 */
function dessin(marge: number, arrondi: boolean): string {
  const e = 1 - 2 * marge;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="halo" cx="50%" cy="56%" r="50%">
      <stop offset="0" stop-color="#e3aa6b" stop-opacity="0.5"/>
      <stop offset="0.6" stop-color="#e3aa6b" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#e3aa6b" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="verre" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="0.36"/>
      <stop offset="0.3" stop-color="#fff" stop-opacity="0.1"/>
      <stop offset="0.72" stop-color="#fff" stop-opacity="0.06"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0.26"/>
    </linearGradient>
    <linearGradient id="jus" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#f7dcb1"/>
      <stop offset="0.5" stop-color="#e3aa6b"/>
      <stop offset="1" stop-color="#8c5626"/>
    </linearGradient>
    <linearGradient id="or" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#f6e3bb"/>
      <stop offset="0.3" stop-color="#c19f63"/>
      <stop offset="0.7" stop-color="#806539"/>
      <stop offset="1" stop-color="#e2c890"/>
    </linearGradient>
    <linearGradient id="bague" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#5a4f45"/>
      <stop offset="0.3" stop-color="#1c1713"/>
      <stop offset="1" stop-color="#473d34"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${arrondi ? 116 : 0}" fill="#0b0a09"/>
  <rect width="512" height="512" rx="${arrondi ? 116 : 0}" fill="url(#halo)"/>
  <g transform="translate(256 256) scale(${e}) translate(-256 -256)">
    <g transform="translate(66 6) scale(1.9)">
      <rect x="79" y="10" width="42" height="46" rx="20" fill="url(#or)"/>
      <rect x="88" y="56" width="24" height="11" rx="1.5" fill="url(#bague)"/>
      <path d="M100 67c-38 0-60 30-60 64v88q0 25 26 25h68q26 0 26-25v-88c0-34-22-64-60-64z" fill="url(#verre)" stroke="#fff" stroke-opacity="0.5" stroke-width="1.4"/>
      <path d="M100 88c-31 0-50 23-50 50v80q0 18 18 18h64q18 0 18-18v-80c0-27-19-50-50-50z" fill="url(#jus)"/>
      <path d="M57 134v82" stroke="#fff" stroke-opacity="0.42" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M143 140v74" stroke="#fff" stroke-opacity="0.18" stroke-width="3" stroke-linecap="round"/>
      <circle cx="100" cy="170" r="29" fill="#f7f1e8"/>
      <circle cx="100" cy="170" r="24.5" fill="none" stroke="#1d1711" stroke-opacity="0.3" stroke-width="0.9"/>
      <circle cx="100" cy="170" r="9.5" fill="none" stroke="#1d1711" stroke-opacity="0.82" stroke-width="2.6"/>
    </g>
  </g>
</svg>`;
}

await mkdir(DOSSIER, { recursive: true });
await writeFile(resolve(DOSSIER, "icone.svg"), dessin(0.12, true));

const sorties: { fichier: string; cote: number; marge: number; arrondi: boolean }[] = [
  { fichier: "icone-192.png", cote: 192, marge: 0.12, arrondi: true },
  { fichier: "icone-512.png", cote: 512, marge: 0.12, arrondi: true },
  { fichier: "icone-masque-512.png", cote: 512, marge: 0.2, arrondi: false },
  // iOS arrondit lui-même l'icône et n'aime pas la transparence : fond plein, sans coins.
  { fichier: "apple-touch-icon.png", cote: 180, marge: 0.14, arrondi: false },
];

for (const s of sorties) {
  await sharp(Buffer.from(dessin(s.marge, s.arrondi)), { density: 300 })
    .resize(s.cote, s.cote)
    .png()
    .toFile(resolve(DOSSIER, s.fichier));
  console.log(`✓ ${s.fichier}`);
}

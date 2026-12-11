/**
 * Génère les icônes de l'app (écran d'accueil iPhone, manifeste) à partir d'un dessin vectoriel.
 * À relancer seulement si le dessin change : `npm run icones`.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const DOSSIER = resolve(dirname(fileURLToPath(import.meta.url)), "../public/icons");

/** `marge` : part du côté laissée vide autour du flacon (les icônes « masquables » en demandent plus). */
function dessin(marge: number, arrondi: boolean): string {
  const e = 1 - 2 * marge;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="fond" cx="50%" cy="22%" r="85%">
      <stop offset="0" stop-color="#3a2618"/>
      <stop offset="0.55" stop-color="#1c1410"/>
      <stop offset="1" stop-color="#120e0b"/>
    </radialGradient>
    <linearGradient id="jus" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f0bd8e"/>
      <stop offset="1" stop-color="#c47a45"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${arrondi ? 112 : 0}" fill="url(#fond)"/>
  <g transform="translate(256 256) scale(${e}) translate(-256 -256)">
    <rect x="216" y="58" width="80" height="74" rx="12" fill="#f3eadb"/>
    <rect x="232" y="132" width="48" height="26" fill="#b98a5e"/>
    <rect x="140" y="158" width="232" height="300" rx="44" fill="none" stroke="#f3eadb" stroke-width="14"/>
    <rect x="166" y="236" width="180" height="196" rx="24" fill="url(#jus)"/>
    <rect x="178" y="190" width="12" height="226" rx="6" fill="#fff" opacity="0.5"/>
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

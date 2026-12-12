/**
 * Détourage d'un packshot sur fond blanc : le fond devient transparent, les ombres douces
 * deviennent des ombres translucides, le flacon reste intact. Sans réseau : testable.
 *
 * Principe : on part des bords de l'image et on avance de proche en proche dans le fond.
 * Un pixel appartient au fond s'il est presque blanc, ou s'il est gris neutre et prolonge
 * en douceur un pixel du fond (dégradé d'une ombre). Un contour net arrête la progression.
 */

const BLANC = 236;
const GRIS_MIN = 178;
const NEUTRE = 14;
const PAS_MAX = 5;

export interface ImageBrute {
  /** Pixels RGB, sans transparence. */
  donnees: Uint8Array | Buffer;
  largeur: number;
  hauteur: number;
}

/** Renvoie les pixels RGBA détourés. */
export function detourer({ donnees, largeur: L, hauteur: H }: ImageBrute): Uint8Array {
  const n = L * H;
  const mini = new Uint8Array(n);
  const neutre = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const r = donnees[p * 3]!;
    const g = donnees[p * 3 + 1]!;
    const b = donnees[p * 3 + 2]!;
    const m = Math.min(r, g, b);
    mini[p] = m;
    neutre[p] = Math.max(r, g, b) - m <= NEUTRE ? 1 : 0;
  }

  const fond = new Uint8Array(n);
  const pile = new Int32Array(n);
  let haut = 0;
  const amorcer = (p: number): void => {
    if (!fond[p] && mini[p]! >= BLANC) {
      fond[p] = 1;
      pile[haut++] = p;
    }
  };
  for (let x = 0; x < L; x++) {
    amorcer(x);
    amorcer((H - 1) * L + x);
  }
  for (let y = 0; y < H; y++) {
    amorcer(y * L);
    amorcer(y * L + L - 1);
  }
  while (haut > 0) {
    const p = pile[--haut]!;
    const x = p % L;
    const voisins = [x > 0 ? p - 1 : -1, x < L - 1 ? p + 1 : -1, p - L, p + L];
    for (const q of voisins) {
      if (q < 0 || q >= n || fond[q]) continue;
      const clair = mini[q]! >= BLANC;
      const ombre = neutre[q] === 1 && mini[q]! >= GRIS_MIN && Math.abs(mini[q]! - mini[p]!) <= PAS_MAX;
      if (clair || ombre) {
        fond[q] = 1;
        pile[haut++] = q;
      }
    }
  }

  const sortie = new Uint8Array(n * 4);
  /** Retire le blanc d'un pixel : ce qui reste est sa couleur propre et son opacité. */
  const sansBlanc = (p: number): void => {
    const r = donnees[p * 3]!;
    const g = donnees[p * 3 + 1]!;
    const b = donnees[p * 3 + 2]!;
    const a = (255 - Math.min(r, g, b)) / 255;
    if (a <= 0.004) return;
    sortie[p * 4] = Math.max(0, Math.round((r - 255 * (1 - a)) / a));
    sortie[p * 4 + 1] = Math.max(0, Math.round((g - 255 * (1 - a)) / a));
    sortie[p * 4 + 2] = Math.max(0, Math.round((b - 255 * (1 - a)) / a));
    sortie[p * 4 + 3] = Math.round(a * 255);
  };
  for (let p = 0; p < n; p++) {
    if (fond[p]) {
      sansBlanc(p);
      continue;
    }
    const x = p % L;
    const auBord =
      (x > 0 && fond[p - 1]) || (x < L - 1 && fond[p + 1]) || (p >= L && fond[p - L]) || (p < n - L && fond[p + L]);
    if (auBord) {
      // Le pixel de contour mêle flacon et fond : on lui retire sa part de blanc.
      sansBlanc(p);
    } else {
      sortie[p * 4] = donnees[p * 3]!;
      sortie[p * 4 + 1] = donnees[p * 3 + 1]!;
      sortie[p * 4 + 2] = donnees[p * 3 + 2]!;
      sortie[p * 4 + 3] = 255;
    }
  }
  return sortie;
}

import { describe, expect, it } from "vitest";
import { detourer } from "../scripts/detourage";

/** Image RVB unie, avec un rectangle d'une autre couleur. */
function image(largeur: number, hauteur: number, fond: [number, number, number], objets: { x0: number; y0: number; x1: number; y1: number; couleur: [number, number, number] }[]) {
  const donnees = new Uint8Array(largeur * hauteur * 3);
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const objet = objets.find((o) => x >= o.x0 && x < o.x1 && y >= o.y0 && y < o.y1);
      donnees.set(objet?.couleur ?? fond, (y * largeur + x) * 3);
    }
  }
  return { donnees, largeur, hauteur };
}

const alpha = (rgba: Uint8Array, largeur: number, x: number, y: number) => rgba[(y * largeur + x) * 4 + 3]!;

describe("détourage d'un packshot sur fond blanc", () => {
  it("rend le fond transparent et garde le flacon opaque", () => {
    const img = image(40, 40, [255, 255, 255], [{ x0: 12, y0: 8, x1: 28, y1: 34, couleur: [120, 40, 30] }]);
    const rgba = detourer(img);
    expect(alpha(rgba, 40, 0, 0)).toBe(0);
    expect(alpha(rgba, 40, 39, 39)).toBe(0);
    expect(alpha(rgba, 40, 20, 20)).toBe(255);
  });

  it("ne vide pas une étiquette blanche enfermée dans le flacon", () => {
    const img = image(
      40,
      40,
      [255, 255, 255],
      [
        { x0: 10, y0: 6, x1: 30, y1: 36, couleur: [30, 30, 40] },
        { x0: 16, y0: 16, x1: 24, y1: 26, couleur: [255, 255, 255] },
      ],
    );
    const rgba = detourer(img);
    expect(alpha(rgba, 40, 20, 20)).toBe(255);
    expect(alpha(rgba, 40, 2, 20)).toBe(0);
  });

  it("efface l'ombre grise portée qui touche le fond", () => {
    // Un dégradé doux du blanc vers le gris clair, collé au bord : c'est une ombre, pas le flacon.
    const img = image(40, 40, [255, 255, 255], [{ x0: 12, y0: 4, x1: 28, y1: 30, couleur: [20, 60, 50] }]);
    for (let y = 30; y < 36; y++) {
      for (let x = 10; x < 30; x++) {
        const gris = 250 - (35 - y) * 4;
        img.donnees.set([gris, gris, gris], (y * 40 + x) * 3);
      }
    }
    const rgba = detourer(img);
    expect(alpha(rgba, 40, 20, 34)).toBeLessThan(40);
    expect(alpha(rgba, 40, 20, 15)).toBe(255);
  });
});

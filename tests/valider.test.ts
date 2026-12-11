import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { puissanceAttendue, validerCatalogue } from "../src/domaine/controles";

const lire = () => JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"));

/** Copie de la base livrée, cassée par `casser`, puis validée. */
function erreursApres(casser: (db: any) => void): string[] {
  const db = lire();
  casser(db);
  return validerCatalogue(db).erreurs;
}

describe("npm run valider", () => {
  it("accepte la base livrée", () => {
    const r = validerCatalogue(lire());
    expect(r.erreurs).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it("refuse un id en double", () => {
    const e = erreursApres((db) => (db.parfums[1].id = db.parfums[0].id));
    expect(e.some((x) => x.includes("id en double"))).toBe(true);
  });

  it("refuse un layering qui cite un parfum inconnu", () => {
    const e = erreursApres((db) => (db.layerings.combos[0].dessus = "parfum-fantome"));
    expect(e.some((x) => x.includes("dessus inconnu"))).toBe(true);
  });

  it("refuse une valeur hors échelle", () => {
    expect(erreursApres((db) => db.parfums[0].usage.saisons.push("mousson")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].performance.puissance = 5)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].usage.climat.vent = "terrible")).length).toBeGreaterThan(0);
  });

  it("refuse une plage de température inversée", () => {
    const e = erreursApres((db) => (db.parfums[0].usage.temperature_ideale_c = { min: 30, max: 10 }));
    expect(e.some((x) => x.includes("plage de température inversée"))).toBe(true);
  });

  it("refuse une puissance incohérente avec la note de sillage", () => {
    const e = erreursApres((db) => (db.parfums[0].performance.puissance = 3));
    expect(e.some((x) => x.includes("incohérente avec le sillage"))).toBe(true);
  });

  it("refuse une URL qui ne commence pas par https://", () => {
    expect(erreursApres((db) => (db.parfums[0].sources[0] = "http://exemple.fr")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].image.page_reference = "www.exemple.fr")).length).toBeGreaterThan(0);
  });

  it("refuse une clé inconnue et un compte de parfums faux", () => {
    expect(erreursApres((db) => (db.parfums[0].couleur = "bleu")).length).toBeGreaterThan(0);
    const e = erreursApres((db) => (db.meta.nombre_de_parfums = 12));
    expect(e.some((x) => x.includes("nombre_de_parfums"))).toBe(true);
  });

  it("refuse un nouveau parfum sans grande famille", () => {
    const e = erreursApres((db) => {
      const copie = structuredClone(db.parfums[0]);
      copie.id = "parfum-nouveau";
      copie.image.fichier = "images/parfum-nouveau.webp";
      db.parfums.push(copie);
      db.meta.nombre_de_parfums += 1;
    });
    expect(e.some((x) => x.includes("aucune grande famille"))).toBe(true);
  });

  it("applique la règle de puissance aux bornes", () => {
    expect([6.4, 6.5, 7.4, 7.5, 8.2, 8.3].map(puissanceAttendue)).toEqual([1, 2, 2, 3, 3, 4]);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ErreurMaj, appliquerMaj } from "../scripts/maj-format";
import { validerCatalogue } from "../src/domaine/controles";

const base = () => ({
  meta: { version: "1.0.0", note: "avant" },
  echelles: { a: "x", reco: { normal: "n", rare: "r" } },
  parfums: [
    { id: "un", nom: "Un", sources: ["https://a.fr"], performance: { tenue: null, heures: { min: 1, max: 2 } }, perso: { favori: true } },
    { id: "deux", nom: "Deux", sources: [], performance: { tenue: null, heures: null }, perso: { favori: false } },
  ],
});
const maj = (contenu: object) => ({ meta: { de_version: "1.0.0", vers_version: "1.1.0" }, blocs: { meta: { definir: { version: "1.1.0" } } }, ...contenu });

function appliquee(contenu: object) {
  const r = appliquerMaj(base(), maj(contenu));
  if (r.etat !== "appliquee") throw new Error("mise à jour non appliquée");
  return r;
}

describe("npm run maj — format des mises à jour", () => {
  it("« definir » crée ou remplace une valeur par son chemin, sans toucher au reste", () => {
    const r = appliquee({ parfums: { un: { definir: { "performance.tenue": { note: 7 }, "performance.heures.max": 3, "perso.appreciation": 5 } } } });
    const un = (r.base.parfums as any[])[0];
    expect(un.performance).toEqual({ tenue: { note: 7 }, heures: { min: 1, max: 3 } });
    expect(un.perso).toEqual({ favori: true, appreciation: 5 });
    expect((r.base.parfums as any[])[1]).toEqual(base().parfums[1]);
    expect(r.changements.map((c) => `${c.chemin}:${c.nature}`)).toEqual(["performance.tenue:modifie", "performance.heures.max:modifie", "perso.appreciation:cree", "version:modifie"]);
  });

  it("une liste donnée dans « definir » remplace la liste entière", () => {
    const r = appliquee({ parfums: { un: { definir: { sources: ["https://b.fr"] } } } });
    expect((r.base.parfums as any[])[0].sources).toEqual(["https://b.fr"]);
  });

  it("« ajouter_a_la_liste » n'ajoute que ce qui manque", () => {
    const r = appliquee({ parfums: { un: { ajouter_a_la_liste: { sources: ["https://a.fr", "https://c.fr"] } } } });
    expect((r.base.parfums as any[])[0].sources).toEqual(["https://a.fr", "https://c.fr"]);
    expect(r.inchanges).toBe(1);
  });

  it("« supprimer » retire un chemin, dans un parfum comme dans un bloc", () => {
    const r = appliquee({ parfums: { un: { supprimer: ["perso.favori"] } }, blocs: { meta: { definir: { version: "1.1.0" } }, echelles: { supprimer: ["reco.rare"] } } });
    expect((r.base.parfums as any[])[0].perso).toEqual({});
    expect(r.base.echelles).toEqual({ a: "x", reco: { normal: "n" } });
  });

  it("« preferences » et « regles_reco » sont des blocs entiers : créés ou remplacés", () => {
    const r = appliquee({ blocs: { meta: { definir: { version: "1.1.0" } }, preferences: { grille: {} }, regles_reco: { version_moteur: 2 } } });
    expect(r.base.preferences).toEqual({ grille: {} });
    expect(r.base.regles_reco).toEqual({ version_moteur: 2 });
  });

  it("ne modifie jamais la base qu'on lui passe", () => {
    const avant = base();
    appliquerMaj(avant, maj({ parfums: { un: { definir: { nom: "Autre" }, supprimer: ["perso.favori"] } } }));
    expect(avant).toEqual(base());
  });

  it("déjà dans la version d'arrivée : ne fait rien", () => {
    const b = base();
    b.meta.version = "1.1.0";
    expect(appliquerMaj(b, maj({ parfums: { inconnu: { definir: { nom: "X" } } } }))).toEqual({ etat: "deja_a_jour", version: "1.1.0" });
  });

  it("s'arrête si la base n'est pas dans la version de départ", () => {
    const b = base();
    b.meta.version = "0.9.0";
    expect(() => appliquerMaj(b, maj({}))).toThrow(/part de la version 1\.0\.0/);
  });

  it("s'arrête sur un identifiant de parfum inconnu : on ne devine pas", () => {
    expect(() => appliquerMaj(base(), maj({ parfums: { trois: { definir: { nom: "Trois" } } } }))).toThrow(/Parfum inconnu.*trois/);
  });

  it("s'arrête sur un chemin qui n'existe pas", () => {
    expect(() => appliquerMaj(base(), maj({ parfums: { deux: { definir: { "performance.heures.max": 4 } } } }))).toThrow(ErreurMaj);
    expect(() => appliquerMaj(base(), maj({ parfums: { un: { definir: { "inconnu.champ": 1 } } } }))).toThrow(/n'existe pas/);
    expect(() => appliquerMaj(base(), maj({ parfums: { un: { supprimer: ["perso.absent"] } } }))).toThrow(/à supprimer/);
    expect(() => appliquerMaj(base(), maj({ parfums: { un: { ajouter_a_la_liste: { nom: ["x"] } } } }))).toThrow(/n'est pas une liste/);
    expect(() => appliquerMaj(base(), maj({ blocs: { meta: { definir: { version: "1.1.0" } }, fantome: { definir: { a: 1 } } } }))).toThrow(/n'existe pas dans la base/);
    expect(() => appliquerMaj(base(), maj({ parfums: { un: { renommer: { a: "b" } } } }))).toThrow(/opération inconnue/);
  });

  it("s'arrête si la mise à jour ne fixe pas la version d'arrivée", () => {
    expect(() => appliquerMaj(base(), { meta: { de_version: "1.0.0", vers_version: "1.1.0" }, parfums: {} })).toThrow(/meta\.version/);
  });
});

describe("mise à jour 1.3 livrée", () => {
  const fichier = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8"));
  const actuelle = JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"));

  it("la base du dépôt est en 1.3.0 : relancer la mise à jour ne fait rien", () => {
    expect(appliquerMaj(actuelle, fichier)).toEqual({ etat: "deja_a_jour", version: "1.3.0" });
  });

  it("la base du dépôt porte exactement ce que la mise à jour définit", () => {
    // On remet la base en 1.2.0 : réappliquer la mise à jour ne doit plus rien avoir à changer, sauf la version.
    const remise = structuredClone(actuelle);
    remise.meta.version = "1.2.0";
    const r = appliquerMaj(remise, fichier);
    if (r.etat !== "appliquee") throw new Error("mise à jour non appliquée");
    expect(r.changements.map((c) => `${c.ou} · ${c.chemin}`)).toEqual(["bloc meta · version"]);
    expect(r.base).toEqual(actuelle);
    expect(validerCatalogue(r.base).erreurs).toEqual([]);
  });

  it("seuls deux parfums sont touchés : Encens Cuivre et Reef 33, par une règle et un retour peau", () => {
    expect(Object.keys(fichier.parfums).sort()).toEqual(["ojar-encens-cuivre", "reef-33"]);
    for (const [id, operations] of Object.entries<Record<string, Record<string, unknown[]>>>(fichier.parfums)) {
      expect(Object.keys(operations).sort()).toEqual(["ajouter_a_la_liste", "definir"]);
      expect(Object.keys(operations.definir!)).toEqual(["perso.regles_peau"]);
      expect(Object.keys(operations.ajouter_a_la_liste!)).toEqual(["perso.retour_peau"]);
      const fiche = actuelle.parfums.find((p: { id: string }) => p.id === id);
      expect(fiche.perso.regles_peau).toEqual(operations.definir!["perso.regles_peau"]);
      // Le retour s'ajoute à ceux d'avant, mot pour mot, sans en retirer.
      expect(fiche.perso.retour_peau.at(-1)).toBe(operations.ajouter_a_la_liste!["perso.retour_peau"]![0]);
    }
  });

  it("la mise à jour 1.2 ne s'applique plus : la base n'est plus dans sa version de départ", () => {
    const ancienne = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.2.json", "utf8"));
    expect(() => appliquerMaj(actuelle, ancienne)).toThrow(/part de la version 1\.1\.0/);
  });
});

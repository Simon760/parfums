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

describe("mise à jour 1.5 livrée", () => {
  const fichier = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.5.json", "utf8"));
  const actuelle = JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"));

  it("la base du dépôt est en 1.5.0 : relancer la mise à jour ne fait rien", () => {
    expect(appliquerMaj(actuelle, fichier)).toEqual({ etat: "deja_a_jour", version: "1.5.0" });
  });

  it("la base du dépôt porte exactement ce que la mise à jour définit", () => {
    // On remet la base en 1.4.0 : réappliquer la mise à jour ne doit plus rien avoir à changer, sauf la version.
    const remise = structuredClone(actuelle);
    remise.meta.version = "1.4.0";
    const r = appliquerMaj(remise, fichier);
    if (r.etat !== "appliquee") throw new Error("mise à jour non appliquée");
    expect(r.changements.map((c) => `${c.ou} · ${c.chemin}`)).toEqual(["bloc meta · version"]);
    expect(r.base).toEqual(actuelle);
    expect(validerCatalogue(r.base).erreurs).toEqual([]);
  });

  it("seuls « echelles » et « meta » changent : ni parfum, ni goûts, ni barème", () => {
    expect(fichier.parfums).toEqual({});
    expect(Object.keys(fichier.blocs).sort()).toEqual(["echelles", "meta"]);
    expect(Object.keys(fichier.blocs.echelles.definir)).toEqual(["filtres_vestiaire"]);
    expect(Object.keys(fichier.blocs.meta.definir).sort()).toEqual(["changements_v1_5", "date", "version"]);
    // Sans la nouvelle échelle ni le journal de la 1.5, il reste la base 1.4.0, à la date près.
    const avant = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8"));
    const sans = structuredClone(actuelle);
    delete sans.echelles.filtres_vestiaire;
    delete sans.meta.changements_v1_5;
    expect(sans.meta.changements_v1_4).toEqual(avant.blocs.meta.definir.changements_v1_4);
    expect(sans.regles_reco).toEqual(avant.blocs.regles_reco);
    expect(sans.preferences).toEqual(avant.blocs.preferences);
    expect(actuelle.meta.nombre_de_parfums).toBe(38);
    expect(actuelle.parfums).toHaveLength(38);
  });

  it("les résultats attendus du moteur sont ceux de la 1.4, mot pour mot", () => {
    const avant = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8"));
    expect(fichier.tests_moteur).toEqual(avant.tests_moteur);
  });

  it("« tests_filtres » se range à côté de « tests_moteur » : lu par les tests, jamais écrit dans la base", () => {
    expect(Object.keys(fichier)).toEqual(["meta", "parfums", "blocs", "tests_moteur", "tests_filtres"]);
    expect(actuelle).not.toHaveProperty("tests_filtres");
    expect(actuelle).not.toHaveProperty("tests_moteur");
    const remise = structuredClone(actuelle);
    remise.meta.version = "1.4.0";
    const r = appliquerMaj(remise, fichier);
    if (r.etat !== "appliquee") throw new Error("mise à jour non appliquée");
    expect(Object.keys(r.base)).toEqual(Object.keys(actuelle));
  });

  it("la mise à jour 1.4 ne s'applique plus : la base n'est plus dans sa version de départ", () => {
    const ancienne = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8"));
    expect(() => appliquerMaj(actuelle, ancienne)).toThrow(/part de la version 1\.3\.0/);
  });
});

describe("mise à jour 1.4 : ce qu'elle a apporté est toujours dans la base", () => {
  const fichier = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8"));
  const actuelle = JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"));

  it("le barème et les goûts de la base sont ceux que la 1.4 a posés", () => {
    expect(actuelle.regles_reco).toEqual(fichier.blocs.regles_reco);
    expect(actuelle.preferences).toEqual(fichier.blocs.preferences);
  });

  it("aucun parfum ne change : les fiches, les layerings, les échelles et les goûts sont ceux de la 1.3", () => {
    expect(fichier.parfums).toEqual({});
    expect(fichier.blocs.echelles).toEqual({});
    expect(Object.keys(fichier.blocs).sort()).toEqual(["echelles", "meta", "preferences", "regles_reco"]);
    const avant = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8"));
    // Le bloc de goûts livré est, mot pour mot, celui de la 1.3 : la mise à jour ne le modifie pas.
    expect(fichier.blocs.preferences).toEqual(avant.blocs.preferences);
    expect(actuelle.preferences).toEqual(avant.blocs.preferences);
    // Les deux règles peau de la 1.3 sont toujours là.
    for (const [id, operations] of Object.entries<Record<string, Record<string, unknown>>>(avant.parfums)) {
      const fiche = actuelle.parfums.find((p: { id: string }) => p.id === id);
      expect(fiche.perso.regles_peau).toEqual(operations.definir!["perso.regles_peau"]);
    }
    expect(actuelle.meta.nombre_de_parfums).toBe(38);
  });

  it("les seules différences avec le barème de la 1.3 sont celles annoncées", () => {
    const avant = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8")).blocs.regles_reco;
    const apres = structuredClone(actuelle.regles_reco);
    expect(apres.version_moteur).toBe(4);
    expect(apres.seuils.temperature_ressentie_min_sport_c).toBe(28);
    expect(apres.score.occasion).toMatchObject({ strictes: ["sport-plage"], ne_correspond_pas_par_occasion: { "sport-plage": -20 } });
    expect(apres.score.moment.ignore_pour_occasions).toEqual(["sport-plage"]);
    expect(Object.keys(apres.score.etre_senti.par_occasion)).toEqual(["sport-plage", "bureau", "voyage"]);
    expect(apres.score.etre_senti).not.toHaveProperty("bureau");
    // Une fois ces ajouts retirés, il reste le barème de la 1.3.
    apres.version_moteur = 3;
    delete apres.seuils.temperature_ressentie_min_sport_c;
    delete apres.seuils.temperature_ressentie_min_sport_note;
    for (const cle of ["strictes", "note_strictes", "ne_correspond_pas_par_occasion", "note_sport"]) delete apres.score.occasion[cle];
    for (const cle of ["ignore_pour_occasions", "note"]) delete apres.score.moment[cle];
    for (const cle of ["par_occasion", "juste_milieu", "exclusion_raison", "exclusion", "dosage_par_occasion"]) delete apres.score.etre_senti[cle];
    apres.score.etre_senti.calcul = avant.score.etre_senti.calcul;
    apres.score.etre_senti.bureau = avant.score.etre_senti.bureau;
    expect(apres).toEqual(avant);
  });

  it("la mise à jour 1.3 ne s'applique plus : la base n'est plus dans sa version de départ", () => {
    const ancienne = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8"));
    expect(() => appliquerMaj(actuelle, ancienne)).toThrow(/part de la version 1\.2\.0/);
  });
});

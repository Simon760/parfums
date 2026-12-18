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

  it("refuse ce que la version 1.2 a retiré : « rare », le favori, les ajustements", () => {
    expect(erreursApres((db) => (db.parfums[0].perso.reco = "rare")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].perso.favori = true)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].perso.ajustements = [])).length).toBeGreaterThan(0);
  });

  it("refuse une note globale mal rangée", () => {
    const avecGlobale = (db: any) => db.parfums.find((p: any) => p.performance.note_globale);
    const avecSite = (db: any) => db.parfums.find((p: any) => p.performance.sillage);
    expect(erreursApres((db) => (avecGlobale(db).performance.niveau_preuve = "avis_isoles")).some((x) => x.includes("attendu : synthese_avis"))).toBe(true);
    expect(erreursApres((db) => (avecGlobale(db).performance.note_globale = null)).some((x) => x.includes("sans note globale"))).toBe(true);
    expect(erreursApres((db) => (avecGlobale(db).performance.note_globale.confiance = "totale")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (avecGlobale(db).performance.note_globale.sillage_sur_10 = 11)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (avecGlobale(db).performance.puissance = 4)).some((x) => x.includes("incohérente"))).toBe(true);
    expect(erreursApres((db) => (avecSite(db).performance.niveau_preuve = "synthese_avis")).length).toBeGreaterThan(0);
  });

  it("refuse une appréciation ou une impression hors échelle", () => {
    expect(erreursApres((db) => (db.parfums[0].perso.appreciation = 6)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.parfums[0].perso.appreciation = 3.5)).length).toBeGreaterThan(0);
    const e = erreursApres((db) => {
      db.parfums[0].perso.appreciation = null;
      db.parfums[0].perso.appreciation_source = "saisie";
    });
    expect(e.some((x) => x.includes("appreciation_source renseignée sans appréciation"))).toBe(true);
    expect(
      erreursApres((db) => (db.parfums[0].perso.impression_peau = { tenue_sur_10: 12, sillage_sur_10: null, projection_sur_10: null, commentaire: null, notee_le: "2026-12-01" })).length,
    ).toBeGreaterThan(0);
  });

  it("refuse une règle peau mal formée", () => {
    const regle = (r: object) => erreursApres((db) => db.parfums[0].perso.regles_peau.push(r));
    expect(regle({ si: {}, effet: "ecarter", raison: "Test." })).toEqual([]);
    expect(regle({ si: {}, effet: "malus", raison: "Sans points." }).length).toBeGreaterThan(0);
    expect(regle({ si: {}, effet: "malus", points: 15, raison: "Points positifs." }).length).toBeGreaterThan(0);
    expect(regle({ si: {}, effet: "dosage", raison: "Sans dosage." }).length).toBeGreaterThan(0);
    expect(regle({ si: {}, effet: "interdire", raison: "Effet inconnu." }).length).toBeGreaterThan(0);
    expect(regle({ si: { vent_min: "tempete" }, effet: "ecarter", raison: "Vent inconnu." }).length).toBeGreaterThan(0);
    expect(regle({ si: { altitude_min: 2000 }, effet: "ecarter", raison: "Condition inconnue." }).length).toBeGreaterThan(0);
    expect(regle({ si: {}, effet: "ecarter" }).length).toBeGreaterThan(0);
    expect(regle({ si: { temperature_min_c: 30, temperature_max_c: 20 }, effet: "ecarter", raison: "Inversée." }).some((x) => x.includes("températures inversées"))).toBe(true);
  });

  it("refuse des goûts incohérents", () => {
    expect(erreursApres((db) => delete db.preferences.grille.frais.canicule).some((x) => x.includes("ne couvre pas exactement les bandes"))).toBe(true);
    expect(erreursApres((db) => delete db.preferences.grille.frais).some((x) => x.includes("ne couvre pas exactement les familles"))).toBe(true);
    expect(erreursApres((db) => (db.preferences.grille.frais.doux = 3)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => db.preferences.familles_de_gout.frais.accords.push(db.preferences.familles_de_gout.boise.accords[0])).some((x) => x.includes("rangé dans deux familles"))).toBe(true);
    expect(erreursApres((db) => (db.preferences.modificateurs[0].deltas = { inconnue: 1 })).some((x) => x.includes("famille inconnue"))).toBe(true);
  });

  it("refuse un barème du moteur incohérent", () => {
    expect(erreursApres((db) => (db.regles_reco.bandes_temperature_c[1].min = 12)).some((x) => x.includes("ne se touchent pas"))).toBe(true);
    expect(erreursApres((db) => (db.regles_reco.seuils.vent.sensible.vent_moyen_kmh = 40)).some((x) => x.includes("sous le seuil « fort »"))).toBe(true);
    expect(erreursApres((db) => (db.regles_reco.version_moteur = 1)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (db.regles_reco.version_moteur = 3)).length).toBeGreaterThan(0);
  });

  it("refuse un juste milieu par occasion incohérent", () => {
    const senti = (db: any) => db.regles_reco.score.etre_senti;
    // Une occasion qui écarte une puissance doit dire pourquoi.
    expect(erreursApres((db) => delete senti(db).exclusion_raison["sport-plage"]).some((x) => x.includes("sans raison dans exclusion_raison"))).toBe(true);
    expect(erreursApres((db) => (senti(db).par_occasion.voyage["4"] = null)).some((x) => x.includes("« voyage » écarte une puissance sans raison"))).toBe(true);
    // Une table incomplète, une occasion inconnue, des points qui ne sont pas entiers.
    expect(erreursApres((db) => delete senti(db).par_occasion.bureau["3"]).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (senti(db).par_occasion.plongee = { "1": 0, "2": 0, "3": 0, "4": 0 })).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (senti(db).par_occasion.bureau["2"] = 2.5)).length).toBeGreaterThan(0);
    expect(erreursApres((db) => db.regles_reco.score.occasion.strictes.push("plongee")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => delete db.regles_reco.seuils.temperature_ressentie_min_sport_c).length).toBeGreaterThan(0);
    // L'ancien texte « bureau » de la 1.3 n'a plus sa place.
    expect(erreursApres((db) => (senti(db).bureau = "0 point au bureau")).length).toBeGreaterThan(0);
  });

  it("refuse des filtres du vestiaire incomplets ou inconnus", () => {
    const lignes = (db: any) => db.echelles.filtres_vestiaire;
    expect(erreursApres((db) => delete db.echelles.filtres_vestiaire).length).toBeGreaterThan(0);
    // Chaque ligne une fois, et une seule.
    expect(erreursApres((db) => lignes(db).ordre_des_lignes.pop()).some((x) => x.includes("ordre_des_lignes"))).toBe(true);
    expect(erreursApres((db) => (lignes(db).ordre_des_lignes = ["style", "style", "saison"])).some((x) => x.includes("ordre_des_lignes"))).toBe(true);
    expect(erreursApres((db) => lignes(db).ordre_des_lignes.push("occasion")).length).toBeGreaterThan(0);
    // L'ordre, lui, est libre.
    expect(erreursApres((db) => lignes(db).ordre_des_lignes.reverse())).toEqual([]);
    // Un libellé par saison et par intensité, pas un de plus.
    expect(erreursApres((db) => delete lignes(db).lignes.saison.choix.hiver).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (lignes(db).lignes.saison.choix.mousson = "Mousson")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (lignes(db).lignes.intensite.choix["5"] = "Assommant")).length).toBeGreaterThan(0);
    expect(erreursApres((db) => (lignes(db).lignes.intensite.tous = "")).length).toBeGreaterThan(0);
  });

  it("n'accepte dans meta que les journaux de changements", () => {
    expect(erreursApres((db) => (db.meta.changements_v1_3 = ["Un changement."]))).toEqual([]);
    expect(erreursApres((db) => (db.meta.humeur = "bonne")).length).toBeGreaterThan(0);
  });

  it("applique la règle de puissance aux bornes", () => {
    expect([6.4, 6.5, 7.4, 7.5, 8.2, 8.3].map(puissanceAttendue)).toEqual([1, 2, 2, 3, 3, 4]);
  });
});

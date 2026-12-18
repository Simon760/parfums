import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { ecartAvecLesAvis, noteDesAvis, noteRetenue, notesPeauDe, puissanceUtilisee } from "../src/domaine/notes";
import { recommander, type Contexte } from "../src/domaine/reco";
import { ajouterAuJournal, journal, journalRetires, noterRessenti, retirerDuJournal } from "../src/etat/journal";
import {
  ajouterRegle,
  basculerAjustement,
  changerGout,
  decalageDe,
  donneesPourMoteur,
  enregistrerImpression,
  estNote,
  fichesPerso,
  modifierRegle,
  noterAppreciation,
  oublierClimat,
  reglerClimat,
  reglerEtreSenti,
  reinitialiserGouts,
  retirerImpression,
  retirerRegle,
  validerGouts,
  vueDe,
} from "../src/etat/perso";
import { villes, VILLES_PREREGLEES } from "../src/etat/reglages";
import { FORMAT, composerSauvegarde, exporter, fusionnerSauvegarde, importer, lireSauvegarde, type Etat } from "../src/etat/sauvegarde";

const db = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"))).catalogue!;
const parId = (id: string) => db.parfums.find((p) => p.id === id)!;
const vue = () => vueDe(fichesPerso.lire());
const ctx: Contexte = { temperature: 25, humidite: 50, vent: "sensible", moment: "jour", occasion: null, dedans: false };
const port = { parfumId: "mfk-grand-soir", comboId: null, ville: "Dubaï", meteo: { temperature: 25, humidite: 50, vent: 11, rafales: 18, niveauVent: "sensible" }, moment: "jour", occasion: null, dedans: false } as const;

beforeEach(() => {
  fichesPerso.ecrire([]);
  journal.ecrire([]);
  journalRetires.ecrire({});
  villes.ecrire(VILLES_PREREGLEES);
});

describe("priorité des notes : ma peau, puis le site, puis la note globale, puis rien", () => {
  const avecSite = parId("mfk-grand-soir");
  const avecGlobale = parId("ibraq-dor-tresor");
  const sansRien = parId("heritage-berbere-fleurs-de-neroli");

  it("sans impression : la note du site avec ses votes, sinon la note globale, sinon rien", () => {
    expect(noteRetenue(avecSite, "tenue", null)).toMatchObject({ origine: "site", valeur: avecSite.performance.tenue!.note_sur_10, votes: avecSite.performance.tenue!.votes });
    expect(noteRetenue(avecGlobale, "tenue", null)).toEqual({ origine: "globale", valeur: 7 });
    expect(noteRetenue(avecGlobale, "sillage", null)).toEqual({ origine: "globale", valeur: 6.5 });
    expect(noteRetenue(sansRien, "tenue", null)).toBeNull();
    expect(noteRetenue(sansRien, "sillage", null)).toBeNull();
  });

  it("ma note passe devant, critère par critère", () => {
    const peau = { tenue: 5, sillage: null, projection: null };
    expect(noteRetenue(avecSite, "tenue", peau)).toEqual({ origine: "peau", valeur: 5 });
    expect(noteRetenue(avecSite, "sillage", peau)?.origine).toBe("site");
    expect(noteDesAvis(avecSite, "tenue")?.origine).toBe("site");
    expect(noteRetenue(sansRien, "tenue", peau)).toEqual({ origine: "peau", valeur: 5 });
  });

  it("les six fiches sans aucun avis restent sans note : rien n'est inventé", () => {
    const sans = db.parfums.filter((p) => !noteDesAvis(p, "tenue") && !noteDesAvis(p, "sillage")).map((p) => p.id);
    expect(sans.sort()).toEqual(
      ["heritage-berbere-fleurs-de-neroli", "hsa-al-badr", "huile-amber-oud", "huile-oud-al-haramain", "huile-oud-merauke", "huile-white-musk"].sort(),
    );
    expect(db.parfums.filter((p) => p.performance.note_globale).length).toBe(14);
  });

  it("un écart de 2 points ou plus avec les avis se signale, pas en dessous", () => {
    const avis = noteDesAvis(avecSite, "sillage")!.valeur;
    expect(ecartAvecLesAvis(avecSite, "sillage", { tenue: null, sillage: avis - 2, projection: null })).toBeCloseTo(-2, 10);
    expect(ecartAvecLesAvis(avecSite, "sillage", { tenue: null, sillage: avis - 1.5, projection: null })).toBeNull();
    expect(ecartAvecLesAvis(sansRien, "sillage", { tenue: null, sillage: 3, projection: null })).toBeNull();
  });

  it("une impression saisie dans l'app passe devant celle de la base", () => {
    const p = structuredClone(avecSite);
    p.perso.impression_peau = { tenue_sur_10: 6, sillage_sur_10: 6, projection_sur_10: null, commentaire: null, notee_le: "2026-12-01" };
    expect(notesPeauDe(p, undefined)).toEqual({ tenue: 6, sillage: 6, projection: null });
    expect(notesPeauDe(p, { tenue: 9, sillage: null, projection: null })).toEqual({ tenue: 9, sillage: null, projection: null });
    expect(puissanceUtilisee(p, notesPeauDe(p, undefined))).toBe(1);
  });
});

describe("mon impression sur ma peau", () => {
  it("une seule fiche par parfum et par jour ; un autre jour, la précédente reste consultable", () => {
    enregistrerImpression("mfk-grand-soir", { tenue: 8, sillage: null, projection: null, commentaire: "" }, { date: "2026-12-10", ville: "Rouen", temperature: 5 });
    enregistrerImpression("mfk-grand-soir", { tenue: 7, sillage: 6.5, projection: null, commentaire: "Plus discret ici." }, { date: "2026-12-12", ville: "Dubaï", temperature: 25 });
    enregistrerImpression("mfk-grand-soir", { tenue: 7.5, sillage: 6.5, projection: 6, commentaire: "Plus discret ici." }, { date: "2026-12-12", ville: "Dubaï", temperature: 25 });
    const liste = vue().impressions["mfk-grand-soir"]!;
    expect(liste.map((f) => [f.noteeLe, f.tenue, f.ville, f.temperature])).toEqual([
      ["2026-12-12", 7.5, "Dubaï", 25],
      ["2026-12-10", 8, "Rouen", 5],
    ]);
    expect(vue().notes["mfk-grand-soir"]).toEqual({ tenue: 7.5, sillage: 6.5, projection: 6 });
    expect(estNote(vue(), "mfk-grand-soir")).toBe(true);
    expect(estNote(vue(), "ysl-babycat")).toBe(false);
  });

  it("une saisie vide n'enregistre rien ; un commentaire seul suffit", () => {
    expect(enregistrerImpression("ysl-babycat", { tenue: null, sillage: null, projection: null, commentaire: "  " }, { ville: null, temperature: null })).toBeNull();
    expect(fichesPerso.lire()).toEqual([]);
    expect(enregistrerImpression("ysl-babycat", { tenue: null, sillage: null, projection: null, commentaire: "Très confortable." }, { ville: null, temperature: null })).not.toBeNull();
    expect(estNote(vue(), "ysl-babycat")).toBe(false);
  });

  it("retirer la plus récente fait revenir la précédente", () => {
    enregistrerImpression("mfk-grand-soir", { tenue: 8, sillage: null, projection: null, commentaire: "" }, { date: "2026-12-10", ville: null, temperature: null });
    const recente = enregistrerImpression("mfk-grand-soir", { tenue: 6, sillage: null, projection: null, commentaire: "" }, { date: "2026-12-12", ville: null, temperature: null })!;
    retirerImpression(recente.id);
    expect(vue().notes["mfk-grand-soir"]?.tenue).toBe(8);
  });

  it("mes notes arrivent jusqu'au moteur", () => {
    const id = "crivelli-musc-nurasana";
    const dehors: Contexte = { ...ctx, vent: "calme", occasion: "quotidien" };
    const de = (c: Contexte) => recommander(db, c, donneesPourMoteur(vue(), [])).classement.find((x) => x.parfum.id === id)!;
    const avant = de(dehors);
    enregistrerImpression(id, { tenue: null, sillage: 7, projection: 6, commentaire: "" }, { ville: null, temperature: null });
    const apres = de(dehors);
    // Puissance 4 sur sa fiche : il se fait sentir. Discret sur ma peau : il perd des points « être senti ».
    expect(avant.detail.etre_senti).toBe(8);
    expect(avant.projection).toEqual({ puissance: 4, surMaPeau: false });
    expect(apres.detail.etre_senti).toBe(-6);
    expect(apres.projection).toEqual({ puissance: 2, surMaPeau: true });
    // Et davantage quand le vent est fort.
    expect(de({ ...dehors, vent: "fort" }).detail.etre_senti).toBe(-9);
  });
});

describe("mon appréciation, mes règles, mes goûts", () => {
  it("mon appréciation remplace celle de la base ; la retirer la fait revenir", () => {
    const id = "mfk-grand-soir";
    const points = () => recommander(db, ctx, donneesPourMoteur(vue(), [])).classement.find((x) => x.parfum.id === id)!.detail.appreciation;
    expect(points()).toBe(12);
    noterAppreciation(id, 2);
    expect(vue().appreciation[id]).toBe(2);
    expect(points()).toBe(-6);
    noterAppreciation(id, null);
    expect(vue().appreciation[id]).toBeUndefined();
    expect(points()).toBe(12);
  });

  it("une règle acceptée écarte le parfum ; modifiée ou retirée, le moteur suit", () => {
    const id = "mfk-grand-soir";
    const ecartes = () => recommander(db, ctx, donneesPourMoteur(vue(), [])).ecartes.map((x) => x.parfum.id);
    const fiche = ajouterRegle(id, { si: { temperature_min_c: 24 }, effet: "ecarter", raison: "Trop lourd par 25 °C." });
    expect(ecartes()).toContain(id);
    modifierRegle(fiche.id, { si: { temperature_min_c: 30 }, effet: "ecarter", raison: "Trop lourd par 30 °C." });
    expect(ecartes()).not.toContain(id);
    expect(vue().regles[id]!.map((f) => f.regle.raison)).toEqual(["Trop lourd par 30 °C."]);
    retirerRegle(fiche.id);
    expect(vue().regles[id]).toBeUndefined();
  });

  it("changer une case de ma grille modifie le classement ; revenir aux valeurs de départ le rétablit", () => {
    const ordre = () => recommander(db, ctx, donneesPourMoteur(vue(), [])).classement.map((x) => `${x.parfum.id}:${x.score}`);
    const depart = ordre();
    changerGout("oud_resines", "doux", -2);
    changerGout("frais", "doux", 2);
    expect(ordre()).not.toEqual(depart);
    expect(vue().gouts!.grille!.oud_resines!.doux).toBe(-2);
    // Les autres cases gardent leur valeur de départ.
    expect(vue().gouts!.grille!.boise).toEqual(db.preferences.grille.boise);
    reinitialiserGouts();
    expect(vue().gouts!.grille).toBeNull();
    expect(ordre()).toEqual(depart);
  });

  it("« être senti » : essentiel au départ ; mon réglage change le classement aussitôt, et revenir au départ le rétablit", () => {
    // Rouen, 11 °C, en journée dehors : le cas signalé le 16 décembre.
    const rouen: Contexte = { temperature: 11, humidite: 85, vent: "sensible", moment: "jour", occasion: null, dedans: false };
    const moteur = () => donneesPourMoteur(vue(), []);
    const rang = () => recommander(db, rouen, moteur()).classement.findIndex((x) => x.parfum.id === "ojar-encens-cuivre") + 1;
    expect(db.preferences.etre_senti.niveau).toBe("essentiel");
    expect(moteur().etreSenti).toBeNull();
    expect(rang()).toBe(10);
    reglerEtreSenti("important");
    expect(vue().gouts!.etreSenti).toBe("important");
    expect(moteur().etreSenti).toBe("important");
    expect(rang()).toBe(6);
    reglerEtreSenti("peu_important");
    expect(rang()).toBe(4);
    // Le réglage ne touche ni à ma grille ni à mes ajustements coupés.
    expect(vue().gouts).toMatchObject({ grille: null, coupes: [] });
    reinitialiserGouts();
    expect(vue().gouts!.etreSenti).toBeNull();
    expect(rang()).toBe(10);
  });

  it("une fiche de goûts d'avant la 1.3 (sans « être senti ») garde ma grille, et la priorité est celle de la base", () => {
    changerGout("frais", "doux", 2);
    const ancienne = fichesPerso.lire().find((f) => f.id === "gouts")!;
    expect(ancienne).not.toHaveProperty("etreSenti");
    expect(donneesPourMoteur(vue(), []).etreSenti).toBeNull();
    reglerEtreSenti("important");
    expect(vue().gouts!.grille!.frais!.doux).toBe(2);
  });

  it("un ajustement se coupe et se rétablit ; valider la grille est daté", () => {
    basculerAjustement("soir");
    expect(vue().gouts!.coupes).toEqual(["soir"]);
    basculerAjustement("soir");
    expect(vue().gouts!.coupes).toEqual([]);
    expect(vue().gouts!.valideLe).toBeNull();
    validerGouts();
    expect(vue().gouts!.valideLe).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("mon ressenti du climat, ville par ville", () => {
  const bande = (villeId: string) => recommander(db, { ...ctx, vent: "calme", decalage: decalageDe(vue(), villeId) }, donneesPourMoteur(vue(), [])).bande;

  it("Dubaï part de 8 °C (ce que Simon a dit), les autres villes de 0", () => {
    expect(decalageDe(vue(), "dubai")).toBe(8);
    expect(decalageDe(vue(), "rouen")).toBe(0);
    expect(decalageDe(vue(), "une-ville-ajoutee")).toBe(0);
    expect(bande("dubai")).toBe("frais");
    expect(bande("rouen")).toBe("doux");
  });

  it("mon réglage remplace la valeur de départ, ville par ville ; l'oublier la fait revenir", () => {
    reglerClimat("dubai", 5);
    reglerClimat("rouen", -3);
    expect(vue().climat).toEqual({ dubai: 5, rouen: -3 });
    expect(decalageDe(vue(), "dubai")).toBe(5);
    expect(bande("dubai")).toBe("doux");
    expect(bande("rouen")).toBe("chaud");
    // Régler à 0 est un vrai réglage : Dubaï ne retombe pas sur 8.
    reglerClimat("dubai", 0);
    expect(decalageDe(vue(), "dubai")).toBe(0);
    oublierClimat("dubai");
    expect(vue().climat).toEqual({ rouen: -3 });
    expect(decalageDe(vue(), "dubai")).toBe(8);
    // Une fiche oubliée se règle de nouveau.
    reglerClimat("dubai", 6);
    expect(decalageDe(vue(), "dubai")).toBe(6);
  });

  it("le réglage est borné et arrondi au degré", () => {
    reglerClimat("dubai", 99);
    expect(decalageDe(vue(), "dubai")).toBe(15);
    reglerClimat("dubai", -99);
    expect(decalageDe(vue(), "dubai")).toBe(-8);
    reglerClimat("dubai", 7.6);
    expect(decalageDe(vue(), "dubai")).toBe(8);
  });

  it("il voyage avec mes données : export puis import sur un appareil vide", () => {
    reglerClimat("dubai", 6);
    reglerClimat("rouen", -2);
    const fichier = JSON.parse(JSON.stringify(exporter()));
    fichesPerso.ecrire([]);
    expect(decalageDe(vue(), "dubai")).toBe(8);
    expect(importer(fichier)).toEqual({ ports: 0, fiches: 2, villes: 0 });
    expect(vue().climat).toEqual({ dubai: 6, rouen: -2 });
  });
});

describe("export et import de mes données", () => {
  function remplir(): Etat {
    const garde = ajouterAuJournal(port);
    const retiree = ajouterAuJournal({ ...port, parfumId: "ysl-babycat" });
    noterRessenti(garde.id, "trop_frais");
    retirerDuJournal(retiree.id);
    noterAppreciation("mfk-grand-soir", 5);
    enregistrerImpression("mfk-grand-soir", { tenue: 8.5, sillage: 7, projection: null, commentaire: "Tient toute la soirée." }, { date: "2026-12-12", ville: "Dubaï", temperature: 25 });
    const regle = ajouterRegle("ysl-babycat", { si: { dehors: true, temperature_min_c: 28 }, effet: "malus", points: -15, raison: "Trop lourd dehors." });
    ajouterRegle("ysl-babycat", { si: {}, effet: "dosage", dosage: "1", raison: "Trop fort." });
    retirerRegle(regle.id);
    changerGout("frais", "chaud", 1);
    basculerAjustement("vent_doux");
    validerGouts();
    return { journal: journal.lire(), retires: journalRetires.lire(), fiches: fichesPerso.lire(), villes: villes.lire(), villeCourante: "dubai", theme: "sombre" };
  }

  it("export puis import sur un appareil vide : rien n'est perdu", () => {
    const etat = remplir();
    const fichier = JSON.parse(JSON.stringify(exporter()));
    expect(fichier.format).toBe(FORMAT);
    fichesPerso.ecrire([]);
    journal.ecrire([]);
    journalRetires.ecrire({});
    const bilan = importer(fichier)!;
    expect(bilan).toEqual({ ports: 1, fiches: etat.fiches.length, villes: 0 });
    expect(journal.lire()).toEqual(etat.journal);
    expect(journal.lire()[0]!.ressenti).toBe("trop_frais");
    expect(journalRetires.lire()).toEqual(etat.retires);
    expect([...fichesPerso.lire()].sort((a, b) => a.id.localeCompare(b.id))).toEqual([...etat.fiches].sort((a, b) => a.id.localeCompare(b.id)));
    expect(vue().regles["ysl-babycat"]!.map((f) => f.regle.effet)).toEqual(["dosage"]);
  });

  it("importer deux fois, ou importer ce qu'on a déjà, ne change rien", () => {
    remplir();
    const fichier = JSON.parse(JSON.stringify(exporter()));
    const avant = { j: journal.lire(), f: fichesPerso.lire() };
    expect(importer(fichier)).toEqual({ ports: 0, fiches: 0, villes: 0 });
    expect(journal.lire()).toBe(avant.j);
    expect(fichesPerso.lire()).toBe(avant.f);
  });

  it("l'import n'efface rien de ce que l'appareil a en plus, et la version la plus récente d'une fiche l'emporte", () => {
    const ancien = remplir();
    const fichier = JSON.parse(JSON.stringify(composerSauvegarde(ancien)));
    const depuis = ajouterAuJournal({ ...port, parfumId: "lv-imagination" });
    noterAppreciation("mfk-grand-soir", 3);
    noterAppreciation("lv-imagination", 4);
    const { etat, bilan } = fusionnerSauvegarde(
      { journal: journal.lire(), retires: journalRetires.lire(), fiches: fichesPerso.lire(), villes: villes.lire(), villeCourante: "dubai", theme: "sombre" },
      lireSauvegarde(fichier)!,
    );
    expect(bilan).toEqual({ ports: 0, fiches: 0, villes: 0 });
    expect(etat.journal.map((e) => e.id)).toContain(depuis.id);
    expect(vueDe(etat.fiches).appreciation).toEqual({ "mfk-grand-soir": 3, "lv-imagination": 4 });
  });

  it("le bloc « pour la base » redit mes règles, appréciations, impressions et goûts avec les champs de la base", () => {
    const etat = remplir();
    const s = composerSauvegarde(etat);
    expect(s.pour_la_base.regles_peau).toEqual([{ parfum: "ysl-babycat", nom: "Babycat", si: {}, effet: "dosage", dosage: "1", raison: "Trop fort." }]);
    expect(s.pour_la_base.appreciations).toEqual([{ parfum: "mfk-grand-soir", nom: "Grand Soir", appreciation: 5 }]);
    expect(s.pour_la_base.impressions_peau).toEqual([
      { parfum: "mfk-grand-soir", nom: "Grand Soir", tenue_sur_10: 8.5, sillage_sur_10: 7, projection_sur_10: null, commentaire: "Tient toute la soirée.", notee_le: "2026-12-12", ville: "Dubaï", temperature_c: 25 },
    ]);
    expect(s.pour_la_base.preferences!.grille.frais!.chaud).toBe(1);
    expect(s.pour_la_base.preferences!.modificateurs).toEqual([
      { id: "soir", actif: true },
      { id: "vent_doux", actif: false },
      { id: "humide_chaud", actif: true },
    ]);
    // Sans réglage dans l'app, « être senti » redit le niveau de la base ; réglé, c'est le mien.
    expect(s.pour_la_base.preferences!.etre_senti).toEqual({ niveau: "essentiel" });
    reglerEtreSenti("important");
    const regle = composerSauvegarde({ ...etat, fiches: fichesPerso.lire() });
    expect(regle.pour_la_base.preferences!.etre_senti).toEqual({ niveau: "important" });
    expect(s.version_de_la_base).toBe("1.5.0");
  });

  it("refuse un fichier qui n'est pas une sauvegarde, sans rien toucher", () => {
    remplir();
    const avant = fichesPerso.lire();
    expect(importer({ format: "autre", version: 1 })).toBeNull();
    expect(importer("texte")).toBeNull();
    expect(importer({ format: FORMAT, version: 99 })).toBeNull();
    expect(fichesPerso.lire()).toBe(avant);
  });

  it("une ville du fichier inconnue de l'appareil s'ajoute à mes villes", () => {
    const etat = remplir();
    const paris = { id: "om-1", nom: "Paris", pays: "France", region: null, latitude: 48.85, longitude: 2.35 };
    const fichier = JSON.parse(JSON.stringify(composerSauvegarde({ ...etat, villes: [...etat.villes, paris] })));
    expect(importer(fichier)!.villes).toBe(1);
    expect(villes.lire().map((v) => v.nom)).toEqual(["Dubaï", "Rouen", "Paris"]);
  });
});

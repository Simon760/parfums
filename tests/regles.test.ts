import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { detailEnClair } from "../src/domaine/explication";
import { donneesPersoVides, niveauDeVent, recommander, type Contexte } from "../src/domaine/reco";
import {
  conditionsDuJour,
  conditionsEnClair,
  effetEnClair,
  MALUS_PENALISER,
  questionDeLaRegle,
  raisonDuRetour,
  unSprayDeMoins,
  type JourPorte,
} from "../src/domaine/regles";
import { reglePeauSchema, type Moment, type Occasion } from "../src/domaine/schema";

const db = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"))).catalogue!;
const scenarios = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8")).tests_moteur.scenarios as {
  id: string;
  entree: { temperature_c: number; humidite_pct: number; vent_moyen_kmh: number; rafales_kmh: number; moment: Moment; occasion: Occasion | null; lieu: "dehors" | "dedans" };
}[];
const contexteDe = (e: (typeof scenarios)[number]["entree"]): Contexte => ({
  temperature: e.temperature_c,
  humidite: e.humidite_pct,
  vent: niveauDeVent(db, e.vent_moyen_kmh, e.rafales_kmh)!,
  moment: e.moment,
  occasion: e.occasion,
  dedans: e.lieu === "dedans",
});

describe("« Pourquoi ? » : le détail des points en clair", () => {
  it.each(scenarios.map((s) => [s.id, s] as const))("%s : les lignes additionnées donnent le score, pour chaque parfum", (_id, s) => {
    const ctx = contexteDe(s.entree);
    const perso = donneesPersoVides("2026-12-12");
    for (const p of recommander(db, ctx, perso).classement) {
      const lignes = detailEnClair(db, p, ctx, perso);
      expect(lignes.reduce((n, l) => n + l.points, 0), p.parfum.id).toBe(p.score);
      // Les sept rubriques demandées sont toujours là, même à zéro ; « Puissance » a laissé la place à « Être senti ».
      expect(lignes.map((l) => l.rubrique)).toEqual(expect.arrayContaining(["Température", "Vent", "Occasion", "Moment", "Être senti", "Mes goûts", "Mon appréciation"]));
      expect(lignes.map((l) => l.rubrique)).not.toContain("Puissance");
      expect(lignes.filter((l) => l.rubrique === "Être senti")).toEqual([{ rubrique: "Être senti", texte: p.facteurs.find((f) => f.cle === "etre_senti")!.texte, points: p.detail.etre_senti }]);
      expect(lignes.every((l) => l.texte.length > 0)).toBe(true);
    }
  });

  it("dit pourquoi le vent ou l'occasion ne comptent pas", () => {
    const perso = donneesPersoVides("2026-12-12");
    const dedans: Contexte = { temperature: 30, humidite: 50, vent: "fort", moment: "jour", occasion: null, dedans: true };
    const lignes = detailEnClair(db, recommander(db, dedans, perso).classement[0]!, dedans, perso);
    expect(lignes.find((l) => l.rubrique === "Vent")).toMatchObject({ points: 0, texte: "Surtout dedans : le vent ne compte pas" });
    expect(lignes.find((l) => l.rubrique === "Occasion")).toMatchObject({ points: 0, texte: "Aucune occasion choisie" });
    const calme: Contexte = { ...dedans, dedans: false, vent: "calme" };
    expect(detailEnClair(db, recommander(db, calme, perso).classement[0]!, calme, perso).find((l) => l.rubrique === "Vent")!.texte).toBe("Pas de vent");
  });

  it("« Être senti » : les points et une raison courte, comme dans le cas signalé à Rouen", () => {
    const perso = donneesPersoVides("2026-12-16");
    const rouen = contexteDe(scenarios.find((s) => s.id === "rouen-11-jour-dehors")!.entree);
    const ligne = (id: string, p = perso) => detailEnClair(db, recommander(db, rouen, p).classement.find((x) => x.parfum.id === id)!, rouen, p).find((l) => l.rubrique === "Être senti")!;
    expect(ligne("crivelli-musc-nurasana")).toMatchObject({ points: 12, texte: "Projette fort, et il fait froid dehors" });
    expect(ligne("ojar-encens-cuivre")).toMatchObject({ points: -9, texte: "Reste près de la peau, et il fait froid dehors" });
    // Réglé sur « peu important », la ligne reste là, à zéro, et dit pourquoi.
    const peu = { ...perso, etreSenti: "peu_important" as const };
    expect(ligne("ojar-encens-cuivre", peu)).toMatchObject({ points: 0, texte: "Reste près de la peau : ne compte pas (être senti réglé sur « peu important »)" });
  });

  it("au sport : la température dit que le corps chauffe, le moment ne compte pas, et « être senti » dit le bon niveau", () => {
    const perso = donneesPersoVides("2026-12-16");
    const salle = contexteDe(scenarios.find((s) => s.id === "rouen-salle-de-sport-18h")!.entree);
    const lignes = detailEnClair(db, recommander(db, salle, perso).propositions[0]!, salle, perso);
    const de = (rubrique: string) => lignes.find((l) => l.rubrique === rubrique)!;
    expect(de("Température").texte).toBe("Au sport, le corps chauffe (≈ 28 °C) : au cœur de sa plage idéale (15 à 40 °C)");
    expect(de("Moment")).toMatchObject({ points: 0, texte: "Le moment de la journée ne compte pas pour le sport" });
    expect(de("Occasion")).toMatchObject({ points: 15, texte: "Dans son registre : sport, plage" });
    expect(de("Être senti")).toMatchObject({ points: 6, texte: "Reste près de la peau : le bon niveau pour le sport" });
    expect(lignes.reduce((n, l) => n + l.points, 0)).toBe(120);
  });

  it("montre le malus d'une de mes règles comme venant de ma peau", () => {
    const perso = donneesPersoVides("2026-12-12");
    perso.regles["mfk-grand-soir"] = [{ si: {}, effet: "malus", points: MALUS_PENALISER, raison: "Trop lourd ici." }];
    const ctx: Contexte = { temperature: 20, humidite: 50, vent: "calme", moment: "soir", occasion: null, dedans: false };
    const p = recommander(db, ctx, perso).classement.find((x) => x.parfum.id === "mfk-grand-soir")!;
    const ligne = detailEnClair(db, p, ctx, perso).find((l) => l.rubrique === "Ma règle")!;
    expect(ligne).toMatchObject({ points: -15, texte: "Trop lourd ici.", perso: true });
  });
});

describe("règles peau en clair", () => {
  it("dit les conditions", () => {
    expect(conditionsEnClair({})).toBe("dans tous les cas");
    expect(conditionsEnClair({ vent_min: "sensible", temperature_max_c: 26 })).toBe("jusqu'à 26 °C, dès qu'il y a un peu de vent");
    expect(conditionsEnClair({ dehors: true, temperature_min_c: 28 })).toBe("dehors, à partir de 28 °C");
    expect(conditionsEnClair({ dehors: false, temperature_min_c: 10, temperature_max_c: 18, vent_min: "fort" })).toBe("à l'intérieur, entre 10 et 18 °C, par vent fort");
    expect(conditionsEnClair({ humidite_min_pct: 65, moment: ["nuit", "soir"], occasion: ["bureau"] })).toBe("humidité de 65 % ou plus, le soir ou la nuit, pour : bureau");
  });

  it("dit l'effet et pose la question", () => {
    expect(effetEnClair({ si: {}, effet: "ecarter", raison: "x" })).toBe("Écarté des propositions");
    expect(effetEnClair({ si: {}, effet: "malus", points: -15, raison: "x" })).toBe("−15 points");
    expect(effetEnClair({ si: {}, effet: "dosage", dosage: "1 spray", raison: "x" })).toBe("Dosage : 1 spray");
    expect(questionDeLaRegle("ecarter", { temperature_max_c: 26, vent_min: "sensible" })).toBe("Ne plus proposer ce parfum jusqu'à 26 °C, dès qu'il y a un peu de vent ?");
    expect(questionDeLaRegle("dosage", { dehors: true, temperature_min_c: 30 }, "1–2 sprays")).toBe("Passer à 1–2 sprays dehors, à partir de 30 °C ?");
    expect(questionDeLaRegle("malus", { dehors: true, temperature_max_c: 11 })).toBe("Lui retirer 15 points dehors, jusqu'à 11 °C ?");
    expect(questionDeLaRegle("malus", {}, undefined, -20)).toBe("Lui retirer 20 points dans tous les cas ?");
  });

  it("retire un spray au dosage conseillé, sans descendre sous un", () => {
    expect(unSprayDeMoins("2–3")).toBe("1–2 sprays");
    expect(unSprayDeMoins("4")).toBe("3 sprays");
    expect(unSprayDeMoins("2")).toBe("1 spray");
    expect(unSprayDeMoins("1–2")).toBe("1 spray");
    expect(unSprayDeMoins("5–6 (+ retouche dans la journée)")).toBe("4–5 sprays");
    expect(unSprayDeMoins("1–2 touches")).toBe("1 touche");
    expect(unSprayDeMoins("1")).toBeNull();
    expect(unSprayDeMoins("1 touche")).toBeNull();
    expect(unSprayDeMoins("peu adapté")).toBeNull();
  });
});

describe("la règle proposée après un retour du Journal", () => {
  const dubai: JourPorte = { date: "2026-12-12", temperature: 24.4, vent: "sensible", dedans: false, occasion: null };
  const jour = (x: string) => `le ${x}`.replace("le 2026-12-12", "12 décembre 2026");

  it("« trop frais » : cette température ou moins, avec le vent du jour", () => {
    expect(conditionsDuJour("trop_frais", dubai)).toEqual({ temperature_max_c: 24, vent_min: "sensible" });
    expect(conditionsDuJour("trop_frais", { ...dubai, vent: "calme" })).toEqual({ temperature_max_c: 24 });
    expect(conditionsDuJour("trop_frais", { ...dubai, vent: null })).toEqual({ temperature_max_c: 24 });
    // Porté dedans : le vent n'y est pour rien, et la règle ne vaut que dedans.
    expect(conditionsDuJour("trop_frais", { ...dubai, dedans: true })).toEqual({ dehors: false, temperature_max_c: 24 });
  });

  it("« trop lourd » et « trop fort » : cette température ou plus, là où je l'ai porté", () => {
    expect(conditionsDuJour("trop_lourd", { ...dubai, temperature: 31 })).toEqual({ dehors: true, temperature_min_c: 31 });
    expect(conditionsDuJour("trop_fort", { ...dubai, temperature: 31, dedans: true })).toEqual({ dehors: false, temperature_min_c: 31 });
    expect(conditionsDuJour("trop_lourd", { ...dubai, temperature: null })).toEqual({ dehors: true });
  });

  it("« on ne me sentait pas » : le lieu du jour ; dehors, cette température ou moins, et le vent seulement s'il était fort", () => {
    const rouen: JourPorte = { date: "2026-12-16", temperature: 10.6, vent: "sensible", dedans: false, occasion: null };
    expect(conditionsDuJour("pas_senti", rouen)).toEqual({ dehors: true, temperature_max_c: 11 });
    expect(conditionsDuJour("pas_senti", { ...rouen, vent: "fort" })).toEqual({ dehors: true, temperature_max_c: 11, vent_min: "fort" });
    expect(conditionsDuJour("pas_senti", { ...rouen, temperature: null })).toEqual({ dehors: true });
    // Porté à l'intérieur : la météo n'y est pour rien, la règle ne vaut que dedans.
    expect(conditionsDuJour("pas_senti", { ...rouen, vent: "fort", dedans: true })).toEqual({ dehors: false });
    expect(raisonDuRetour("pas_senti", rouen, (x) => x.replace("2026-12-16", "16 décembre 2026"))).toBe("Retour du 16 décembre 2026 : on ne me sentait pas (11 °C, un peu de vent, dehors).");
  });

  it("« on ne me sentait pas » propose un malus de 15 points : le parfum reste dans le classement, 15 points plus bas ce jour-là", () => {
    const rouen: JourPorte = { date: "2026-12-16", temperature: 11, vent: "sensible", dedans: false, occasion: null };
    const si = conditionsDuJour("pas_senti", rouen);
    const regle = { si, effet: "malus" as const, points: MALUS_PENALISER, raison: raisonDuRetour("pas_senti", rouen, (x) => x) };
    expect(MALUS_PENALISER).toBe(-15);
    expect(reglePeauSchema.safeParse(regle).success).toBe(true);
    expect(reglePeauSchema.safeParse({ si, effet: "ecarter", raison: regle.raison }).success).toBe(true);
    const id = "matiere-premiere-vanilla-powder";
    const ctx: Contexte = { temperature: 11, humidite: 85, vent: "sensible", moment: "jour", occasion: null, dedans: false };
    const sans = recommander(db, ctx, donneesPersoVides("2026-12-17")).classement.find((x) => x.parfum.id === id)!;
    const perso = donneesPersoVides("2026-12-17");
    perso.regles[id] = [regle];
    const avec = recommander(db, ctx, perso);
    expect(avec.ecartes.map((x) => x.parfum.id)).not.toContain(id);
    expect(avec.classement.find((x) => x.parfum.id === id)!.score).toBe(sans.score - 15);
    // Au-dessus de la température du jour, ou à l'intérieur, la règle ne joue plus.
    expect(recommander(db, { ...ctx, temperature: 14 }, perso).classement.find((x) => x.parfum.id === id)!.detail.regle_peau).toBeUndefined();
    expect(recommander(db, { ...ctx, dedans: true }, perso).classement.find((x) => x.parfum.id === id)!.detail.regle_peau).toBeUndefined();
  });

  it("la raison garde la date et les conditions du jour", () => {
    expect(raisonDuRetour("trop_frais", dubai, jour)).toBe("Retour du 12 décembre 2026 : trop frais, trop froid (24 °C, un peu de vent, dehors).");
    expect(raisonDuRetour("trop_fort", { ...dubai, dedans: true }, jour)).toBe("Retour du 12 décembre 2026 : trop fort (24 °C, à l'intérieur).");
  });

  it("les règles ainsi préparées sont valides, et « Oui, l'écarter » sort bien le parfum ce jour-là", () => {
    for (const retour of ["trop_frais", "trop_lourd", "trop_fort"] as const) {
      const si = conditionsDuJour(retour, dubai);
      const raison = raisonDuRetour(retour, dubai, jour);
      expect(reglePeauSchema.safeParse({ si, effet: "ecarter", raison }).success).toBe(true);
      expect(reglePeauSchema.safeParse({ si, effet: "malus", points: MALUS_PENALISER, raison }).success).toBe(true);
      const perso = donneesPersoVides("2026-12-13");
      perso.regles["mfk-grand-soir"] = [{ si, effet: "ecarter", raison }];
      const ctx: Contexte = { temperature: 24, humidite: 50, vent: "sensible", moment: "jour", occasion: null, dedans: false };
      expect(recommander(db, ctx, perso).ecartes.map((x) => x.parfum.id)).toContain("mfk-grand-soir");
    }
  });
});

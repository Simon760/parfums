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
const scenarios = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.2.json", "utf8")).tests_moteur.scenarios as {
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
      // Les six rubriques demandées sont toujours là, même à zéro.
      expect(lignes.map((l) => l.rubrique)).toEqual(expect.arrayContaining(["Température", "Vent", "Occasion", "Moment", "Mes goûts", "Mon appréciation"]));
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

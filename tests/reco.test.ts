import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { groupeDe } from "../src/domaine/familles";
import { historiqueVide, recommander, type Contexte } from "../src/domaine/reco";

const rapport = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8")));
const db = rapport.catalogue!;

const noms = (liste: { parfum: { nom: string } }[]) => liste.map((x) => x.parfum.nom);
const rang = (liste: { parfum: { nom: string } }[], nom: string) => noms(liste).indexOf(nom) + 1;

const dubaiCanicule: Contexte = { temperature: 40, humidite: 60, vent: 12, moment: "jour", occasion: "quotidien", dedans: false, ville: "Dubaï" };
const dubaiVent: Contexte = { temperature: 24, humidite: 50, vent: 28, moment: "jour", occasion: "bureau", dedans: false, ville: "Dubaï" };
const dubaiCalme: Contexte = { ...dubaiVent, vent: 8 };
const dubaiSoireeDedans: Contexte = { temperature: 41, humidite: null, vent: null, moment: "soir", occasion: "soiree", dedans: true, ville: "Dubaï" };
const rouenHiver: Contexte = { temperature: 3, humidite: 85, vent: 20, moment: "soir", occasion: "soiree", dedans: false, ville: "Rouen" };
const scenarios = [dubaiCanicule, dubaiVent, dubaiCalme, dubaiSoireeDedans, rouenHiver];

describe("moteur « Que porter ? » — scénarios du brief (base livrée, journal vide)", () => {
  it("la base livrée est valide", () => {
    expect(rapport.erreurs).toEqual([]);
  });

  it("Dubaï, 40 °C, jour, quotidien, dehors : les frais d'été, aucune puissance 4 dans les cinq premiers", () => {
    const r = recommander(db, dubaiCanicule);
    expect(noms(r.propositions)).toContain("Afternoon Swim");
    expect(noms(r.propositions)).toContain("Pacific Chill");
    expect(r.classement.slice(0, 5).every((x) => x.parfum.performance.puissance < 4)).toBe(true);
  });

  it("Dubaï, 24 °C, vent 28, bureau : Bois Impérial premier, D'Or Trésor hors des dix premiers", () => {
    const r = recommander(db, dubaiVent);
    expect(r.propositions[0]!.parfum.nom).toBe("Bois Impérial");
    expect(rang(r.classement, "D'Or Trésor")).toBeGreaterThan(10);
    const dorTresor = r.classement.find((x) => x.parfum.id === "ibraq-dor-tresor")!;
    expect(dorTresor.facteurs.some((f) => f.cle === "ajustement" && f.points === -20)).toBe(true);
  });

  it("Dubaï, 24 °C, vent 8, bureau : D'Or Trésor dans les trois", () => {
    const r = recommander(db, dubaiCalme);
    expect(noms(r.propositions)).toContain("D'Or Trésor");
  });

  it("Dubaï, 41 °C, soirée, dedans : les parfums chauds reviennent, Afternoon Swim dans le dernier tiers", () => {
    const r = recommander(db, dubaiSoireeDedans);
    expect(noms(r.propositions)).toContain("Safari Extreme");
    expect(noms(r.propositions)).toContain("Oud Voyager");
    expect(rang(r.classement, "Afternoon Swim")).toBeGreaterThan((r.classement.length * 2) / 3);
  });

  it("Rouen, 3 °C, soirée, dehors : trois parfums chauds, Afternoon Swim dernier ou presque", () => {
    const r = recommander(db, rouenHiver);
    const attendus = ["Safari Extreme", "Oud Royal", "Grand Soir", "Ambre Supermassive", "Encens Cuivre", "Babycat"];
    for (const nom of noms(r.propositions)) expect(attendus).toContain(nom);
    expect(rang(r.classement, "Afternoon Swim")).toBeGreaterThanOrEqual(r.classement.length - 2);
  });

  it("aucune huile proposée seule, Arab Abaya jamais proposé", () => {
    const moments = ["jour", "soir", "nuit"] as const;
    for (const base of scenarios) {
      for (const moment of moments) {
        for (const dedans of [true, false]) {
          const r = recommander(db, { ...base, moment, dedans });
          expect(r.classement.some((x) => x.parfum.format === "huile")).toBe(false);
          expect(noms(r.classement)).not.toContain("Arab Abaya");
        }
      }
    }
  });
});

describe("moteur « Que porter ? » — règles", () => {
  it("les trois propositions couvrent au moins deux grandes familles", () => {
    for (const ctx of scenarios) {
      const r = recommander(db, ctx);
      expect(r.propositions).toHaveLength(3);
      expect(new Set(r.propositions.map((x) => groupeDe(x.parfum.id).id)).size).toBeGreaterThanOrEqual(2);
    }
  });

  it("propose trois parfums, quatre autres options et deux à éviter, sans doublon", () => {
    const r = recommander(db, dubaiCalme);
    const tous = [...r.propositions, ...r.autres, ...r.aEviter].map((x) => x.parfum.id);
    expect(r.autres).toHaveLength(4);
    expect(r.aEviter).toHaveLength(2);
    expect(new Set(tous).size).toBe(tous.length);
    expect(r.aEviter[0]!.score).toBeLessThanOrEqual(r.aEviter[1]!.score);
  });

  it("chaque proposition a deux ou trois raisons, dont la température", () => {
    const r = recommander(db, dubaiCanicule);
    for (const p of r.propositions) {
      expect(p.raisons.length).toBeGreaterThanOrEqual(2);
      expect(p.raisons.length).toBeLessThanOrEqual(3);
      expect(p.raisons[0]!.texte).toMatch(/°C/);
    }
  });

  it("l'adéquation reste entre 0 et 100", () => {
    for (const ctx of scenarios) {
      for (const p of recommander(db, ctx).classement) {
        expect(p.adequation).toBeGreaterThanOrEqual(0);
        expect(p.adequation).toBeLessThanOrEqual(100);
      }
    }
  });

  it("choisit le dosage du bon contexte", () => {
    expect(recommander(db, dubaiCanicule).propositions[0]!.dosage.contexte).toBe("exterieur_chaud");
    expect(recommander(db, dubaiCalme).propositions[0]!.dosage.contexte).toBe("doux_ou_climatise");
    expect(recommander(db, rouenHiver).propositions[0]!.dosage.contexte).toBe("froid");
    expect(recommander(db, dubaiSoireeDedans).propositions[0]!.dosage.contexte).toBe("doux_ou_climatise");
  });

  it("propose le layering validé Merauke + Bois Impérial quand il s'y prête", () => {
    const r = recommander(db, dubaiVent);
    const boisImperial = r.propositions.find((x) => x.parfum.id === "essential-parfums-bois-imperial")!;
    expect(boisImperial.layering?.partenaire.id).toBe("huile-oud-merauke");
    expect(boisImperial.layering?.combo.statut).toBe("valide");
  });

  it("ne propose jamais un layering « à éviter »", () => {
    for (const ctx of scenarios) {
      for (const p of recommander(db, ctx).propositions) {
        expect(p.layering?.combo.statut).not.toBe("a_eviter");
      }
    }
  });

  it("applique un malus à un parfum porté dans les deux derniers jours", () => {
    const sans = recommander(db, dubaiCalme, historiqueVide("2026-12-12"));
    const avec = recommander(db, dubaiCalme, {
      ...historiqueVide("2026-12-12"),
      dernierPort: { "ibraq-dor-tresor": "2026-12-11" },
    });
    const score = (r: typeof sans) => r.classement.find((x) => x.parfum.id === "ibraq-dor-tresor")!.score;
    expect(score(avec)).toBe(score(sans) - 8);
  });

  it("applique un ajustement créé dans l'app, et affiche sa raison", () => {
    const r = recommander(db, dubaiCalme, {
      ...historiqueVide("2026-12-12"),
      ajustements: {
        "hm-silk-stone": [{ si: { dehors: true, temperature_min_c: 20 }, points: -30, raison: "Trop discret dehors." }],
      },
    });
    const silkStone = r.classement.find((x) => x.parfum.id === "hm-silk-stone")!;
    expect(silkStone.facteurs.some((f) => f.cle === "ajustement" && f.points === -30)).toBe(true);
    expect(silkStone.raisons.map((f) => f.texte)).toContain("Trop discret dehors.");
    expect(noms(r.propositions)).not.toContain("Silk Stone");
  });

  it("à score égal, la note personnelle départage", () => {
    const sans = recommander(db, dubaiVent);
    const ex = sans.classement.filter((x) => x.score === sans.classement[2]!.score);
    expect(ex.length).toBeGreaterThan(1);
    const dernier = ex[ex.length - 1]!.parfum.id;
    const avec = recommander(db, dubaiVent, { ...historiqueVide(), notePerso: { [dernier]: 5 } });
    const exAvec = avec.classement.filter((x) => x.score === ex[0]!.score);
    expect(exAvec[0]!.parfum.id).toBe(dernier);
  });

  it("sans occasion, aucun point d'occasion n'est compté", () => {
    const r = recommander(db, { ...dubaiCalme, occasion: null });
    expect(r.classement.every((x) => x.facteurs.every((f) => f.cle !== "occasion"))).toBe(true);
  });
});

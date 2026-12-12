import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { puissanceUtilisee } from "../src/domaine/notes";
import {
  bandeDe,
  conditionsReunies,
  donneesPersoVides,
  niveauDeVent,
  recommander,
  temperatureRessentie,
  type Contexte,
  type DonneesPerso,
  type Resultat,
} from "../src/domaine/reco";
import type { Conditions, Moment, NiveauVent, Occasion, Parfum } from "../src/domaine/schema";

const rapport = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8")));
const db = rapport.catalogue!;

/** Résultats attendus du moteur v2, livrés avec la mise à jour 1.2 (calculés par la référence Python). */
interface Scenario {
  id: string;
  libelle: string;
  entree: {
    temperature_c: number;
    humidite_pct: number;
    vent_moyen_kmh: number;
    rafales_kmh: number;
    moment: Moment;
    occasion: Occasion | null;
    lieu: "dehors" | "dedans";
  };
  attendu: {
    niveau_vent: NiveauVent;
    temperature_ressentie_c: number;
    bande: string;
    top3: { id: string; score: number }[];
    ecartes_par_regle_peau: string[];
    classement_complet: { id: string; score: number }[];
    detail_des_points?: Record<string, Record<string, number>>;
  };
}
const attendus = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.2.json", "utf8")).tests_moteur as {
  niveau_de_vent: { vent_moyen_kmh: number; rafales_kmh: number; niveau: NiveauVent }[];
  puissance_avec_impression: { puissance_de_la_fiche: 1 | 2 | 3 | 4; mon_sillage: number | null; ma_projection: number | null; puissance_utilisee: number }[];
  scenarios: Scenario[];
};

function contexteDe(e: Scenario["entree"]): Contexte {
  return {
    temperature: e.temperature_c,
    humidite: e.humidite_pct,
    vent: niveauDeVent(db, e.vent_moyen_kmh, e.rafales_kmh)!,
    moment: e.moment,
    occasion: e.occasion,
    dedans: e.lieu === "dedans",
  };
}

const scores = (liste: { parfum: Parfum; score: number }[]) => liste.map((x) => ({ id: x.parfum.id, score: x.score }));
const parId = (id: string) => db.parfums.find((p) => p.id === id)!;

/** Tous les endroits où un parfum peut être proposé. */
function idsProposes(r: Resultat): string[] {
  return [...r.propositions, ...r.autres, ...r.classement, ...r.aEviter].map((x) => x.parfum.id);
}

/** Un contexte qui réunit les conditions d'une règle. */
function contexteQuiReunit(si: Conditions, dedans = si.dehors === false): Contexte {
  return {
    temperature: si.temperature_max_c ?? si.temperature_min_c ?? 20,
    humidite: si.humidite_min_pct ?? 50,
    vent: si.vent_min ?? "calme",
    moment: si.moment?.[0] ?? "jour",
    occasion: si.occasion?.[0] ?? null,
    dedans,
  };
}

const casSignale = contexteDe(attendus.scenarios.find((s) => s.id === "cas-signale-12-dec")!.entree);
const avec = (m: Partial<DonneesPerso>): DonneesPerso => ({ ...donneesPersoVides("2026-12-12"), ...m });

describe("moteur v2 — niveau de vent", () => {
  it("la base 1.2.0 est valide", () => {
    expect(rapport.erreurs).toEqual([]);
    expect(db.meta.version).toBe("1.2.0");
  });

  it.each(attendus.niveau_de_vent)("vent moyen $vent_moyen_kmh km/h, rafales $rafales_kmh km/h : $niveau", (cas) => {
    expect(niveauDeVent(db, cas.vent_moyen_kmh, cas.rafales_kmh)).toBe(cas.niveau);
  });

  it("couvre les neuf couples livrés, et ne devine rien sans relevé", () => {
    expect(attendus.niveau_de_vent).toHaveLength(9);
    expect(niveauDeVent(db, null, null)).toBeNull();
    expect(niveauDeVent(db, null, 18)).toBe("sensible");
    expect(niveauDeVent(db, 26, null)).toBe("fort");
  });
});

describe("moteur v2 — puissance utilisée selon mon impression", () => {
  it.each(attendus.puissance_avec_impression)(
    "fiche $puissance_de_la_fiche, mon sillage $mon_sillage, ma projection $ma_projection : $puissance_utilisee",
    (cas) => {
      const parfum = structuredClone(db.parfums[0]!);
      parfum.performance.puissance = cas.puissance_de_la_fiche;
      const peau = cas.mon_sillage === null && cas.ma_projection === null ? null : { tenue: null, sillage: cas.mon_sillage, projection: cas.ma_projection };
      expect(puissanceUtilisee(parfum, peau)).toBe(cas.puissance_utilisee);
    },
  );
});

describe("moteur v2 — les quinze scénarios (base 1.2.0, goûts par défaut, journal vide, aucune impression)", () => {
  it("les quinze scénarios sont là", () => {
    expect(attendus.scenarios).toHaveLength(15);
  });

  describe.each(attendus.scenarios)("$libelle", (s) => {
    const ctx = contexteDe(s.entree);
    const r = recommander(db, ctx);

    it("niveau de vent, température ressentie et bande", () => {
      expect(ctx.vent).toBe(s.attendu.niveau_vent);
      expect(temperatureRessentie(db, ctx)).toBeCloseTo(s.attendu.temperature_ressentie_c, 10);
      expect(r.bande).toBe(s.attendu.bande);
      expect(bandeDe(db, r.temperatureRessentie)).toBe(s.attendu.bande);
    });

    it("les trois propositions et leur score", () => {
      expect(scores(r.propositions)).toEqual(s.attendu.top3);
    });

    it("les parfums écartés par une règle peau", () => {
      expect(r.ecartes.map((x) => x.parfum.id)).toEqual(s.attendu.ecartes_par_regle_peau);
      for (const id of s.attendu.ecartes_par_regle_peau) expect(idsProposes(r)).not.toContain(id);
    });

    it("le classement complet, scores compris", () => {
      expect(scores(r.classement)).toEqual(s.attendu.classement_complet);
    });

    it("chaque score est la somme de ses termes, tous entiers", () => {
      for (const x of r.classement) {
        const termes = Object.values(x.detail);
        expect(termes.every(Number.isInteger)).toBe(true);
        expect(termes.reduce((a, b) => a + b, 0)).toBe(x.score);
        // Ce qui s'affiche derrière « Pourquoi ? » raconte le même total.
        expect(x.detail.base + x.facteurs.reduce((a, f) => a + f.points, 0)).toBe(x.score);
      }
    });

    it("aucune huile, aucun parfum en pause", () => {
      for (const id of idsProposes(r)) {
        const p = parId(id);
        expect(p.format).not.toBe("huile");
        expect(p.perso.reco).toBe("normal");
      }
    });
  });

  it("le cas du 12 décembre : le détail des points de chaque parfum", () => {
    const s = attendus.scenarios.find((x) => x.id === "cas-signale-12-dec")!;
    const r = recommander(db, contexteDe(s.entree));
    const details = s.attendu.detail_des_points!;
    expect(Object.keys(details).length).toBeGreaterThan(0);
    for (const [id, attendu] of Object.entries(details)) {
      expect(r.classement.find((x) => x.parfum.id === id)!.detail, id).toEqual(attendu);
    }
  });

  it("le 12 décembre à Dubaï : D'Or Trésor n'est plus proposé, et figure dans « à éviter » avec sa raison", () => {
    const r = recommander(db, casSignale);
    expect(idsProposes(r)).not.toContain("ibraq-dor-tresor");
    const ecarte = r.ecartes.find((x) => x.parfum.id === "ibraq-dor-tresor")!;
    expect(ecarte.raison).toBe("Retour peau : paraît trop « froid » par 24 °C avec du vent.");
  });

  it("par 25 °C sans vent, D'Or Trésor redevient proposable", () => {
    const r = recommander(db, { ...casSignale, vent: "calme" });
    expect(r.ecartes).toEqual([]);
    expect(r.propositions.map((x) => x.parfum.id)).toContain("ibraq-dor-tresor");
  });
});

describe("moteur v2 — une proposition ne contredit jamais un retour de Simon", () => {
  const regles = db.parfums.flatMap((p) => p.perso.regles_peau.filter((r) => r.effet === "ecarter").map((regle) => ({ p, regle })));

  it("la base livre au moins une règle « écarter »", () => {
    expect(regles.length).toBeGreaterThan(0);
  });

  it.each(regles.map((x) => ({ nom: x.p.nom, ...x })))("$nom : écarté dès que les conditions de sa règle sont réunies", ({ p, regle }) => {
    // Sans condition « dehors », la règle vaut aussi à l'intérieur : on essaie les deux.
    const lieux = regle.si.dehors === undefined ? [false, true] : [regle.si.dehors === false];
    for (const dedans of lieux) {
      const ctx = contexteQuiReunit(regle.si, dedans);
      expect(conditionsReunies(regle.si, ctx)).toBe(true);
      const r = recommander(db, ctx);
      expect(idsProposes(r)).not.toContain(p.id);
      expect(r.ecartes.map((x) => x.parfum.id)).toContain(p.id);
      for (const prop of r.propositions) expect(prop.layering?.partenaire.id).not.toBe(p.id);
    }
  });

  it("une règle « dosage » remplace le dosage affiché : Musc Nurāsana dehors par 30 °C", () => {
    const chaud = recommander(db, { ...casSignale, temperature: 30 }).classement.find((x) => x.parfum.id === "crivelli-musc-nurasana")!;
    expect(chaud.dosage.sprays).toBe("1 spray");
    expect(chaud.dosage.regle?.raison).toContain("Dubaï");
    const doux = recommander(db, casSignale).classement.find((x) => x.parfum.id === "crivelli-musc-nurasana")!;
    expect(doux.dosage.regle).toBeNull();
    expect(doux.dosage.sprays).toBe(parId("crivelli-musc-nurasana").usage.dosage_sprays.doux_ou_climatise);
  });

  it("chaque proposition porte les retours peau de sa fiche", () => {
    const r = recommander(db, casSignale);
    for (const x of r.classement) expect(x.retoursPeau).toEqual(x.parfum.perso.retour_peau);
  });
});

describe("moteur v2 — mes données de l'app passent devant la base", () => {
  const premier = recommander(db, casSignale).propositions[0]!.parfum.id;

  it("une règle créée dans l'app écarte le parfum, avec sa raison", () => {
    const perso = avec({ regles: { [premier]: [{ si: { temperature_max_c: 26 }, effet: "ecarter", raison: "Trop lourd ce jour-là." }] } });
    const r = recommander(db, casSignale, perso);
    expect(idsProposes(r)).not.toContain(premier);
    expect(r.ecartes.find((x) => x.parfum.id === premier)?.raison).toBe("Trop lourd ce jour-là.");
  });

  it("une règle « malus » retire ses points et s'affiche", () => {
    const sans = recommander(db, casSignale).classement.find((x) => x.parfum.id === premier)!;
    const perso = avec({ regles: { [premier]: [{ si: {}, effet: "malus", points: -15, raison: "Trop fort au bureau." }] } });
    const avecMalus = recommander(db, casSignale, perso).classement.find((x) => x.parfum.id === premier)!;
    expect(avecMalus.score).toBe(sans.score - 15);
    expect(avecMalus.detail.regle_peau).toBe(-15);
    expect(avecMalus.raisons.some((f) => f.perso && f.texte === "Trop fort au bureau.")).toBe(true);
  });

  it("mon appréciation saisie dans l'app remplace celle de la base : (appréciation − 3) × 6 points", () => {
    const base = recommander(db, casSignale).classement.find((x) => x.parfum.id === premier)!;
    expect(base.detail.appreciation).toBe(12);
    for (const [note, points] of [[1, -12], [2, -6], [3, 0], [4, 6], [5, 12]] as const) {
      const r = recommander(db, casSignale, avec({ appreciation: { [premier]: note } }));
      const x = r.classement.find((y) => y.parfum.id === premier)!;
      expect(x.detail.appreciation).toBe(points);
      expect(x.score).toBe(base.score - 12 + points);
    }
  });

  it("changer une valeur de ma grille de goûts change le classement aussitôt", () => {
    const avant = recommander(db, casSignale);
    const grille = structuredClone(db.preferences.grille);
    for (const famille of Object.keys(grille)) grille[famille]!.doux = famille === "frais" ? 2 : -2;
    const apres = recommander(db, casSignale, avec({ grille }));
    expect(scores(apres.classement)).not.toEqual(scores(avant.classement));
    expect(apres.propositions[0]!.parfum.id).not.toBe(avant.propositions[0]!.parfum.id);
    for (const x of apres.classement) expect(Math.abs(x.detail.gouts)).toBeLessThanOrEqual(15);
  });

  it("un ajustement de goûts coupé ne joue plus", () => {
    const soir: Contexte = { ...casSignale, moment: "soir", vent: "calme" };
    const actif = recommander(db, soir);
    const coupe = recommander(db, soir, avec({ modificateursCoupes: ["soir"] }));
    const id = "mfk-grand-soir";
    expect(coupe.classement.find((x) => x.parfum.id === id)!.detail.gouts).toBeLessThan(actif.classement.find((x) => x.parfum.id === id)!.detail.gouts);
  });

  it("mon sillage ou ma projection changent la puissance utilisée par le moteur", () => {
    const bureau: Contexte = { ...casSignale, occasion: "bureau" };
    const id = "crivelli-musc-nurasana";
    expect(parId(id).performance.puissance).toBe(4);
    const fiche = recommander(db, bureau).classement.find((x) => x.parfum.id === id)!;
    expect(fiche.detail.puissance).toBe(-10);
    const leger = recommander(db, bureau, avec({ impression: { [id]: { tenue: null, sillage: 6.5, projection: null } } }));
    expect(leger.classement.find((x) => x.parfum.id === id)!.detail.puissance).toBe(0);
    // Dans l'autre sens : un parfum modéré que je trouve très fort est pénalisé au bureau.
    const autre = "essential-parfums-bois-imperial";
    expect(recommander(db, bureau).classement.find((x) => x.parfum.id === autre)!.detail.puissance).toBe(0);
    const fort = recommander(db, bureau, avec({ impression: { [autre]: { tenue: null, sillage: 9, projection: 8.5 } } }));
    expect(fort.classement.find((x) => x.parfum.id === autre)!.detail.puissance).toBe(-10);
  });

  it("porté hier ou avant-hier : −8 points ; porté aujourd'hui : rien", () => {
    const base = recommander(db, casSignale).classement.find((x) => x.parfum.id === premier)!.score;
    const score = (date: string) => recommander(db, casSignale, avec({ dernierPort: { [premier]: date } })).classement.find((x) => x.parfum.id === premier)!.score;
    expect(score("2026-12-11")).toBe(base - 8);
    expect(score("2026-12-10")).toBe(base - 8);
    expect(score("2026-12-12")).toBe(base);
    expect(score("2026-12-01")).toBe(base);
  });

  it("à score et appréciation égaux, le moins récemment porté passe devant", () => {
    const r = recommander(db, casSignale);
    const paire = r.classement.flatMap((x, i) => {
      const y = r.classement[i + 1];
      const egal = y && y.score === x.score && (x.parfum.perso.appreciation ?? 0) === (y.parfum.perso.appreciation ?? 0);
      return egal ? [[x.parfum.id, y.parfum.id] as const] : [];
    })[0];
    expect(paire, "la base offre au moins une égalité dans ce scénario").toBeDefined();
    const [devant, derriere] = paire!;
    const apres = recommander(db, casSignale, avec({ dernierPort: { [devant]: "2026-11-01" } }));
    const rang = (id: string) => apres.classement.findIndex((x) => x.parfum.id === id);
    expect(rang(derriere)).toBeLessThan(rang(devant));
  });
});

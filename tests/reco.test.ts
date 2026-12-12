import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { puissanceUtilisee } from "../src/domaine/notes";
import {
  bandeDe,
  conditionsReunies,
  donneesPersoVides,
  niveauDeVent,
  contexteDosage,
  recommander,
  temperatureDeReference,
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
  return [...r.propositions, ...r.compatibles, ...r.moinsAdaptes, ...r.classement, ...r.aEviter].map((x) => x.parfum.id);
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

describe("moteur v2 — mon ressenti du climat d'une ville (25 °C à Dubaï ne sont pas 25 °C en France)", () => {
  const dubai = (temperature: number, m: Partial<Contexte> = {}): Contexte => ({ temperature, humidite: 50, vent: "calme", moment: "jour", occasion: null, dedans: false, decalage: 8, ...m });
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;
  const texteTemperature = (r: Resultat, id: string) => ligne(r, id).facteurs.find((f) => f.cle === "temperature")!.texte;

  it("sans décalage, ou avec un décalage de 0, rien ne change : c'est l'hypothèse des quinze scénarios", () => {
    for (const s of attendus.scenarios) {
      const ctx = contexteDe(s.entree);
      const r = recommander(db, { ...ctx, decalage: 0 });
      expect(scores(r.classement)).toEqual(s.attendu.classement_complet);
      expect(r.temperatureDeReference).toBe(r.temperatureRessentie);
      expect(r.classement.map((x) => x.facteurs)).toEqual(recommander(db, ctx).classement.map((x) => x.facteurs));
    }
  });

  it("25 °C à Dubaï comptent pour 17 °C : la bande est « frais », plus « doux »", () => {
    const r = recommander(db, dubai(25));
    expect(r.temperatureRessentie).toBe(25);
    expect(r.temperatureDeReference).toBe(17);
    expect(r.bande).toBe("frais");
    expect(recommander(db, { ...dubai(25), decalage: 0 }).bande).toBe("doux");
  });

  it("Afternoon Swim (24 à 45 °C sur sa fiche) ne devient juste qu'à partir de 32 °C à Dubaï", () => {
    const id = "lv-afternoon-swim";
    expect(parId(id).usage.temperature_ideale_c).toEqual({ min: 24, max: 45 });
    // Par 24 °C : 8° sous sa plage d'ici, et non plus « en bord de plage ».
    const frais = recommander(db, dubai(24));
    expect(ligne(frais, id).detail.temperature).toBe(-32);
    expect(texteTemperature(frais, id)).toBe("24 °C : 8° sous sa plage (à partir de 32 °C ici)");
    expect(ligne(recommander(db, { ...dubai(24), decalage: 0 }), id).detail.temperature).toBe(30);
    // À 31 °C, encore dessous ; à 32 °C, il entre dans sa plage.
    expect(ligne(recommander(db, dubai(31)), id).detail.temperature).toBe(-4);
    const chaud = recommander(db, dubai(32));
    expect(ligne(chaud, id).detail.temperature).toBe(30);
    expect(texteTemperature(chaud, id)).toBe("32 °C : en bord de sa plage idéale (32 °C et plus ici)");
  });

  it("un parfum de fraîcheur y reste dans sa plage plus haut : Grand Soir jusqu'à 30 °C", () => {
    const id = "mfk-grand-soir";
    expect(parId(id).usage.temperature_ideale_c.max).toBe(22);
    expect(ligne(recommander(db, dubai(27, { moment: "soir" })), id).detail.temperature).toBeGreaterThanOrEqual(30);
    const audessus = recommander(db, dubai(33, { moment: "soir" }));
    expect(ligne(audessus, id).detail.temperature).toBe(-12);
    expect(texteTemperature(audessus, id)).toBe("33 °C : 3° au-dessus de sa plage (jusqu'à 30 °C ici)");
  });

  it("ce qui tient au parfum lit toujours le vrai thermomètre : forte chaleur, dosage, règles peau", () => {
    // Forte chaleur à partir de 28 °C réels, même si 30 °C « comptent pour » 22.
    const r = recommander(db, dubai(30));
    expect(ligne(r, "mfk-grand-soir").facteurs.some((f) => f.cle === "chaleur" && f.points === -12)).toBe(true);
    expect(contexteDosage(db, dubai(30))).toBe("exterieur_chaud");
    // La règle de D'Or Trésor (jusqu'à 26 °C avec du vent) se lit sur la température réelle.
    expect(recommander(db, dubai(25, { vent: "sensible" })).ecartes.map((x) => x.parfum.id)).toContain("ibraq-dor-tresor");
    expect(recommander(db, dubai(27, { vent: "sensible" })).ecartes.map((x) => x.parfum.id)).not.toContain("ibraq-dor-tresor");
    // Les ajustements de goûts aussi : « chaleur humide » à partir de 26 °C réels.
    expect(conditionsReunies({ dehors: true, temperature_min_c: 26 }, dubai(27))).toBe(true);
  });

  it("dedans, c'est la température de la pièce qui compte : le décalage ne porte que sur le dehors", () => {
    const ctx = dubai(41, { dedans: true });
    expect(temperatureRessentie(db, ctx)).toBeCloseTo(0.85 * 22 + 0.15 * 41, 10);
    expect(temperatureDeReference(db, ctx)).toBeCloseTo(0.85 * 22 + 0.15 * 33, 10);
    const texte = texteTemperature(recommander(db, ctx), "essential-parfums-bois-imperial");
    // La plage reste celle de la fiche : dedans, c'est la température de référence qui est affichée.
    expect(texte).toBe("Intérieur (≈ 24 °C) : au cœur de sa plage idéale (3 à 34 °C)");
  });

  it("un décalage négatif fait l'inverse : 25 °C y comptent pour plus", () => {
    const r = recommander(db, { ...dubai(25), decalage: -3 });
    expect(r.temperatureDeReference).toBe(28);
    expect(r.bande).toBe("chaud");
  });

  it("le total reste la somme des termes, et chaque terme un entier", () => {
    for (const t of [18, 25, 32, 40]) {
      for (const x of recommander(db, dubai(t)).classement) {
        expect(Object.values(x.detail).reduce((s, n) => s + n, 0)).toBe(x.score);
        for (const n of Object.values(x.detail)) expect(Number.isInteger(n)).toBe(true);
      }
    }
  });
});

describe("moteur v2 — sous les trois, tous les parfums compatibles", () => {
  const cas: Contexte[] = [
    ...attendus.scenarios.map((s) => contexteDe(s.entree)),
    { temperature: 25, humidite: 55, vent: "calme", moment: "soir", occasion: "soiree", dedans: false, decalage: 8 },
    { temperature: 40, humidite: 50, vent: "calme", moment: "jour", occasion: null, dedans: false, decalage: 8 },
    { temperature: 33, humidite: 70, vent: "sensible", moment: "nuit", occasion: "rendez-vous", dedans: false, decalage: 8 },
  ];
  const ids = (liste: { parfum: Parfum }[]) => liste.map((x) => x.parfum.id);
  /** Ce que dit la fiche, relu sans passer par le moteur. */
  const coche = (p: Parfum, ctx: Contexte) => {
    const te = temperatureDeReference(db, ctx);
    const t = p.usage.temperature_ideale_c;
    return p.usage.moments.includes(ctx.moment) && t.min <= te && te <= t.max && (!ctx.occasion || p.usage.occasions.includes(ctx.occasion));
  };

  it("les trois, les compatibles et le reste se partagent tout le classement, sans doublon", () => {
    for (const ctx of cas) {
      const r = recommander(db, ctx);
      const partout = [...ids(r.propositions), ...ids(r.compatibles), ...ids(r.moinsAdaptes)];
      expect(new Set(partout).size).toBe(partout.length);
      expect([...partout].sort()).toEqual(ids(r.classement).sort());
      for (const x of r.ecartes) expect(partout).not.toContain(x.parfum.id);
    }
  });

  it("compatible : la fiche coche le moment, la plage de température et l'occasion choisie, rien d'autre", () => {
    for (const ctx of cas) {
      const r = recommander(db, ctx);
      for (const x of r.classement) expect(x.compatible, `${x.parfum.id} · ${JSON.stringify(ctx)}`).toBe(coche(x.parfum, ctx));
      for (const x of r.compatibles) expect(x.compatible).toBe(true);
      for (const x of r.moinsAdaptes) expect(x.compatible).toBe(false);
    }
  });

  it("aucun compatible n'est laissé de côté, et ils gardent l'ordre du classement", () => {
    for (const ctx of cas) {
      const r = recommander(db, ctx);
      const trois = new Set(ids(r.propositions));
      expect(ids(r.compatibles)).toEqual(ids(r.classement.filter((x) => x.compatible && !trois.has(x.parfum.id))));
      expect(ids(r.moinsAdaptes)).toEqual(ids(r.classement.filter((x) => !x.compatible && !trois.has(x.parfum.id))));
    }
  });

  it("« À éviter aujourd'hui » : les deux plus mal classés du reste, jamais un compatible, avec ce qui joue contre eux", () => {
    for (const ctx of cas) {
      const r = recommander(db, ctx);
      expect(ids(r.aEviter)).toEqual(ids(r.moinsAdaptes.slice(-2).reverse()));
      for (const x of r.aEviter) {
        expect(x.compatible).toBe(false);
        for (const f of x.raisons) expect(f.perso || f.points < 0).toBe(true);
      }
    }
  });

  it("sans occasion choisie, l'occasion ne compte pas ; en choisir une resserre la liste", () => {
    const soir: Contexte = { temperature: 25, humidite: 55, vent: "calme", moment: "soir", occasion: null, dedans: false, decalage: 8 };
    const libre = recommander(db, soir);
    const soiree = recommander(db, { ...soir, occasion: "soiree" });
    const tous = (r: Resultat) => r.classement.filter((x) => x.compatible);
    expect(tous(soiree).length).toBeLessThan(tous(libre).length);
    for (const x of tous(soiree)) {
      expect(x.parfum.usage.occasions).toContain("soiree");
      expect(ids(tous(libre))).toContain(x.parfum.id);
    }
  });

  it("le ressenti du climat compte : à Dubaï, Afternoon Swim n'est compatible qu'à partir de 32 °C", () => {
    const id = "lv-afternoon-swim";
    const jour = (temperature: number): Contexte => ({ temperature, humidite: 50, vent: "calme", moment: "jour", occasion: null, dedans: false, decalage: 8 });
    expect(ids(recommander(db, jour(25)).moinsAdaptes)).toContain(id);
    expect(recommander(db, jour(40)).classement.find((x) => x.parfum.id === id)!.compatible).toBe(true);
    // Un parfum du soir n'est jamais compatible le jour, quelle que soit la température.
    expect(recommander(db, jour(25)).classement.find((x) => x.parfum.id === "mfk-grand-soir")!.compatible).toBe(false);
  });
});

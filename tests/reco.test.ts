import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { puissanceUtilisee } from "../src/domaine/notes";
import {
  bandeDe,
  conditionsReunies,
  donneesPersoVides,
  dosageAuBureau,
  niveauDeVent,
  contexteDosage,
  pointsEtreSenti,
  recommander,
  temperatureDeReference,
  temperatureRessentie,
  type Contexte,
  type DonneesPerso,
  type Resultat,
} from "../src/domaine/reco";
import type { Conditions, Moment, NiveauEtreSenti, NiveauVent, Occasion, Parfum, Puissance } from "../src/domaine/schema";

const rapport = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8")));
const db = rapport.catalogue!;

/** Résultats attendus du moteur v3, livrés avec la mise à jour 1.3 (calculés par la référence Python). */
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
const attendus = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8")).tests_moteur as {
  niveau_de_vent: { vent_moyen_kmh: number; rafales_kmh: number; niveau: NiveauVent }[];
  puissance_avec_impression: { puissance_de_la_fiche: 1 | 2 | 3 | 4; mon_sillage: number | null; ma_projection: number | null; puissance_utilisee: number }[];
  points_etre_senti: { contexte: string; entree: Scenario["entree"]; niveau: NiveauEtreSenti; points_par_puissance: Record<"1" | "2" | "3" | "4", number> }[];
  niveaux_etre_senti: { scenario: string; niveau: NiveauEtreSenti; top3: { id: string; score: number }[]; rang_encens_cuivre: number }[];
  scenarios: Scenario[];
};
const PUISSANCES: Puissance[] = [1, 2, 3, 4];
const scenario = (id: string) => attendus.scenarios.find((s) => s.id === id)!;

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

describe("moteur v3 — niveau de vent", () => {
  it("la base 1.3.0 est valide, et son moteur est le v3", () => {
    expect(rapport.erreurs).toEqual([]);
    expect(db.meta.version).toBe("1.3.0");
    expect(db.regles_reco.version_moteur).toBe(3);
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

describe("moteur v3 — puissance utilisée selon mon impression", () => {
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

describe("moteur v3 — « être senti » : les points par puissance, lieu, météo et priorité", () => {
  it("six contextes, deux niveaux : douze tables", () => {
    expect(attendus.points_etre_senti).toHaveLength(12);
    expect(new Set(attendus.points_etre_senti.map((c) => c.contexte)).size).toBe(6);
  });

  it.each(attendus.points_etre_senti)("$contexte, priorité $niveau", (cas) => {
    const ctx = contexteDe(cas.entree);
    const obtenus = Object.fromEntries(PUISSANCES.map((pw) => [String(pw), pointsEtreSenti(db, pw, ctx, cas.niveau)]));
    expect(obtenus).toEqual(cas.points_par_puissance);
  });

  it("réglé sur « peu important », le terme vaut 0 partout", () => {
    for (const cas of attendus.points_etre_senti) {
      for (const pw of PUISSANCES) expect(Object.is(pointsEtreSenti(db, pw, contexteDe(cas.entree), "peu_important"), 0)).toBe(true);
    }
  });

  it("les demis s'arrondissent vers le haut : −4,5 donne −4, et −1,5 donne −1", () => {
    const froid = contexteDe(attendus.points_etre_senti.find((c) => c.contexte === "dehors_froid")!.entree);
    expect(pointsEtreSenti(db, 2, froid, "important")).toBe(-4);
    const chaleur = contexteDe(attendus.points_etre_senti.find((c) => c.contexte === "dehors_chaleur")!.entree);
    expect(pointsEtreSenti(db, 2, chaleur, "important")).toBe(-1);
  });

  it("la chaleur passe avant le vent fort ; le froid et le vent fort ne se cumulent pas", () => {
    const dehors = (temperature: number, vent: NiveauVent): Contexte => ({ temperature, humidite: 50, vent, moment: "jour", occasion: null, dedans: false });
    expect(pointsEtreSenti(db, 4, dehors(35, "fort"), "essentiel")).toBe(4);
    expect(pointsEtreSenti(db, 4, dehors(5, "fort"), "essentiel")).toBe(12);
    // Les seuils : forte chaleur à partir de 28 °C, froid en dessous de 12 °C.
    expect(pointsEtreSenti(db, 1, dehors(28, "calme"), "essentiel")).toBe(-6);
    expect(pointsEtreSenti(db, 1, dehors(27.9, "calme"), "essentiel")).toBe(-12);
    expect(pointsEtreSenti(db, 1, dehors(12, "calme"), "essentiel")).toBe(-12);
    expect(pointsEtreSenti(db, 1, dehors(11.9, "calme"), "essentiel")).toBe(-18);
    // Un vent « sensible » ne suffit pas.
    expect(pointsEtreSenti(db, 1, dehors(18, "sensible"), "essentiel")).toBe(-12);
  });

  it("c'est le vrai thermomètre qui joue, pas mon ressenti du climat de la ville", () => {
    const dubai: Contexte = { temperature: 30, humidite: 50, vent: "calme", moment: "jour", occasion: null, dedans: false, decalage: 8 };
    expect(pointsEtreSenti(db, 4, dubai, "essentiel")).toBe(4);
    expect(pointsEtreSenti(db, 4, { ...dubai, temperature: 18, decalage: 8 }, "essentiel")).toBe(8);
  });

  it("au bureau, une puissance 4 ne rapporte rien, dehors comme dedans ; les autres gardent leurs points", () => {
    const bureau = (dedans: boolean): Contexte => ({ temperature: 5, humidite: 80, vent: "calme", moment: "jour", occasion: "bureau", dedans });
    expect(pointsEtreSenti(db, 4, bureau(true), "essentiel")).toBe(0);
    expect(pointsEtreSenti(db, 4, bureau(false), "essentiel")).toBe(0);
    expect(pointsEtreSenti(db, 3, bureau(false), "essentiel")).toBe(6);
    expect(pointsEtreSenti(db, 1, bureau(true), "essentiel")).toBe(-8);
  });
});

describe("moteur v3 — « être senti » : les trois priorités sur le cas signalé à Rouen", () => {
  it.each(attendus.niveaux_etre_senti)("$scenario, priorité $niveau : Encens Cuivre au rang $rang_encens_cuivre", (cas) => {
    const r = recommander(db, contexteDe(scenario(cas.scenario).entree), avec({ etreSenti: cas.niveau }));
    expect(scores(r.propositions)).toEqual(cas.top3);
    expect(r.classement.findIndex((x) => x.parfum.id === "ojar-encens-cuivre") + 1).toBe(cas.rang_encens_cuivre);
  });

  it("les trois niveaux sont livrés, et sans réglage dans l'app c'est celui de la base (essentiel) qui joue", () => {
    expect(attendus.niveaux_etre_senti.map((c) => c.niveau)).toEqual(["peu_important", "important", "essentiel"]);
    expect(db.preferences.etre_senti.niveau).toBe("essentiel");
    const ctx = contexteDe(scenario("rouen-11-jour-dehors").entree);
    expect(scores(recommander(db, ctx, avec({ etreSenti: null })).classement)).toEqual(scores(recommander(db, ctx, avec({ etreSenti: "essentiel" })).classement));
  });

  it("changer le réglage change le classement aussitôt, et l'adéquation suit le nouveau maximum", () => {
    const ctx = contexteDe(scenario("rouen-11-jour-dehors").entree);
    const essentiel = recommander(db, ctx, avec({ etreSenti: "essentiel" }));
    const peu = recommander(db, ctx, avec({ etreSenti: "peu_important" }));
    expect(scores(peu.classement)).not.toEqual(scores(essentiel.classement));
    for (const x of peu.classement) expect(x.detail.etre_senti).toBe(0);
    for (const r of [essentiel, peu]) for (const x of r.classement) expect(x.adequation).toBeLessThanOrEqual(100);
  });
});

describe("moteur v3 — les vingt-deux scénarios (base 1.3.0, goûts par défaut, priorité essentiel, journal vide, aucune impression)", () => {
  it("les vingt-deux scénarios sont là : les quinze de la 1.2, recalculés, et sept à Rouen", () => {
    expect(attendus.scenarios).toHaveLength(22);
    expect(attendus.scenarios.filter((s) => s.id.startsWith("rouen-")).length).toBeGreaterThanOrEqual(7);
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

    it("« être senti » : chaque parfum reçoit les points de sa puissance, et la proposition dit laquelle", () => {
      for (const x of r.classement) {
        const pw = puissanceUtilisee(x.parfum, null);
        expect(x.projection).toEqual({ puissance: pw, surMaPeau: false });
        expect(x.detail.etre_senti, x.parfum.id).toBe(pointsEtreSenti(db, pw, ctx, "essentiel"));
        expect(x.facteurs.filter((f) => f.cle === "etre_senti")).toHaveLength(1);
      }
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

  it.each(["rouen-11-jour-dehors", "cas-signale-12-dec"])("%s : le détail des points de chaque parfum", (id) => {
    const s = scenario(id);
    const r = recommander(db, contexteDe(s.entree));
    const details = s.attendu.detail_des_points!;
    expect(Object.keys(details)).toHaveLength(r.classement.length);
    // Comme la référence, le moteur n'écrit « regle_peau » que lorsqu'une règle retire des points.
    for (const [parfum, attendu] of Object.entries(details)) {
      expect(r.classement.find((x) => x.parfum.id === parfum)!.detail, parfum).toEqual(attendu);
    }
    expect(details["ojar-encens-cuivre"]).toHaveProperty("etre_senti");
    expect(details["reef-33"]).toMatchObject({ regle_peau: -20 });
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
    // Il n'est plus dans les trois (ceux qui projettent passent devant), mais il est de nouveau dans la liste.
    expect([...r.propositions, ...r.compatibles].map((x) => x.parfum.id)).toContain("ibraq-dor-tresor");
  });
});

describe("moteur v3 — ce que la mise à jour 1.3 devait changer (et ne pas changer)", () => {
  const rouenJour = contexteDe(scenario("rouen-11-jour-dehors").entree);
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;
  const texteDe = (r: Resultat, id: string) => ligne(r, id).facteurs.find((f) => f.cle === "etre_senti")!.texte;
  const encens = "ojar-encens-cuivre";

  it("Rouen, 11 °C, en journée dehors : Encens Cuivre n'est plus dans les trois propositions", () => {
    const r = recommander(db, rouenJour);
    expect(r.propositions.map((x) => x.parfum.id)).not.toContain(encens);
    const x = ligne(r, encens);
    // Deux raisons s'additionnent : sa règle peau (dehors, 15 °C ou moins) et sa faible projection par temps froid.
    expect(x.detail.regle_peau).toBe(-15);
    expect(x.detail.etre_senti).toBe(-9);
    expect(x.raisons.some((f) => f.perso && f.texte.startsWith("Retour peau (Rouen, 15 déc. 2026)"))).toBe(true);
    expect(texteDe(r, encens)).toBe("Reste près de la peau, et il fait froid dehors");
    // Ceux qui passent devant se font sentir.
    for (const p of r.propositions) expect(p.projection.puissance).toBeGreaterThanOrEqual(3);
    expect(texteDe(r, "crivelli-musc-nurasana")).toBe("Projette fort, et il fait froid dehors");
  });

  it("le soir à l'intérieur, Encens Cuivre reste proposable : sa règle ne joue pas dedans", () => {
    const s = scenario("rouen-5-detente-dedans");
    const r = recommander(db, contexteDe(s.entree));
    const x = ligne(r, encens);
    expect(r.ecartes.map((e) => e.parfum.id)).not.toContain(encens);
    expect(x.detail.regle_peau).toBeUndefined();
    expect(x.detail.etre_senti).toBe(-2);
    expect(x.compatible).toBe(true);
    expect([...r.propositions, ...r.compatibles].map((p) => p.parfum.id)).toContain(encens);
    expect(r.classement.indexOf(x) + 1).toBe(5);
    expect(texteDe(r, encens)).toBe("Reste près de la peau, à l'intérieur");
  });

  it("la règle d'Encens Cuivre : dehors jusqu'à 15 °C, ni au-dessus, ni à l'intérieur", () => {
    const dehors = (temperature: number, dedans = false): Contexte => ({ temperature, humidite: 60, vent: "calme", moment: "soir", occasion: null, dedans });
    expect(ligne(recommander(db, dehors(15)), encens).detail.regle_peau).toBe(-15);
    expect(ligne(recommander(db, dehors(16)), encens).detail.regle_peau).toBeUndefined();
    expect(ligne(recommander(db, dehors(5, true)), encens).detail.regle_peau).toBeUndefined();
  });

  it("la règle de Reef 33 : 20 points de moins partout, avec sa raison", () => {
    for (const s of attendus.scenarios) {
      const x = ligne(recommander(db, contexteDe(s.entree)), "reef-33");
      expect(x.detail.regle_peau, s.id).toBe(-20);
      expect(x.raisons.some((f) => f.perso && f.texte.includes("il le sent à peine sur lui"))).toBe(true);
    }
  });

  it("Dubaï, 25 °C, rafales à 18 km/h : D'Or Trésor reste écarté", () => {
    const s = scenario("cas-signale-12-dec");
    expect(s.entree).toMatchObject({ temperature_c: 25, rafales_kmh: 18 });
    const r = recommander(db, { ...contexteDe(s.entree), decalage: 8 });
    expect(r.ecartes.map((x) => x.parfum.id)).toEqual(["ibraq-dor-tresor"]);
    expect(idsProposes(r)).not.toContain("ibraq-dor-tresor");
  });

  it("la raison courte suit le lieu et la météo", () => {
    const ctx = (m: Partial<Contexte>): Contexte => ({ temperature: 18, humidite: 60, vent: "calme", moment: "jour", occasion: null, dedans: false, ...m });
    const fort = "mfk-grand-soir";
    expect(parId(fort).performance.puissance).toBe(4);
    expect(texteDe(recommander(db, ctx({})), fort)).toBe("Projette fort, dehors");
    expect(texteDe(recommander(db, ctx({ vent: "fort" })), fort)).toBe("Projette fort, et il y a beaucoup de vent");
    expect(texteDe(recommander(db, ctx({ temperature: 35 })), fort)).toBe("Projette fort, et la chaleur fait déjà diffuser");
    expect(texteDe(recommander(db, ctx({ dedans: true })), fort)).toBe("Projette fort, à l'intérieur");
    expect(texteDe(recommander(db, ctx({ occasion: "bureau", dedans: true })), fort)).toBe("Projette fort : pas de bonus au bureau");
    expect(texteDe(recommander(db, ctx({}), avec({ etreSenti: "peu_important" })), fort)).toBe("Projette fort : ne compte pas (être senti réglé sur « peu important »)");
    // Le terme se lit dans les facteurs avec ses points, pour « Pourquoi ? ».
    const f = ligne(recommander(db, ctx({ temperature: 5 })), fort).facteurs.find((x) => x.cle === "etre_senti")!;
    expect(f).toMatchObject({ points: 12, texte: "Projette fort, et il fait froid dehors" });
  });
});

describe("moteur v3 — au bureau, un parfum de puissance 4 se dose à 1 ou 2 sprays", () => {
  const bureau = (m: Partial<Contexte> = {}): Contexte => ({ temperature: 8, humidite: 85, vent: "calme", moment: "jour", occasion: "bureau", dedans: true, ...m });
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;

  it("le dosage ne monte jamais : seul ce qui dépasse 2 sprays descend", () => {
    expect(dosageAuBureau("5–6 (+ retouche dans la journée)")).toBe("1–2");
    expect(dosageAuBureau("3–4")).toBe("1–2");
    expect(dosageAuBureau("2–3")).toBe("1–2");
    expect(dosageAuBureau("3")).toBe("1–2");
    expect(dosageAuBureau("2")).toBe("2");
    expect(dosageAuBureau("1–2")).toBe("1–2");
    expect(dosageAuBureau("1")).toBe("1");
    expect(dosageAuBureau("peu adapté")).toBe("peu adapté");
    expect(dosageAuBureau("1 touche")).toBe("1 touche");
  });

  it("Qurashi Blend Blue (2–3 sprays sur sa fiche) passe à 1–2 au bureau, sans bonus « être senti »", () => {
    const id = "asaq-qurashi-blend-blue";
    expect(parId(id).performance.puissance).toBe(4);
    const x = ligne(recommander(db, bureau()), id);
    expect(parId(id).usage.dosage_sprays[x.dosage.contexte]).toBe("2–3");
    expect(x.dosage).toMatchObject({ sprays: "1–2", regle: null, reduitAuBureau: true });
    expect(x.detail.etre_senti).toBe(0);
    // Hors du bureau, le dosage de la fiche revient, et le bonus aussi.
    const ailleurs = ligne(recommander(db, bureau({ occasion: "quotidien" })), id);
    expect(ailleurs.dosage).toMatchObject({ sprays: "2–3", reduitAuBureau: false });
    expect(ailleurs.detail.etre_senti).toBe(4);
  });

  it("un dosage déjà à 2 sprays ou moins ne bouge pas, et un parfum moins puissant n'est pas concerné", () => {
    const r = recommander(db, bureau());
    const nurasana = ligne(r, "crivelli-musc-nurasana");
    expect(nurasana.dosage).toMatchObject({ sprays: parId("crivelli-musc-nurasana").usage.dosage_sprays[nurasana.dosage.contexte], reduitAuBureau: false });
    expect(nurasana.detail.etre_senti).toBe(0);
    const imperial = ligne(r, "essential-parfums-bois-imperial");
    expect(parId("essential-parfums-bois-imperial").performance.puissance).toBe(3);
    expect(imperial.dosage).toMatchObject({ sprays: "2–3", reduitAuBureau: false });
    expect(imperial.detail.etre_senti).toBe(4);
  });

  it("ma règle de dosage passe devant, et mon impression décide de la puissance", () => {
    const id = "asaq-qurashi-blend-blue";
    const maRegle = avec({ regles: { [id]: [{ si: {}, effet: "dosage", dosage: "3 sprays", raison: "Sur moi, il en faut trois." }] } });
    expect(ligne(recommander(db, bureau(), maRegle), id).dosage).toMatchObject({ sprays: "3 sprays", reduitAuBureau: false });
    // Je le trouve discret sur ma peau : plus de puissance 4, donc plus de dosage réduit, et il perd des points.
    const discret = ligne(recommander(db, bureau(), avec({ impression: { [id]: { tenue: null, sillage: 7, projection: 6 } } })), id);
    expect(discret.projection).toEqual({ puissance: 2, surMaPeau: true });
    expect(discret.dosage).toMatchObject({ sprays: "2–3", reduitAuBureau: false });
    expect(discret.detail.etre_senti).toBe(-2);
  });
});

describe("moteur v3 — une proposition ne contredit jamais un retour de Simon", () => {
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

describe("moteur v3 — mes données de l'app passent devant la base", () => {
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

  it("mon sillage ou ma projection changent la puissance utilisée, donc les points « être senti »", () => {
    const rouen = contexteDe(scenario("rouen-11-jour-dehors").entree);
    const de = (id: string, perso?: DonneesPerso) => recommander(db, rouen, perso).classement.find((x) => x.parfum.id === id)!;
    const texte = (x: ReturnType<typeof de>) => x.facteurs.find((f) => f.cle === "etre_senti")!.texte;
    // Encens Cuivre, modéré sur sa fiche : si je le trouve très puissant sur moi, il gagne les points d'une puissance 4.
    const id = "ojar-encens-cuivre";
    expect(parId(id).performance.puissance).toBe(2);
    const fiche = de(id);
    expect(fiche.detail.etre_senti).toBe(-9);
    const fort = de(id, avec({ impression: { [id]: { tenue: null, sillage: 9, projection: 8.5 } } }));
    expect(fort.detail.etre_senti).toBe(12);
    expect(fort.projection).toEqual({ puissance: 4, surMaPeau: true });
    expect(texte(fort)).toBe("Sur ma peau, projette fort, et il fait froid dehors");
    expect(fort.score).toBe(fiche.score + 21);
    // Dans l'autre sens : Reef 33, très fort sur sa fiche, que je sens à peine.
    const reef = "reef-33";
    expect(parId(reef).performance.puissance).toBe(4);
    expect(de(reef).detail.etre_senti).toBe(12);
    const discret = de(reef, avec({ impression: { [reef]: { tenue: null, sillage: null, projection: 4 } } }));
    expect(discret.detail.etre_senti).toBe(-18);
    expect(discret.projection).toEqual({ puissance: 1, surMaPeau: true });
    expect(texte(discret)).toBe("Sur ma peau, reste très près de la peau, et il fait froid dehors");
    // Une tenue seule ne dit rien de la projection : la puissance reste celle de la fiche.
    const tenueSeule = de(reef, avec({ impression: { [reef]: { tenue: 4, sillage: null, projection: null } } }));
    expect(tenueSeule.projection).toEqual({ puissance: 4, surMaPeau: false });
    expect(tenueSeule.detail.etre_senti).toBe(12);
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

describe("moteur v3 — mon ressenti du climat d'une ville (25 °C à Dubaï ne sont pas 25 °C en France)", () => {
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

describe("moteur v3 — sous les trois, tous les parfums compatibles", () => {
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

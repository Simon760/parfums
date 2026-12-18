import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { puissanceUtilisee } from "../src/domaine/notes";
import {
  bandeDe,
  conditionsReunies,
  corpsChauffe,
  donneesPersoVides,
  dosageSelonOccasion,
  justeMilieu,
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

/**
 * Résultats attendus du moteur v4 (calculés par la référence Python). Livrés avec la mise à jour 1.4 et repris
 * tels quels dans la 1.5, qui ne touche pas au moteur : on les lit dans le fichier le plus récent.
 */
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
    /** Écartés par l'occasion : une puissance que le juste milieu refuse (4 au sport). */
    ecartes_trop_puissants: string[];
    /** Ce que l'écran affiche en tête, et s'il le fait faute de parfum prévu pour l'occasion. */
    a_afficher: string[];
    aucun_parfum_prevu: boolean;
    classement_complet: { id: string; score: number }[];
    detail_des_points?: Record<string, Record<string, number>>;
  };
}
type Points = { id: string; score: number }[];
const attendus = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.5.json", "utf8")).tests_moteur as {
  niveau_de_vent: { vent_moyen_kmh: number; rafales_kmh: number; niveau: NiveauVent }[];
  puissance_avec_impression: { puissance_de_la_fiche: 1 | 2 | 3 | 4; mon_sillage: number | null; ma_projection: number | null; puissance_utilisee: number }[];
  flacons_disponibles: { scenario: string; entree: Scenario["entree"]; disponibles: string[]; top3: Points; a_afficher: string[]; aucun_parfum_prevu: boolean; classement_complet: Points }[];
  points_etre_senti: { contexte: string; entree: Scenario["entree"]; niveau: NiveauEtreSenti; points_par_puissance: Record<"1" | "2" | "3" | "4", number | null> }[];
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
  return [...r.propositions, ...r.troisPremiers, ...r.compatibles, ...r.moinsAdaptes, ...r.classement, ...r.aEviter].map((x) => x.parfum.id);
}
const parRegle = (r: Resultat) => r.ecartes.filter((x) => x.type === "regle_peau").map((x) => x.parfum.id);
const tropPuissants = (r: Resultat) => r.ecartes.filter((x) => x.type === "trop_puissant").map((x) => x.parfum.id);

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

describe("moteur v4 — niveau de vent", () => {
  it("la base 1.5.0 est valide, et son moteur est le v4", () => {
    expect(rapport.erreurs).toEqual([]);
    expect(db.meta.version).toBe("1.5.0");
    expect(db.regles_reco.version_moteur).toBe(4);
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

describe("moteur v4 — puissance utilisée selon mon impression", () => {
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

describe("moteur v4 — « être senti » : les points par puissance, lieu, météo et priorité", () => {
  it("huit contextes, deux niveaux : seize tables", () => {
    expect(attendus.points_etre_senti).toHaveLength(16);
    expect(new Set(attendus.points_etre_senti.map((c) => c.contexte))).toEqual(new Set(["dehors_froid", "dehors_doux", "dehors_vent_fort", "dehors_chaleur", "dedans", "bureau", "sport", "voyage"]));
  });

  it.each(attendus.points_etre_senti)("$contexte, priorité $niveau", (cas) => {
    const ctx = contexteDe(cas.entree);
    const obtenus = Object.fromEntries(PUISSANCES.map((pw) => [String(pw), pointsEtreSenti(db, pw, ctx, cas.niveau)]));
    expect(obtenus).toEqual(cas.points_par_puissance);
  });

  it("réglé sur « peu important », le terme vaut 0 hors des occasions qui ont leur juste milieu", () => {
    for (const cas of attendus.points_etre_senti) {
      const ctx = contexteDe(cas.entree);
      if (justeMilieu(db, ctx)) continue;
      for (const pw of PUISSANCES) expect(Object.is(pointsEtreSenti(db, pw, ctx, "peu_important"), 0)).toBe(true);
    }
  });

  it("sport, bureau, voyage : la table de l'occasion, quels que soient ma priorité, le lieu et la météo", () => {
    const tables = db.regles_reco.score.etre_senti.par_occasion;
    expect(Object.keys(tables).sort()).toEqual(["bureau", "sport-plage", "voyage"]);
    expect(tables["sport-plage"]).toEqual({ "1": 6, "2": 6, "3": -8, "4": null });
    expect(tables.bureau).toEqual({ "1": -6, "2": 2, "3": 4, "4": -8 });
    expect(tables.voyage).toEqual({ "1": -4, "2": 2, "3": 4, "4": -8 });
    for (const occasion of ["sport-plage", "bureau", "voyage"] as const) {
      for (const dedans of [true, false]) {
        for (const [temperature, vent] of [[5, "fort"], [18, "calme"], [38, "sensible"]] as const) {
          const ctx: Contexte = { temperature, humidite: 60, vent, moment: "jour", occasion, dedans };
          for (const niveau of ["peu_important", "important", "essentiel"] as const) {
            for (const pw of PUISSANCES) expect(pointsEtreSenti(db, pw, ctx, niveau)).toBe(tables[occasion]![String(pw) as "1"]);
          }
        }
      }
    }
  });

  it("les autres occasions, et l'absence d'occasion, gardent le calcul général de la 1.3", () => {
    for (const occasion of [null, "quotidien", "rendez-vous", "soiree", "evenement", "detente"] as const) {
      const ctx: Contexte = { temperature: 5, humidite: 80, vent: "calme", moment: "jour", occasion, dedans: false };
      expect(justeMilieu(db, ctx)).toBeNull();
      expect(PUISSANCES.map((pw) => pointsEtreSenti(db, pw, ctx, "essentiel"))).toEqual([-18, -9, 6, 12]);
      expect(PUISSANCES.map((pw) => pointsEtreSenti(db, pw, { ...ctx, dedans: true }, "essentiel"))).toEqual([-8, -2, 4, 4]);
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

  it("au bureau, la puissance 3 est idéale et la puissance 4 est de trop, dehors comme dedans", () => {
    const bureau = (dedans: boolean): Contexte => ({ temperature: 5, humidite: 80, vent: "calme", moment: "jour", occasion: "bureau", dedans });
    expect(pointsEtreSenti(db, 4, bureau(true), "essentiel")).toBe(-8);
    expect(pointsEtreSenti(db, 4, bureau(false), "essentiel")).toBe(-8);
    expect(pointsEtreSenti(db, 3, bureau(false), "essentiel")).toBe(4);
    expect(pointsEtreSenti(db, 1, bureau(true), "essentiel")).toBe(-6);
  });

  it("au sport, une puissance 4 n'a pas de points : elle est écartée", () => {
    const sport: Contexte = { temperature: 5, humidite: 80, vent: "calme", moment: "jour", occasion: "sport-plage", dedans: true };
    expect(pointsEtreSenti(db, 4, sport, "essentiel")).toBeNull();
    expect(db.regles_reco.score.etre_senti.exclusion_raison["sport-plage"]).toBe("Trop puissant pour le sport.");
  });
});

describe("moteur v4 — « être senti » : les trois priorités sur le cas signalé à Rouen", () => {
  it.each(attendus.niveaux_etre_senti)("$scenario, priorité $niveau : Encens Cuivre au rang $rang_encens_cuivre", (cas) => {
    const r = recommander(db, contexteDe(scenario(cas.scenario).entree), avec({ etreSenti: cas.niveau }));
    expect(scores(r.troisPremiers)).toEqual(cas.top3);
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

describe("moteur v4 — les vingt-huit scénarios (base 1.5.0, goûts par défaut, priorité essentiel, journal vide, aucune impression)", () => {
  it("les vingt-huit scénarios sont là : les vingt-deux de la 1.3, cinq au sport et un trajet en voiture", () => {
    expect(attendus.scenarios).toHaveLength(28);
    expect(attendus.scenarios.filter((s) => s.entree.occasion === "sport-plage").map((s) => s.id)).toEqual([
      "rouen-salle-de-sport",
      "rouen-salle-de-sport-18h",
      "rouen-course-dehors",
      "dubai-sport-dehors",
      "dubai-salle-de-sport",
    ]);
    expect(attendus.scenarios.filter((s) => s.entree.occasion === "voyage").map((s) => s.id)).toEqual(["rouen-voyage"]);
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

    it("les trois premiers et leur score", () => {
      expect(scores(r.troisPremiers)).toEqual(s.attendu.top3);
    });

    it("ce que l'écran affiche, et le message « aucun parfum prévu »", () => {
      expect(r.propositions.map((x) => x.parfum.id)).toEqual(s.attendu.a_afficher);
      expect(r.aucunPrevu).toBe(s.attendu.aucun_parfum_prevu);
    });

    it("les parfums écartés : par une règle peau, puis parce que trop puissants pour l'occasion", () => {
      expect(parRegle(r)).toEqual(s.attendu.ecartes_par_regle_peau);
      expect(tropPuissants(r)).toEqual(s.attendu.ecartes_trop_puissants);
      expect(r.ecartes.map((x) => x.parfum.id)).toEqual([...s.attendu.ecartes_par_regle_peau, ...s.attendu.ecartes_trop_puissants]);
      for (const x of r.ecartes) expect(idsProposes(r)).not.toContain(x.parfum.id);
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

describe("moteur v4 — ce que la mise à jour 1.3 devait changer (et ne pas changer)", () => {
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
      const r = recommander(db, contexteDe(s.entree));
      // Au sport, il est écarté avant même sa règle : trop puissant.
      if (s.attendu.ecartes_trop_puissants.includes("reef-33")) {
        expect(tropPuissants(r)).toContain("reef-33");
        continue;
      }
      const x = ligne(r, "reef-33");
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
    expect(texteDe(recommander(db, ctx({ occasion: "bureau", dedans: true })), fort)).toBe("Projette fort : trop pour le bureau");
    expect(texteDe(recommander(db, ctx({ occasion: "voyage", dedans: true })), fort)).toBe("Projette fort : trop pour le voyage");
    // Le juste milieu se dit dans les deux sens : trop, trop discret, ou le bon niveau.
    expect(texteDe(recommander(db, ctx({ occasion: "bureau", dedans: true })), "essential-parfums-bois-imperial")).toBe("Se fait sentir : le bon niveau pour le bureau");
    expect(texteDe(recommander(db, ctx({ occasion: "bureau", dedans: true })), "ojar-encens-cuivre")).toBe("Reste près de la peau : convient pour le bureau");
    expect(texteDe(recommander(db, ctx({ occasion: "bureau", dedans: true })), "saff-solaris")).toBe("Reste très près de la peau : trop discret pour le bureau");
    expect(texteDe(recommander(db, ctx({ occasion: "sport-plage", dedans: true })), "hm-silk-stone")).toBe("Reste près de la peau : le bon niveau pour le sport");
    expect(texteDe(recommander(db, ctx({ occasion: "sport-plage", dedans: true })), "essential-parfums-bois-imperial")).toBe("Se fait sentir : trop pour le sport");
    expect(texteDe(recommander(db, ctx({}), avec({ etreSenti: "peu_important" })), fort)).toBe("Projette fort : ne compte pas (être senti réglé sur « peu important »)");
    // Le terme se lit dans les facteurs avec ses points, pour « Pourquoi ? ».
    const f = ligne(recommander(db, ctx({ temperature: 5 })), fort).facteurs.find((x) => x.cle === "etre_senti")!;
    expect(f).toMatchObject({ points: 12, texte: "Projette fort, et il fait froid dehors" });
  });
});

describe("moteur v4 — le dosage suit l'occasion : 1 spray au sport, 1 ou 2 au bureau et en voyage pour une puissance 4", () => {
  const bureau = (m: Partial<Contexte> = {}): Contexte => ({ temperature: 8, humidite: 85, vent: "calme", moment: "jour", occasion: "bureau", dedans: true, ...m });
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;

  it("la base décrit ce dosage pour les trois occasions du juste milieu, et pour elles seules", () => {
    expect(db.regles_reco.score.etre_senti.dosage_par_occasion).toEqual({
      "sport-plage": "1 spray (2 pour une puissance 1)",
      bureau: "1 à 2 sprays pour une puissance 4",
      voyage: "1 à 2 sprays pour une puissance 4",
    });
  });

  it("au bureau et en voyage, le dosage ne monte jamais : seul ce qui dépasse 2 sprays descend, pour une puissance 4", () => {
    for (const occasion of ["bureau", "voyage"] as const) {
      const dose = (sprays: string, pw: Puissance = 4) => dosageSelonOccasion(db, occasion, pw, sprays);
      expect(dose("5–6 (+ retouche dans la journée)")).toBe("1–2");
      expect(dose("3–4")).toBe("1–2");
      expect(dose("2–3")).toBe("1–2");
      expect(dose("3")).toBe("1–2");
      expect(dose("2")).toBe("2");
      expect(dose("1–2")).toBe("1–2");
      expect(dose("1")).toBe("1");
      expect(dose("peu adapté")).toBe("peu adapté");
      expect(dose("1 touche")).toBe("1 touche");
      for (const pw of [1, 2, 3] as const) expect(dose("3–4", pw)).toBe("3–4");
    }
  });

  it("au sport : 1 spray, ou 2 pour une puissance 1, sans jamais dépasser la fiche", () => {
    const dose = (sprays: string, pw: Puissance) => dosageSelonOccasion(db, "sport-plage", pw, sprays);
    expect(dose("4–5", 2)).toBe("1");
    expect(dose("3–4", 3)).toBe("1");
    expect(dose("2", 2)).toBe("1");
    expect(dose("1", 2)).toBe("1");
    expect(dose("5–6 (+ retouche dans la journée)", 1)).toBe("2");
    expect(dose("4–5", 1)).toBe("2");
    expect(dose("1–2", 1)).toBe("1–2");
    expect(dose("1", 1)).toBe("1");
    // La fiche dit « peu adapté » au froid du dehors, mais au sport c'est le corps qui chauffe : le dosage du sport.
    expect(dose("peu adapté", 1)).toBe("2");
    expect(dose("peu adapté", 2)).toBe("1");
  });

  it("hors de ces trois occasions, le dosage de la fiche ne bouge pas", () => {
    for (const occasion of [null, "quotidien", "rendez-vous", "soiree", "evenement", "detente"] as const) {
      for (const pw of PUISSANCES) expect(dosageSelonOccasion(db, occasion, pw, "4–5")).toBe("4–5");
    }
  });

  it("Qurashi Blend Blue (2–3 sprays sur sa fiche) passe à 1–2 au bureau, où il est de trop", () => {
    const id = "asaq-qurashi-blend-blue";
    expect(parId(id).performance.puissance).toBe(4);
    const x = ligne(recommander(db, bureau()), id);
    expect(parId(id).usage.dosage_sprays[x.dosage.contexte]).toBe("2–3");
    expect(x.dosage).toMatchObject({ sprays: "1–2", regle: null, selonOccasion: "bureau" });
    expect(x.detail.etre_senti).toBe(-8);
    // En voyage, pareil ; hors de ces occasions, le dosage de la fiche revient, et le bonus aussi.
    expect(ligne(recommander(db, bureau({ occasion: "voyage" })), id).dosage).toMatchObject({ sprays: "1–2", selonOccasion: "voyage" });
    const ailleurs = ligne(recommander(db, bureau({ occasion: "quotidien" })), id);
    expect(ailleurs.dosage).toMatchObject({ sprays: "2–3", selonOccasion: null });
    expect(ailleurs.detail.etre_senti).toBe(4);
  });

  it("un dosage déjà à 2 sprays ou moins ne bouge pas, et un parfum moins puissant n'est pas concerné", () => {
    const r = recommander(db, bureau());
    const nurasana = ligne(r, "crivelli-musc-nurasana");
    expect(nurasana.dosage).toMatchObject({ sprays: parId("crivelli-musc-nurasana").usage.dosage_sprays[nurasana.dosage.contexte], selonOccasion: null });
    expect(nurasana.detail.etre_senti).toBe(-8);
    const imperial = ligne(r, "essential-parfums-bois-imperial");
    expect(parId("essential-parfums-bois-imperial").performance.puissance).toBe(3);
    expect(imperial.dosage).toMatchObject({ sprays: "2–3", selonOccasion: null });
    expect(imperial.detail.etre_senti).toBe(4);
  });

  it("au sport, les trois parfums affichés se dosent à 1 spray, 2 pour Afternoon Swim (puissance 1)", () => {
    for (const s of attendus.scenarios.filter((x) => x.entree.occasion === "sport-plage")) {
      const r = recommander(db, contexteDe(s.entree));
      for (const x of r.propositions) {
        expect(x.dosage, `${s.id} · ${x.parfum.id}`).toMatchObject({ sprays: x.projection.puissance === 1 ? "2" : "1", regle: null, selonOccasion: "sport-plage" });
      }
      expect(ligne(r, "lv-afternoon-swim").projection.puissance).toBe(1);
    }
    // Course dehors par 8 °C : la fiche d'Afternoon Swim dit « peu adapté » au froid, l'écran dit 2 sprays.
    const course = recommander(db, contexteDe(scenario("rouen-course-dehors").entree));
    expect(parId("lv-afternoon-swim").usage.dosage_sprays[ligne(course, "lv-afternoon-swim").dosage.contexte]).toBe("peu adapté");
    expect(ligne(course, "lv-afternoon-swim").dosage.sprays).toBe("2");
  });

  it("ma règle de dosage passe devant, et mon impression décide de la puissance", () => {
    const id = "asaq-qurashi-blend-blue";
    const maRegle = avec({ regles: { [id]: [{ si: {}, effet: "dosage", dosage: "3 sprays", raison: "Sur moi, il en faut trois." }] } });
    expect(ligne(recommander(db, bureau(), maRegle), id).dosage).toMatchObject({ sprays: "3 sprays", selonOccasion: null });
    // Je le trouve discret sur ma peau : plus de puissance 4, donc plus de dosage réduit, et il gagne des points.
    const discret = ligne(recommander(db, bureau(), avec({ impression: { [id]: { tenue: null, sillage: 7, projection: 6 } } })), id);
    expect(discret.projection).toEqual({ puissance: 2, surMaPeau: true });
    expect(discret.dosage).toMatchObject({ sprays: "2–3", selonOccasion: null });
    expect(discret.detail.etre_senti).toBe(2);
    expect(discret.facteurs.find((f) => f.cle === "etre_senti")!.texte).toBe("Sur ma peau, reste près de la peau : convient pour le bureau");
  });
});

describe("moteur v4 — une proposition ne contredit jamais un retour de Simon", () => {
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
      expect(r.ecartes.find((x) => x.parfum.id === p.id)).toMatchObject({ type: "regle_peau", regle, raison: regle.raison });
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

describe("moteur v4 — mes données de l'app passent devant la base", () => {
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

describe("moteur v4 — mon ressenti du climat d'une ville (25 °C à Dubaï ne sont pas 25 °C en France)", () => {
  const dubai = (temperature: number, m: Partial<Contexte> = {}): Contexte => ({ temperature, humidite: 50, vent: "calme", moment: "jour", occasion: null, dedans: false, decalage: 8, ...m });
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;
  const texteTemperature = (r: Resultat, id: string) => ligne(r, id).facteurs.find((f) => f.cle === "temperature")!.texte;

  it("sans décalage, ou avec un décalage de 0, rien ne change : c'est l'hypothèse des vingt-huit scénarios", () => {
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

describe("moteur v4 — sous les trois, tous les parfums compatibles", () => {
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
    // Au sport, le moment de la journée ne compte pas.
    const moment = ctx.occasion === "sport-plage" || p.usage.moments.includes(ctx.moment);
    return moment && t.min <= te && te <= t.max && (!ctx.occasion || p.usage.occasions.includes(ctx.occasion));
  };

  it("les propositions, les compatibles et le reste se partagent tout le classement, sans doublon", () => {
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

describe("moteur v4 — au sport, le juste milieu : ni trop puissant, ni hors sujet", () => {
  const sport = attendus.scenarios.filter((s) => s.entree.occasion === "sport-plage");
  const ligne = (r: Resultat, id: string) => r.classement.find((x) => x.parfum.id === id)!;
  const salle: Contexte = { temperature: 5, humidite: 85, vent: "calme", moment: "jour", occasion: "sport-plage", dedans: true };
  const prevus = db.parfums.filter((p) => p.usage.occasions.includes("sport-plage")).map((p) => p.id);

  it("Musc Nurāsana et Liquid Brun ne sont jamais proposés pour le sport, et figurent dans « à éviter » avec leur raison", () => {
    for (const s of sport) {
      const r = recommander(db, contexteDe(s.entree));
      for (const id of ["crivelli-musc-nurasana", "french-avenue-liquid-brun"]) {
        expect(idsProposes(r), `${s.id} · ${id}`).not.toContain(id);
        expect(r.ecartes.find((x) => x.parfum.id === id)).toMatchObject({ type: "trop_puissant", raison: "Trop puissant pour le sport.", projection: { puissance: 4, surMaPeau: false } });
      }
    }
  });

  it("les huit parfums de puissance 4 sont écartés, quelles que soient la ville, l'heure et la météo", () => {
    const puissants = db.parfums.filter((p) => p.performance.puissance === 4 && p.format === "spray" && p.perso.reco === "normal").map((p) => p.id);
    expect(puissants).toHaveLength(8);
    for (const s of sport) expect(s.attendu.ecartes_trop_puissants).toEqual(puissants);
    for (const temperature of [-2, 12, 24, 36, 44]) {
      for (const dedans of [true, false]) {
        for (const moment of ["jour", "soir", "nuit"] as const) {
          const r = recommander(db, { ...salle, temperature, dedans, moment, vent: "fort", decalage: 8 });
          expect(tropPuissants(r)).toEqual(puissants);
          for (const x of r.classement) expect(x.projection.puissance).toBeLessThan(4);
        }
      }
    }
  });

  it("l'écran n'affiche que des parfums prévus pour le sport : dans les propositions comme dans les compatibles", () => {
    expect(prevus).toEqual(["lv-afternoon-swim", "lv-pacific-chill", "hm-silk-stone", "huile-white-musk"]);
    for (const s of sport) {
      const r = recommander(db, contexteDe(s.entree));
      expect(r.aucunPrevu).toBe(false);
      for (const x of [...r.propositions, ...r.compatibles]) expect(prevus, `${s.id} · ${x.parfum.id}`).toContain(x.parfum.id);
    }
  });

  it("le sport est la seule occasion stricte : ailleurs, les trois premiers s'affichent tels quels", () => {
    expect(db.regles_reco.score.occasion.strictes).toEqual(["sport-plage"]);
    for (const s of attendus.scenarios.filter((x) => x.entree.occasion !== "sport-plage")) {
      const r = recommander(db, contexteDe(s.entree));
      expect(r.propositions).toEqual(r.troisPremiers);
      expect(r.aucunPrevu).toBe(false);
    }
  });

  it("deux parfums prévus seulement dans les trois premiers : l'écran en affiche deux, pas un troisième hors sujet", () => {
    const sansPacific = new Set(db.parfums.map((p) => p.id).filter((id) => id !== "lv-pacific-chill"));
    const r = recommander(db, salle, undefined, sansPacific);
    expect(r.troisPremiers).toHaveLength(3);
    expect(r.propositions.map((x) => x.parfum.id)).toEqual(["hm-silk-stone", "lv-afternoon-swim"]);
    expect(r.aucunPrevu).toBe(false);
    // Le troisième n'est pas perdu : il reste dans « Je porte autre chose », pour le journal.
    const troisieme = r.troisPremiers[2]!;
    expect(prevus).not.toContain(troisieme.parfum.id);
    expect(r.moinsAdaptes.map((x) => x.parfum.id)).toContain(troisieme.parfum.id);
    expect(r.compatibles).toEqual([]);
  });

  it("le corps chauffe : la ressentie retenue est d'au moins 28 °C, pour la plage idéale comme pour la bande de goûts", () => {
    expect(db.regles_reco.seuils.temperature_ressentie_min_sport_c).toBe(28);
    for (const temperature of [-5, 5, 20, 27.9]) {
      const dehors: Contexte = { ...salle, temperature, dedans: false };
      expect(temperatureRessentie(db, dehors)).toBe(28);
      expect(corpsChauffe(db, dehors)).toBe(true);
      expect(recommander(db, dehors)).toMatchObject({ temperatureRessentie: 28, temperatureDeReference: 28, bande: "chaud", corpsChauffe: true });
    }
    // En salle, la pièce est à 22 °C : c'est toujours le plancher qui joue.
    expect(recommander(db, { ...salle, temperature: 41 })).toMatchObject({ temperatureRessentie: 28, corpsChauffe: true });
    // Dehors, au-delà de 28 °C, c'est le thermomètre.
    expect(recommander(db, { ...salle, temperature: 30, dedans: false })).toMatchObject({ temperatureRessentie: 30, corpsChauffe: false });
    // Hors du sport, rien ne change.
    expect(temperatureRessentie(db, { ...salle, occasion: "quotidien", dedans: false })).toBe(5);
    expect(corpsChauffe(db, { ...salle, occasion: "quotidien" })).toBe(false);
  });

  it("les facteurs climat gardent la température extérieure : par 8 °C dehors, le froid compte encore", () => {
    const r = recommander(db, contexteDe(scenario("rouen-course-dehors").entree));
    const swim = ligne(r, "lv-afternoon-swim");
    // Sa plage est jugée à 28 °C (le corps), son climat à 8 °C (l'air) : sa fiche dit que le froid l'éteint.
    expect(parId("lv-afternoon-swim").usage.climat.froid).toBe("defavorable");
    expect(swim.facteurs.find((f) => f.cle === "froid")).toMatchObject({ points: -12, texte: "Froid : il s'y éteint" });
    expect(swim.facteurs.find((f) => f.cle === "temperature")).toMatchObject({ points: 34, texte: "Au sport, le corps chauffe (≈ 28 °C) : dans sa plage idéale (24 à 45 °C)" });
    expect(swim.dosage.contexte).toBe("froid");
    // En salle, aucun facteur climat.
    for (const x of recommander(db, salle).classement) expect(x.detail.climat).toBe(0);
  });

  it("avec mon ressenti du climat d'une ville, le plancher s'applique en dernier : c'est le corps qui chauffe, où que je sois", () => {
    const dubai = (temperature: number): Contexte => ({ ...salle, temperature, dedans: false, decalage: 8 });
    // 30 °C à Dubaï comptent pour 22 : au sport, le plancher les remonte à 28.
    expect(recommander(db, dubai(30))).toMatchObject({ temperatureRessentie: 30, temperatureDeReference: 28, bande: "chaud", corpsChauffe: true });
    // 41 °C comptent pour 33 : au-dessus du plancher, mon ressenti du lieu joue comme d'habitude.
    expect(recommander(db, dubai(41))).toMatchObject({ temperatureDeReference: 33, corpsChauffe: false });
    // La plage se dit alors en degrés d'ici ; sous le plancher, en degrés de la fiche.
    const texte = (r: Resultat) => ligne(r, "lv-afternoon-swim").facteurs.find((f) => f.cle === "temperature")!.texte;
    expect(texte(recommander(db, dubai(30)))).toBe("Au sport, le corps chauffe (≈ 28 °C) : dans sa plage idéale (24 à 45 °C)");
    expect(texte(recommander(db, dubai(41)))).toBe("41 °C : au cœur de sa plage idéale (32 °C et plus ici)");
  });

  it("le moment de la journée ne compte pas : 0 point pour tous, et un parfum de jour reste compatible à 18 h", () => {
    expect(db.regles_reco.score.moment.ignore_pour_occasions).toEqual(["sport-plage"]);
    for (const moment of ["jour", "soir", "nuit"] as const) {
      const r = recommander(db, { ...salle, moment });
      for (const x of r.classement) {
        expect(x.detail.moment).toBe(0);
        expect(x.facteurs.filter((f) => f.cle === "moment")).toEqual([{ cle: "moment", points: 0, texte: "Le moment de la journée ne compte pas pour le sport" }]);
      }
      expect(r.propositions.map((x) => x.parfum.id)).toEqual(["hm-silk-stone", "lv-afternoon-swim", "lv-pacific-chill"]);
    }
    expect(parId("lv-afternoon-swim").usage.moments).toEqual(["jour"]);
    expect(ligne(recommander(db, { ...salle, moment: "soir" }), "lv-afternoon-swim").compatible).toBe(true);
    // Seuls les goûts bougent avec l'heure (l'ajustement « le soir et la nuit » reste en place).
    const jour = recommander(db, contexteDe(scenario("rouen-salle-de-sport").entree));
    const soir = recommander(db, contexteDe(scenario("rouen-salle-de-sport-18h").entree));
    for (const x of jour.classement) {
      const y = ligne(soir, x.parfum.id);
      expect({ ...y.detail, gouts: 0 }).toEqual({ ...x.detail, gouts: 0 });
    }
  });

  it("un parfum qui n'est pas prévu pour le sport perd 20 points, au lieu de 10 pour une autre occasion", () => {
    expect(db.regles_reco.score.occasion.ne_correspond_pas_par_occasion).toEqual({ "sport-plage": -20 });
    const r = recommander(db, salle);
    for (const x of r.classement) expect(x.detail.occasion).toBe(prevus.includes(x.parfum.id) ? 15 : -20);
    expect(ligne(r, "essential-parfums-bois-imperial").facteurs.find((f) => f.cle === "occasion")).toMatchObject({ points: -20, texte: "Pas pensé pour : sport, plage" });
    const bureau = recommander(db, { ...salle, occasion: "bureau" });
    for (const x of bureau.classement) expect(x.detail.occasion).toBe(x.parfum.usage.occasions.includes("bureau") ? 15 : -10);
  });

  it("l'adéquation se mesure au maximum du sport : pas de points de moment, +6 au mieux pour « être senti »", () => {
    const r = recommander(db, salle);
    for (const x of r.classement) expect(x.adequation).toBeLessThanOrEqual(100);
    expect(r.propositions[0]!.adequation).toBeGreaterThanOrEqual(85);
  });

  it("mon impression décide : si je sens à peine Reef 33, il n'est plus « trop puissant »", () => {
    const discret = avec({ impression: { "reef-33": { tenue: null, sillage: null, projection: 4 } } });
    const r = recommander(db, salle, discret);
    expect(tropPuissants(r)).not.toContain("reef-33");
    expect(ligne(r, "reef-33")).toMatchObject({ projection: { puissance: 1, surMaPeau: true }, detail: { etre_senti: 6, regle_peau: -20 } });
    // Dans l'autre sens : un parfum que je trouve très puissant sur moi est écarté, et l'écran dit d'où vient ce jugement.
    const fort = avec({ impression: { "hm-silk-stone": { tenue: null, sillage: 9, projection: 9 } } });
    expect(recommander(db, salle, fort).ecartes.find((x) => x.parfum.id === "hm-silk-stone")).toMatchObject({ type: "trop_puissant", projection: { puissance: 4, surMaPeau: true } });
  });

  it("trop puissant passe avant mes règles peau, et les écartés par une règle restent en tête de la liste", () => {
    // D'Or Trésor est écarté par sa règle dès qu'il y a du vent sous 26 °C ; les puissances 4, par le sport.
    const r = recommander(db, { ...salle, dedans: false, vent: "sensible" });
    expect(parRegle(r)).toEqual(["ibraq-dor-tresor"]);
    expect(r.ecartes[0]).toMatchObject({ type: "regle_peau" });
    expect(r.ecartes.slice(1).every((x) => x.type === "trop_puissant")).toBe(true);
    // Une de mes règles « écarter » sur une puissance 4 : la raison affichée reste celle du sport, comme dans la référence.
    const maRegle = avec({ regles: { "mfk-grand-soir": [{ si: {}, effet: "ecarter", raison: "Je ne le veux plus." }] } });
    expect(recommander(db, salle, maRegle).ecartes.find((x) => x.parfum.id === "mfk-grand-soir")).toMatchObject({ type: "trop_puissant" });
    expect(recommander(db, { ...salle, occasion: "soiree" }, maRegle).ecartes.find((x) => x.parfum.id === "mfk-grand-soir")).toMatchObject({ type: "regle_peau", raison: "Je ne le veux plus." });
  });
});

describe("moteur v4 — bureau et voyage : la puissance 3 est idéale, la puissance 4 est de trop, personne n'est écarté", () => {
  it.each(["bureau", "voyage"] as const)("%s : aucun parfum écarté par l'occasion, et l'écran affiche les trois premiers", (occasion) => {
    for (const dedans of [true, false]) {
      const r = recommander(db, { temperature: 8, humidite: 85, vent: "calme", moment: "jour", occasion, dedans });
      expect(tropPuissants(r)).toEqual([]);
      expect(r.propositions).toEqual(r.troisPremiers);
      for (const x of r.classement) expect(x.detail.etre_senti).toBe(db.regles_reco.score.etre_senti.par_occasion[occasion]![String(x.projection.puissance) as "1"]);
    }
  });

  it("trajet en voiture par 8 °C : Bois Impérial, Imagination, Fleurs de Néroli", () => {
    const r = recommander(db, contexteDe(scenario("rouen-voyage").entree));
    expect(r.propositions.map((x) => x.parfum.nom)).toEqual(["Bois Impérial", "Imagination", "Fleurs de Néroli"]);
  });
});

describe("moteur v4 — pour les autres occasions, les propositions sont celles de la 1.3", () => {
  const avant = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.3.json", "utf8")).tests_moteur.scenarios as Scenario[];
  const inchangees = avant.filter((s) => !["sport-plage", "bureau", "voyage"].includes(s.entree.occasion ?? ""));

  it("dix-neuf des vingt-deux scénarios de la 1.3 ne sont ni au sport, ni au bureau, ni en voyage", () => {
    expect(avant).toHaveLength(22);
    expect(inchangees).toHaveLength(19);
    expect(avant.filter((s) => !inchangees.includes(s)).map((s) => s.entree.occasion)).toEqual(["bureau", "bureau", "bureau"]);
  });

  it.each(inchangees)("$libelle : même classement et mêmes scores qu'en 1.3", (s) => {
    const r = recommander(db, contexteDe(s.entree));
    expect(scores(r.classement)).toEqual(s.attendu.classement_complet);
    expect(scores(r.propositions)).toEqual(s.attendu.top3);
    expect(r.ecartes.map((x) => x.parfum.id)).toEqual(s.attendu.ecartes_par_regle_peau);
    expect(scenario(s.id).attendu.classement_complet).toEqual(s.attendu.classement_complet);
  });
});

describe("moteur v4 — mes flacons ici : seuls ceux que j'ai avec moi sont proposés", () => {
  const ids = (liste: { parfum: Parfum }[]) => liste.map((x) => x.parfum.id);

  it("trois situations à Rouen, avec les dix flacons de l'exemple", () => {
    expect(attendus.flacons_disponibles.map((c) => c.scenario)).toEqual(["rouen-salle-de-sport", "rouen-11-jour-dehors", "rouen-5-soiree-dehors"]);
    for (const c of attendus.flacons_disponibles) {
      expect(c.disponibles).toHaveLength(10);
      expect(c.entree).toEqual(scenario(c.scenario).entree);
    }
  });

  describe.each(attendus.flacons_disponibles)("$scenario", (cas) => {
    const ctx = contexteDe(cas.entree);
    const r = recommander(db, ctx, undefined, new Set(cas.disponibles));

    it("les trois premiers, le classement complet et les scores", () => {
      expect(scores(r.troisPremiers)).toEqual(cas.top3);
      expect(scores(r.classement)).toEqual(cas.classement_complet);
    });

    it("ce que l'écran affiche, et le message « aucun parfum prévu »", () => {
      expect(ids(r.propositions)).toEqual(cas.a_afficher);
      expect(r.aucunPrevu).toBe(cas.aucun_parfum_prevu);
    });

    it("aucun flacon absent n'apparaît nulle part : ni proposé, ni écarté, ni en layering", () => {
      const ici = new Set(cas.disponibles);
      for (const id of [...idsProposes(r), ...ids(r.ecartes)]) expect(ici.has(id), id).toBe(true);
      for (const x of r.propositions) if (x.layering) expect(ici.has(x.layering.partenaire.id)).toBe(true);
    });

    it("chaque flacon présent garde exactement le score qu'il a avec toute la collection", () => {
      const tous = recommander(db, ctx);
      for (const x of r.classement) expect(x.score).toBe(tous.classement.find((y) => y.parfum.id === x.parfum.id)!.score);
      expect(ids(r.ecartes)).toEqual(ids(tous.ecartes).filter((id) => cas.disponibles.includes(id)));
    });
  });

  it("salle de sport à Rouen sans aucun parfum prévu pour le sport : le moins gênant seul, avec le message", () => {
    const cas = attendus.flacons_disponibles[0]!;
    const r = recommander(db, contexteDe(cas.entree), undefined, new Set(cas.disponibles));
    expect(r.aucunPrevu).toBe(true);
    expect(r.propositions.map((x) => x.parfum.nom)).toEqual(["Bois Impérial"]);
    expect(r.propositions[0]!.compatible).toBe(false);
    expect(r.compatibles).toEqual([]);
    // Les quatre flacons de puissance 4 qu'il a avec lui sont écartés, pas proposés.
    expect(ids(r.ecartes)).toEqual(["crivelli-musc-nurasana", "reef-33", "mfk-grand-soir", "french-avenue-liquid-brun"]);
    // Le reste part dans « Je porte autre chose ».
    expect(ids(r.moinsAdaptes)).toEqual(ids(r.classement.slice(1)));
  });

  it("sans liste (rien de coché), toute la collection reste proposable", () => {
    for (const s of attendus.scenarios) {
      const ctx = contexteDe(s.entree);
      expect(scores(recommander(db, ctx, undefined, null).classement)).toEqual(s.attendu.classement_complet);
      expect(scores(recommander(db, ctx, undefined, new Set(db.parfums.map((p) => p.id))).classement)).toEqual(s.attendu.classement_complet);
    }
  });

  it("une liste vide ne propose rien, sans erreur ; au sport, le message s'affiche sans parfum", () => {
    const r = recommander(db, contexteDe(scenario("rouen-11-jour-dehors").entree), undefined, new Set());
    expect(r).toMatchObject({ classement: [], propositions: [], compatibles: [], moinsAdaptes: [], ecartes: [], aEviter: [], aucunPrevu: false });
    const sport = recommander(db, contexteDe(scenario("rouen-salle-de-sport").entree), undefined, new Set());
    expect(sport).toMatchObject({ propositions: [], aucunPrevu: true });
  });

  it("le layering ne propose pas un partenaire resté ailleurs", () => {
    const soir: Contexte = { temperature: 12, humidite: 60, vent: "calme", moment: "soir", occasion: null, dedans: false };
    const imperial = "essential-parfums-bois-imperial";
    const tous = recommander(db, soir, undefined, null);
    const avecPartenaire = tous.classement.find((x) => x.parfum.id === imperial)!;
    const partenaires = db.layerings.combos.filter((c) => c.statut !== "a_eviter" && (c.base === imperial || c.dessus === imperial)).map((c) => (c.base === imperial ? c.dessus : c.base));
    expect(partenaires.length).toBeGreaterThan(0);
    const seul = recommander(db, soir, undefined, new Set([imperial]));
    expect(seul.propositions.map((x) => x.parfum.id)).toEqual([imperial]);
    expect(seul.propositions[0]!.layering).toBeNull();
    // Comme dans la référence, le score ne change pas : le bonus « layering validé » reste acquis au parfum.
    expect(seul.propositions[0]!.score).toBe(avecPartenaire.score);
  });
});

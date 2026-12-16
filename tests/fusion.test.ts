import { describe, expect, it } from "vitest";
import type { EntreeJournal } from "../src/etat/journal";
import {
  arbitrerReglages,
  fusionnerFiches,
  fusionnerJournal,
  lireFiche,
  lireFichePerso,
  lireReglages,
  type FicheJournal,
  type ReglagesEnLigne,
} from "../src/nuage/fusion";

function entree(id: string, creeLe: string): EntreeJournal {
  return {
    id,
    date: creeLe.slice(0, 10),
    creeLe,
    parfumId: "mfk-grand-soir",
    comboId: null,
    ville: "dubai",
    meteo: { temperature: 24, humidite: 55, vent: null },
    moment: "soir",
    occasion: null,
    dedans: false,
  };
}

const a = entree("a", "2026-12-10T18:00:00.000Z");
const b = entree("b", "2026-12-11T18:00:00.000Z");
const c = entree("c", "2026-12-12T18:00:00.000Z");
const vivante = (e: EntreeJournal): FicheJournal => ({ id: e.id, supprime: false, entree: e });
const trace = (id: string, retireLe = "2026-12-12T20:00:00.000Z"): FicheJournal => ({ id, supprime: true, retireLe });

describe("fusion du journal", () => {
  it("ne touche à rien quand les deux côtés sont identiques", () => {
    const local = [b, a];
    const r = fusionnerJournal(local, {}, [vivante(a), vivante(b)]);
    expect(r.change).toBe(false);
    expect(r.journal).toBe(local);
    expect(r.aEnvoyer).toEqual([]);
  });

  it("envoie ce que la base n'a pas encore, sans modifier l'appareil", () => {
    const r = fusionnerJournal([b, a], {}, [vivante(a)]);
    expect(r.change).toBe(false);
    expect(r.aEnvoyer).toEqual([vivante(b)]);
  });

  it("reçoit les entrées d'un autre appareil, de la plus récente à la plus ancienne", () => {
    const r = fusionnerJournal([b], {}, [vivante(a), vivante(b), vivante(c)]);
    expect(r.change).toBe(true);
    expect(r.journal.map((e) => e.id)).toEqual(["c", "b", "a"]);
    expect(r.aEnvoyer).toEqual([]);
  });

  it("une base vide (ou pas encore chargée) n'efface jamais le journal de l'appareil", () => {
    const r = fusionnerJournal([b, a], {}, []);
    expect(r.change).toBe(false);
    expect(r.journal.map((e) => e.id)).toEqual(["b", "a"]);
    expect(r.aEnvoyer.map((f) => f.id)).toEqual(["b", "a"]);
  });

  it("un retrait fait ici part en ligne sous forme de trace", () => {
    const retires = { a: "2026-12-12T20:00:00.000Z" };
    const r = fusionnerJournal([b], retires, [vivante(a), vivante(b)]);
    expect(r.change).toBe(false);
    expect(r.aEnvoyer).toEqual([trace("a")]);
  });

  it("un retrait fait ailleurs retire l'entrée ici et garde la trace", () => {
    const r = fusionnerJournal([b, a], {}, [trace("a"), vivante(b)]);
    expect(r.change).toBe(true);
    expect(r.journal.map((e) => e.id)).toEqual(["b"]);
    expect(r.retires).toEqual({ a: "2026-12-12T20:00:00.000Z" });
    expect(r.aEnvoyer).toEqual([]);
  });

  it("une entrée retirée ne revient pas, même si la base la renvoie encore", () => {
    const retires = { a: "2026-12-12T20:00:00.000Z" };
    const r = fusionnerJournal([], retires, [vivante(a)]);
    expect(r.journal).toEqual([]);
    expect(r.aEnvoyer).toEqual([trace("a")]);
  });

  it("une entrée retirée avant d'avoir atteint la base n'y laisse rien", () => {
    const r = fusionnerJournal([], { a: "2026-12-12T20:00:00.000Z" }, []);
    expect(r.change).toBe(false);
    expect(r.aEnvoyer).toEqual([]);
  });

  it("deux passes de suite n'ont plus rien à faire", () => {
    const enFace = [vivante(a), trace("b"), vivante(c)];
    const un = fusionnerJournal([b], {}, enFace);
    const deux = fusionnerJournal(un.journal, un.retires, enFace);
    expect(deux.change).toBe(false);
    expect(deux.aEnvoyer).toEqual([]);
  });
});

describe("lecture des documents en ligne", () => {
  it("lit une entrée et une trace de retrait", () => {
    expect(lireFiche("a", { id: "a", supprime: false, entree: a })).toEqual(vivante(a));
    expect(lireFiche("a", { id: "a", supprime: true, retireLe: "2026-12-12T20:00:00.000Z" })).toEqual(trace("a"));
  });

  it("ignore un document mal formé plutôt que de l'afficher", () => {
    expect(lireFiche("a", null)).toBeNull();
    expect(lireFiche("a", { supprime: false })).toBeNull();
    expect(lireFiche("a", { supprime: false, entree: { ...a, id: "autre" } })).toBeNull();
    expect(lireFiche("a", { supprime: false, entree: { id: "a" } })).toBeNull();
  });

  it("refuse des réglages incomplets", () => {
    const bons = {
      villes: [{ id: "dubai", nom: "Dubaï", pays: "Émirats arabes unis", region: null, latitude: 25.2, longitude: 55.27 }],
      villeCourante: "dubai",
      theme: "clair",
      modifieLe: "2026-12-12T10:00:00.000Z",
    };
    expect(lireReglages(bons)).toEqual(bons);
    expect(lireReglages({ ...bons, theme: "rose" })).toBeNull();
    expect(lireReglages({ ...bons, villes: [] })).toBeNull();
    expect(lireReglages({ ...bons, villes: [{ id: "x" }] })).toBeNull();
    expect(lireReglages(undefined)).toBeNull();
  });
});

describe("arbitrage des réglages", () => {
  const enLigne = (modifieLe: string): ReglagesEnLigne => ({ villes: [], villeCourante: "dubai", theme: "sombre", modifieLe });

  it("un appareil jamais réglé reçoit ceux de la base", () => {
    expect(arbitrerReglages(null, enLigne("2026-12-01T00:00:00.000Z"))).toBe("recevoir");
  });

  it("une base vide reçoit ceux de l'appareil, s'il en a", () => {
    expect(arbitrerReglages("2026-12-01T00:00:00.000Z", null)).toBe("envoyer");
    expect(arbitrerReglages(null, null)).toBe("rien");
  });

  it("les plus récents l'emportent", () => {
    expect(arbitrerReglages("2026-12-01T00:00:00.000Z", enLigne("2026-12-02T00:00:00.000Z"))).toBe("recevoir");
    expect(arbitrerReglages("2026-12-03T00:00:00.000Z", enLigne("2026-12-02T00:00:00.000Z"))).toBe("envoyer");
    expect(arbitrerReglages("2026-12-02T00:00:00.000Z", enLigne("2026-12-02T00:00:00.000Z"))).toBe("rien");
  });
});

describe("fusion du journal — une entrée modifiée (réponse à « C'était comment ? »)", () => {
  const notee = { ...a, ressenti: "trop_frais" as const, modifieLe: "2026-12-12T21:00:00.000Z" };

  it("modifiée ici : elle repart en ligne, sans toucher à l'appareil", () => {
    const r = fusionnerJournal([notee], {}, [vivante(a)]);
    expect(r.change).toBe(false);
    expect(r.aEnvoyer).toEqual([vivante(notee)]);
  });

  it("modifiée ailleurs : la version la plus récente remplace celle de l'appareil", () => {
    const r = fusionnerJournal([a], {}, [vivante(notee)]);
    expect(r.change).toBe(true);
    expect(r.journal).toEqual([notee]);
    expect(r.aEnvoyer).toEqual([]);
  });

  it("identique des deux côtés : rien à faire", () => {
    const r = fusionnerJournal([notee], {}, [vivante(notee)]);
    expect(r.change).toBe(false);
    expect(r.aEnvoyer).toEqual([]);
  });
});

describe("fusion des fiches personnelles (appréciations, impressions, règles, goûts)", () => {
  const f = (id: string, modifieLe: string, note = 3) => ({ id, modifieLe, note });
  const t1 = "2026-12-10T10:00:00.000Z";
  const t2 = "2026-12-11T10:00:00.000Z";

  it("ne touche à rien quand les deux côtés sont identiques", () => {
    const local = [f("x", t1), f("y", t2)];
    const r = fusionnerFiches(local, [f("y", t2), f("x", t1)]);
    expect(r.change).toBe(false);
    expect(r.fiches).toBe(local);
    expect(r.aEnvoyer).toEqual([]);
  });

  it("une base vide n'efface rien : tout ce que l'appareil a part en ligne", () => {
    const local = [f("x", t1), f("y", t2)];
    const r = fusionnerFiches(local, []);
    expect(r.fiches).toBe(local);
    expect(r.aEnvoyer).toEqual(local);
  });

  it("reçoit ce qui manque et garde ce qu'il a", () => {
    const r = fusionnerFiches([f("x", t1)], [f("y", t2)]);
    expect(r.change).toBe(true);
    expect(r.fiches.map((x) => x.id).sort()).toEqual(["x", "y"]);
    expect(r.aEnvoyer).toEqual([f("x", t1)]);
  });

  it("pour une même fiche, la version la plus récente l'emporte, d'où qu'elle vienne", () => {
    const recu = fusionnerFiches([f("x", t1, 2)], [f("x", t2, 5)]);
    expect(recu.fiches).toEqual([f("x", t2, 5)]);
    expect(recu.aEnvoyer).toEqual([]);
    const envoye = fusionnerFiches([f("x", t2, 5)], [f("x", t1, 2)]);
    expect(envoye.change).toBe(false);
    expect(envoye.aEnvoyer).toEqual([f("x", t2, 5)]);
  });

  it("un retrait voyage comme une fiche : il ne revient pas", () => {
    const retiree = { ...f("x", t2), supprime: true as const };
    const r = fusionnerFiches([f("x", t1)], [retiree]);
    expect(r.fiches).toEqual([retiree]);
    const encore = fusionnerFiches(r.fiches, [f("x", t1)]);
    expect(encore.change).toBe(false);
    expect(encore.aEnvoyer).toEqual([retiree]);
  });

  it("premier rapprochement d'un appareil avec un compte : ce qui est en ligne l'emporte", () => {
    const r = fusionnerFiches([f("gouts", t2, 1), f("neuve", t2)], [f("gouts", t1, 5)], "distant");
    expect(r.fiches.find((x) => x.id === "gouts")).toEqual(f("gouts", t1, 5));
    expect(r.aEnvoyer).toEqual([f("neuve", t2)]);
  });

  it("deux passes de suite n'ont plus rien à faire", () => {
    const un = fusionnerFiches([f("x", t1)], [f("y", t2)]);
    const enFace = [f("y", t2), ...un.aEnvoyer];
    const deux = fusionnerFiches(un.fiches, enFace);
    expect(deux.change).toBe(false);
    expect(deux.aEnvoyer).toEqual([]);
  });
});

describe("lecture des fiches personnelles en ligne", () => {
  const le = "2026-12-12T10:00:00.000Z";

  it("lit chaque genre de fiche", () => {
    expect(lireFichePerso("app-x", { id: "app-x", genre: "appreciation", parfumId: "x", note: 5, modifieLe: le })).not.toBeNull();
    expect(lireFichePerso("app-x", { id: "app-x", genre: "appreciation", parfumId: "x", note: null, modifieLe: le })).not.toBeNull();
    expect(
      lireFichePerso("imp-1", { id: "imp-1", genre: "impression", parfumId: "x", tenue: 7.5, sillage: null, projection: 6, commentaire: "", noteeLe: "2026-12-12", ville: "Dubaï", temperature: 25, modifieLe: le }),
    ).not.toBeNull();
    expect(
      lireFichePerso("reg-1", { id: "reg-1", genre: "regle", parfumId: "x", regle: { si: { temperature_max_c: 26 }, effet: "ecarter", raison: "Trop frais." }, creeLe: le, modifieLe: le }),
    ).not.toBeNull();
    expect(lireFichePerso("gouts", { id: "gouts", genre: "gouts", grille: null, coupes: ["soir"], valideLe: null, parcoursLe: null, modifieLe: le })).not.toBeNull();
    expect(lireFichePerso("climat-dubai", { id: "climat-dubai", genre: "climat", villeId: "dubai", decalage: 8, modifieLe: le })).not.toBeNull();
    expect(lireFichePerso("climat-dubai", { id: "climat-dubai", genre: "climat", villeId: "dubai", decalage: 8, modifieLe: le, supprime: true })).not.toBeNull();
  });

  it("« être senti » voyage avec mes goûts ; une valeur inconnue est laissée de côté, pas la fiche", () => {
    const gouts = { id: "gouts", genre: "gouts", grille: null, coupes: ["soir"], valideLe: null, parcoursLe: null, modifieLe: le };
    expect(lireFichePerso("gouts", { ...gouts, etreSenti: "important" })).toEqual({ ...gouts, etreSenti: "important" });
    expect(lireFichePerso("gouts", { ...gouts, etreSenti: null })).toEqual({ ...gouts, etreSenti: null });
    // Une fiche d'avant la 1.3 n'a pas le champ : elle est lue telle quelle.
    expect(lireFichePerso("gouts", gouts)).toEqual(gouts);
    expect(lireFichePerso("gouts", { ...gouts, etreSenti: "énormément" })).toEqual(gouts);
    expect(lireFichePerso("gouts", { ...gouts, etreSenti: 2 })).toEqual(gouts);
  });

  it("ignore ce qui est mal formé", () => {
    expect(lireFichePerso("app-x", { id: "autre", genre: "appreciation", parfumId: "x", note: 5, modifieLe: le })).toBeNull();
    expect(lireFichePerso("app-x", { id: "app-x", genre: "appreciation", parfumId: "x", note: 9, modifieLe: le })).toBeNull();
    expect(lireFichePerso("imp-1", { id: "imp-1", genre: "impression", parfumId: "x", tenue: 12, sillage: null, projection: null, commentaire: "", noteeLe: "2026-12-12", modifieLe: le })).toBeNull();
    expect(lireFichePerso("reg-1", { id: "reg-1", genre: "regle", parfumId: "x", regle: { si: {}, effet: "malus", raison: "Sans points." }, creeLe: le, modifieLe: le })).toBeNull();
    expect(lireFichePerso("climat-dubai", { id: "climat-dubai", genre: "climat", villeId: "dubai", decalage: "8", modifieLe: le })).toBeNull();
    expect(lireFichePerso("climat-dubai", { id: "climat-dubai", genre: "climat", decalage: 8, modifieLe: le })).toBeNull();
    expect(lireFichePerso("z", { id: "z", genre: "inconnu", modifieLe: le })).toBeNull();
    expect(lireFichePerso("z", "texte")).toBeNull();
  });
});

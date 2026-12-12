import { describe, expect, it } from "vitest";
import type { EntreeJournal } from "../src/etat/journal";
import { arbitrerReglages, fusionnerJournal, lireFiche, lireReglages, type FicheJournal, type ReglagesEnLigne } from "../src/nuage/fusion";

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

import { beforeEach, describe, expect, it } from "vitest";
import { ajouterAuJournal, journal, journalRetires, retirerDuJournal, type EntreeJournal } from "../src/etat/journal";
import { enregistrerImpression, fichesPerso, noterAppreciation, retirerImpression, validerGouts, vueDe, changerGout } from "../src/etat/perso";
import { theme, villeCourante, villes, VILLES_PREREGLEES } from "../src/etat/reglages";
import { compteDesFiches, compteDesReglages, suivre } from "../src/nuage/nuage";

/** Une base en mémoire qui se comporte comme Firestore pour ce que l'app en utilise. */
function fausseBase() {
  type Ecoute = { chemin: string; col: boolean; rappel: (s: unknown) => void };
  const docs = new Map<string, unknown>();
  const ecoutes: Ecoute[] = [];
  let ecritures = 0;
  const meta = { fromCache: false, hasPendingWrites: false };
  const instantane = (e: Ecoute) =>
    e.col
      ? {
          docs: [...docs].filter(([c]) => c.startsWith(`${e.chemin}/`)).map(([c, d]) => ({ id: c.slice(e.chemin.length + 1), data: () => d })),
          metadata: meta,
        }
      : { exists: () => docs.has(e.chemin), data: () => docs.get(e.chemin), metadata: meta };
  const prevenir = (chemin: string) => {
    for (const e of [...ecoutes]) if (e.col ? chemin.startsWith(`${e.chemin}/`) : chemin === e.chemin) e.rappel(instantane(e));
  };
  const F = {
    collection: (_db: unknown, ...segments: string[]) => ({ chemin: segments.join("/"), col: true }),
    doc: (parent: { chemin: string }, ...segments: string[]) => ({ chemin: [parent.chemin, ...segments].filter(Boolean).join("/"), col: false }),
    setDoc: async (ref: { chemin: string }, donnees: unknown) => {
      ecritures++;
      docs.set(ref.chemin, structuredClone(donnees));
      await Promise.resolve();
      prevenir(ref.chemin);
    },
    onSnapshot: (ref: { chemin: string; col: boolean }, _options: unknown, rappel: (s: unknown) => void) => {
      const e: Ecoute = { ...ref, rappel };
      ecoutes.push(e);
      queueMicrotask(() => ecoutes.includes(e) && rappel(instantane(e)));
      return () => void ecoutes.splice(ecoutes.indexOf(e), 1);
    },
  };
  return {
    base: { F, db: { chemin: "" } } as unknown as Parameters<typeof suivre>[0],
    docs,
    ecritures: () => ecritures,
    /** Une écriture faite par un autre appareil. */
    ailleurs(chemin: string, donnees: unknown) {
      docs.set(chemin, donnees);
      prevenir(chemin);
    },
  };
}

const repos = () => new Promise((r) => setTimeout(r, 5));
const port = { parfumId: "mfk-grand-soir", comboId: null, ville: "dubai", meteo: null, moment: "soir", occasion: null, dedans: false } as const;
const J = "users/moi/journal";
const R = "users/moi/reglages/app";
const P = "users/moi/perso";

function entreeDAilleurs(id: string): EntreeJournal {
  return { ...port, id, date: "2026-12-01", creeLe: "2026-12-01T18:00:00.000Z" };
}

let arreter: (() => void) | null = null;

beforeEach(async () => {
  arreter?.();
  arreter = null;
  journal.ecrire([]);
  journalRetires.ecrire({});
  villes.ecrire(VILLES_PREREGLEES);
  villeCourante.ecrire("dubai");
  theme.ecrire("sombre");
  compteDesReglages.ecrire(null);
  fichesPerso.ecrire([]);
  compteDesFiches.ecrire(null);
  await repos();
});

describe("synchronisation du journal", () => {
  it("à la connexion, envoie le journal de l'appareil et reçoit celui de la base", async () => {
    const b = fausseBase();
    const locale = ajouterAuJournal(port);
    b.docs.set(`${J}/x1`, { id: "x1", supprime: false, entree: entreeDAilleurs("x1") });
    arreter = suivre(b.base, "moi");
    await repos();
    expect(b.docs.get(`${J}/${locale.id}`)).toEqual({ id: locale.id, supprime: false, entree: locale });
    expect(journal.lire().map((e) => e.id)).toEqual([locale.id, "x1"]);
  });

  it("un port ajouté ensuite part en ligne, une seule fois", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    const avant = b.ecritures();
    const e = ajouterAuJournal(port);
    await repos();
    expect(b.docs.has(`${J}/${e.id}`)).toBe(true);
    expect(b.ecritures() - avant).toBe(1);
  });

  it("un port retiré ici laisse une trace en ligne et ne revient pas", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    const e = ajouterAuJournal(port);
    await repos();
    retirerDuJournal(e.id);
    await repos();
    expect(b.docs.get(`${J}/${e.id}`)).toMatchObject({ id: e.id, supprime: true });
    expect(journal.lire()).toEqual([]);
  });

  it("un port ajouté puis retiré sur un autre appareil suit ici", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    b.ailleurs(`${J}/x2`, { id: "x2", supprime: false, entree: entreeDAilleurs("x2") });
    await repos();
    expect(journal.lire().map((e) => e.id)).toEqual(["x2"]);
    b.ailleurs(`${J}/x2`, { id: "x2", supprime: true, retireLe: "2026-12-02T08:00:00.000Z" });
    await repos();
    expect(journal.lire()).toEqual([]);
    expect(journalRetires.lire()).toEqual({ x2: "2026-12-02T08:00:00.000Z" });
  });

  it("recevoir des données ne les renvoie pas en ligne", async () => {
    const b = fausseBase();
    b.docs.set(`${J}/x3`, { id: "x3", supprime: false, entree: entreeDAilleurs("x3") });
    arreter = suivre(b.base, "moi");
    await repos();
    expect(journal.lire()).toHaveLength(1);
    // Seuls les réglages de l'appareil sont partis (la base n'en avait pas) : rien dans le journal.
    expect(b.docs.get(`${J}/x3`)).toEqual({ id: "x3", supprime: false, entree: entreeDAilleurs("x3") });
    expect([...b.docs.keys()].filter((c) => c.startsWith(J))).toEqual([`${J}/x3`]);
    expect(b.ecritures()).toBe(1);
    expect(b.docs.has(R)).toBe(true);
  });

  it("après la déconnexion, plus rien ne part", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    const avant = b.ecritures();
    arreter();
    arreter = null;
    ajouterAuJournal(port);
    theme.ecrire("clair");
    await repos();
    expect(b.ecritures()).toBe(avant);
  });
});

describe("synchronisation des réglages", () => {
  it("un réglage changé ici part en ligne", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    theme.ecrire("clair");
    await repos();
    expect(b.docs.get(R)).toMatchObject({ theme: "clair", villeCourante: "dubai" });
  });

  it("des réglages plus récents venus d'ailleurs s'appliquent ici, sans repartir", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    const avant = b.ecritures();
    b.ailleurs(R, { villes: VILLES_PREREGLEES, villeCourante: "rouen", theme: "clair", modifieLe: "2999-01-01T00:00:00.000Z" });
    await repos();
    expect(villeCourante.lire()).toBe("rouen");
    expect(theme.lire()).toBe("clair");
    expect(b.ecritures()).toBe(avant);
  });

  it("à la première connexion d'un appareil, les réglages de la base l'emportent, même plus anciens", async () => {
    const b = fausseBase();
    theme.ecrire("clair");
    b.docs.set(R, { villes: VILLES_PREREGLEES, villeCourante: "rouen", theme: "sombre", modifieLe: "2000-01-01T00:00:00.000Z" });
    arreter = suivre(b.base, "moi");
    await repos();
    expect(theme.lire()).toBe("sombre");
    expect(villeCourante.lire()).toBe("rouen");
    expect(b.ecritures()).toBe(0);
  });

  it("ensuite, des réglages plus anciens venus d'ailleurs sont remplacés par ceux d'ici", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    theme.ecrire("clair");
    await repos();
    b.ailleurs(R, { villes: VILLES_PREREGLEES, villeCourante: "rouen", theme: "sombre", modifieLe: "2000-01-01T00:00:00.000Z" });
    await repos();
    expect(theme.lire()).toBe("clair");
    expect(b.docs.get(R)).toMatchObject({ theme: "clair", villeCourante: "dubai" });
  });
});

describe("synchronisation de mes données personnelles", () => {
  const dAilleurs = (note: number, modifieLe: string) => ({ id: "app-mfk-grand-soir", genre: "appreciation", parfumId: "mfk-grand-soir", note, modifieLe });

  it("une appréciation, une impression et mes goûts partent en ligne", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    await repos();
    noterAppreciation("mfk-grand-soir", 5);
    const imp = enregistrerImpression("mfk-grand-soir", { tenue: 8.5, sillage: 7, projection: null, commentaire: "Tient toute la soirée." }, { ville: "Dubaï", temperature: 24 })!;
    changerGout("frais", "doux", 2);
    await repos();
    expect(b.docs.get(`${P}/app-mfk-grand-soir`)).toMatchObject({ genre: "appreciation", note: 5 });
    expect(b.docs.get(`${P}/${imp.id}`)).toMatchObject({ genre: "impression", tenue: 8.5, sillage: 7, projection: null, ville: "Dubaï", temperature: 24 });
    expect(b.docs.get(`${P}/gouts`)).toMatchObject({ genre: "gouts", valideLe: null });
    expect((b.docs.get(`${P}/gouts`) as { grille: Record<string, Record<string, number>> }).grille.frais!.doux).toBe(2);
  });

  it("à la connexion, ce que l'appareil a déjà part en ligne et ce qui est en ligne arrive ici", async () => {
    const b = fausseBase();
    noterAppreciation("ysl-babycat", 4);
    b.docs.set(`${P}/app-mfk-grand-soir`, dAilleurs(5, "2026-12-01T10:00:00.000Z"));
    arreter = suivre(b.base, "moi");
    await repos();
    expect(vueDe(fichesPerso.lire()).appreciation).toEqual({ "ysl-babycat": 4, "mfk-grand-soir": 5 });
    expect(b.docs.get(`${P}/app-ysl-babycat`)).toMatchObject({ note: 4 });
  });

  it("une impression retirée ici laisse sa trace en ligne et ne revient pas", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    const imp = enregistrerImpression("mfk-grand-soir", { tenue: 8, sillage: null, projection: null, commentaire: "" }, { ville: null, temperature: null })!;
    await repos();
    retirerImpression(imp.id);
    await repos();
    expect(b.docs.get(`${P}/${imp.id}`)).toMatchObject({ supprime: true });
    expect(vueDe(fichesPerso.lire()).impressions).toEqual({});
  });

  it("une fiche plus récente venue d'ailleurs s'applique ici, sans repartir", async () => {
    const b = fausseBase();
    arreter = suivre(b.base, "moi");
    noterAppreciation("mfk-grand-soir", 2);
    await repos();
    const avant = b.ecritures();
    b.ailleurs(`${P}/app-mfk-grand-soir`, dAilleurs(5, "2999-01-01T00:00:00.000Z"));
    await repos();
    expect(vueDe(fichesPerso.lire()).appreciation["mfk-grand-soir"]).toBe(5);
    expect(b.ecritures()).toBe(avant);
  });

  it("à la première connexion d'un appareil, mes goûts déjà en ligne l'emportent sur ceux d'un appareil neuf", async () => {
    const b = fausseBase();
    validerGouts();
    b.docs.set(`${P}/gouts`, { id: "gouts", genre: "gouts", grille: { frais: { doux: -2 } }, coupes: ["soir"], valideLe: "2026-11-01T10:00:00.000Z", parcoursLe: null, modifieLe: "2026-11-01T10:00:00.000Z" });
    arreter = suivre(b.base, "moi");
    await repos();
    const gouts = vueDe(fichesPerso.lire()).gouts!;
    expect(gouts.coupes).toEqual(["soir"]);
    expect(gouts.valideLe).toBe("2026-11-01T10:00:00.000Z");
    expect(b.docs.get(`${P}/gouts`)).toMatchObject({ coupes: ["soir"] });
  });

  it("un document en ligne mal formé est ignoré", async () => {
    const b = fausseBase();
    b.docs.set(`${P}/casse`, { id: "casse", genre: "appreciation", parfumId: "x", note: 42, modifieLe: "2026-12-01T10:00:00.000Z" });
    arreter = suivre(b.base, "moi");
    await repos();
    expect(fichesPerso.lire()).toEqual([]);
  });
});

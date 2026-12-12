import { beforeEach, describe, expect, it } from "vitest";
import { ajouterAuJournal, bilanDesPorts, journal, journalRetires, preciserOccasion, type EntreeJournal } from "../src/etat/journal";
import { fusionnerJournal, lireFiche } from "../src/nuage/fusion";
import { composerSauvegarde, lireSauvegarde } from "../src/etat/sauvegarde";

const port = { parfumId: "mfk-grand-soir", comboId: null, ville: "Dubaï", meteo: { temperature: 25, humidite: 50, vent: 11, rafales: 18, niveauVent: "sensible" }, moment: "soir", occasion: null, dedans: false } as const;

beforeEach(() => {
  journal.ecrire([]);
  journalRetires.ecrire({});
});

/** Une entrée écrite à la main, pour choisir sa date. */
function entree(id: string, date: string, m: Partial<EntreeJournal> = {}): EntreeJournal {
  return { ...port, id, date, creeLe: `${date}T18:00:00.000Z`, ...m };
}

describe("journal — ce que je porte, à quel moment, pour quelle occasion", () => {
  it("un port retient ce que « Que porter ? » en disait au moment du choix", () => {
    const e = ajouterAuJournal({ ...port, occasion: "soiree", proposition: { rang: 5, sur: 33, adequation: 88, liste: "compatibles" } });
    expect(journal.lire()[0]).toEqual(e);
    expect(e.moment).toBe("soir");
    expect(e.occasion).toBe("soiree");
    expect(e.proposition).toEqual({ rang: 5, sur: 33, adequation: 88, liste: "compatibles" });
    // Hors classement (écarté par une règle, huile, en pause) : `null`, et non « absent ».
    expect(ajouterAuJournal({ ...port, proposition: null }).proposition).toBeNull();
    // Une entrée d'avant n'a pas le champ.
    expect("proposition" in ajouterAuJournal(port)).toBe(false);
  });

  it("je précise l'occasion après coup : l'entrée est datée, pour que la synchronisation la fasse suivre", () => {
    const e = ajouterAuJournal(port);
    expect(e.occasion).toBeNull();
    expect(e.modifieLe).toBeUndefined();
    preciserOccasion(e.id, "rendez-vous");
    const apres = journal.lire()[0]!;
    expect(apres.occasion).toBe("rendez-vous");
    expect(typeof apres.modifieLe).toBe("string");
    expect({ ...apres, occasion: null, modifieLe: undefined }).toEqual({ ...e, modifieLe: undefined });
    // Revenir à « sans occasion précise ».
    preciserOccasion(e.id, null);
    expect(journal.lire()[0]!.occasion).toBeNull();
  });

  it("redire la même occasion ne change rien, ni une entrée inconnue", () => {
    const e = ajouterAuJournal({ ...port, occasion: "bureau" });
    const avant = journal.lire()[0];
    preciserOccasion(e.id, "bureau");
    preciserOccasion("inconnue", "soiree");
    expect(journal.lire()[0]).toBe(avant);
  });

  it("entre deux appareils, l'occasion précisée le plus récemment l'emporte", () => {
    const ici = entree("a", "2026-12-12", { occasion: "soiree", modifieLe: "2026-12-12T20:00:00.000Z" });
    const enFace = entree("a", "2026-12-12", { occasion: "rendez-vous", modifieLe: "2026-12-12T21:00:00.000Z" });
    const f = fusionnerJournal([ici], {}, [{ id: "a", supprime: false, entree: enFace }]);
    expect(f.journal[0]!.occasion).toBe("rendez-vous");
    const g = fusionnerJournal([enFace], {}, [{ id: "a", supprime: false, entree: ici }]);
    expect(g.journal[0]!.occasion).toBe("rendez-vous");
    expect(g.aEnvoyer).toEqual([{ id: "a", supprime: false, entree: enFace }]);
  });

  it("la place au classement fait l'aller-retour en ligne et dans le fichier exporté", () => {
    const e = entree("a", "2026-12-12", { occasion: "soiree", proposition: { rang: 2, sur: 33, adequation: 93, liste: "trois" } });
    const lue = lireFiche("a", JSON.parse(JSON.stringify({ entree: e })));
    expect(lue).toEqual({ id: "a", supprime: false, entree: e });
    const fichier = JSON.parse(JSON.stringify(composerSauvegarde({ journal: [e], retires: {}, fiches: [], villes: [], villeCourante: "dubai", theme: "sombre" })));
    expect(lireSauvegarde(fichier)!.journal).toEqual([e]);
  });
});

describe("journal — le décompte de ce que je porte le plus", () => {
  const entrees: EntreeJournal[] = [
    entree("1", "2026-12-01", { occasion: "soiree", proposition: { rang: 1, sur: 33, adequation: 93, liste: "trois" }, ressenti: "parfait" }),
    entree("2", "2026-12-05", { occasion: "soiree", dedans: true, proposition: { rang: 6, sur: 33, adequation: 85, liste: "compatibles" } }),
    entree("3", "2026-12-09", { moment: "nuit", proposition: null }),
    entree("4", "2026-11-28", {}),
    entree("5", "2026-12-10", { parfumId: "lv-afternoon-swim", moment: "jour", occasion: "sport-plage", proposition: { rang: 30, sur: 33, adequation: 28, liste: "reste" }, ressenti: "trop_frais" }),
    entree("6", "2026-12-03", { parfumId: "ysl-babycat", occasion: "rendez-vous" }),
  ];
  const noms: Record<string, string> = { "mfk-grand-soir": "Grand Soir", "lv-afternoon-swim": "Afternoon Swim", "ysl-babycat": "Babycat" };

  it("compte les ports par parfum, du plus porté au moins porté ; à égalité, le plus récent d'abord", () => {
    const b = bilanDesPorts(entrees, (id) => noms[id] ?? id);
    expect(b.ports).toBe(6);
    expect(b.du).toBe("2026-11-28");
    expect(b.au).toBe("2026-12-10");
    expect(b.par_parfum.map((x) => [x.nom, x.ports, x.dernier_port])).toEqual([
      ["Grand Soir", 4, "2026-12-09"],
      ["Afternoon Swim", 1, "2026-12-10"],
      ["Babycat", 1, "2026-12-03"],
    ]);
  });

  it("dit à quel moment et pour quelle occasion, dehors ou dedans, et ce que j'en ai pensé", () => {
    const gs = bilanDesPorts(entrees).par_parfum[0]!;
    expect(gs.parfum).toBe("mfk-grand-soir");
    expect(gs.par_moment).toEqual({ soir: 3, nuit: 1 });
    expect(gs.par_occasion).toEqual({ soiree: 2, non_precisee: 2 });
    expect([gs.dehors, gs.dedans]).toEqual([3, 1]);
    expect(gs.ressentis).toEqual({ parfait: 1 });
  });

  it("dit si je suivais les propositions, seulement pour les ports où l'app l'a retenu", () => {
    const [gs, swim, babycat] = bilanDesPorts(entrees).par_parfum;
    // Quatre ports de Grand Soir : un sans avis retenu (entrée d'avant), un hors classement.
    expect([gs!.avis_connu, gs!.dans_les_trois, gs!.parmi_les_compatibles, gs!.ailleurs]).toEqual([3, 1, 1, 1]);
    expect([swim!.avis_connu, swim!.dans_les_trois, swim!.parmi_les_compatibles, swim!.ailleurs]).toEqual([1, 0, 0, 1]);
    expect([babycat!.avis_connu, babycat!.dans_les_trois, babycat!.parmi_les_compatibles, babycat!.ailleurs]).toEqual([0, 0, 0, 0]);
  });

  it("un journal vide donne un décompte vide", () => {
    expect(bilanDesPorts([])).toEqual({ ports: 0, du: null, au: null, par_parfum: [] });
  });

  it("l'export joint le décompte au journal, avec le nom de chaque parfum", () => {
    const s = composerSauvegarde({ journal: entrees, retires: {}, fiches: [], villes: [], villeCourante: "dubai", theme: "sombre" });
    expect(s.journal).toBe(entrees);
    expect(s.bilan_des_ports.ports).toBe(6);
    expect(s.bilan_des_ports.par_parfum.map((x) => x.nom)).toEqual(["Grand Soir", "Afternoon Swim", "Babycat"]);
    expect(s.bilan_des_ports).toEqual(bilanDesPorts(entrees, (id) => noms[id]!));
  });
});

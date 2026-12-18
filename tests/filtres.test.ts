/**
 * Les filtres du vestiaire (mise à jour 1.5) : Style, Saison, Intensité, qui s'additionnent.
 * Les résultats attendus sont lus dans `tests_filtres` (`data/maj/olfactotheque_maj_v1.5.json`), calculés
 * par la référence de `docs/maj-1.5.md` (§4) sur la base 1.5.0 sans aucune saisie dans l'app.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { GROUPES, GROUPE_PAR_PARFUM } from "../src/domaine/familles";
import {
  AUCUNE_SAISIE,
  avecPuce,
  basculer,
  compteur,
  estActive,
  filtreActif,
  filtrer,
  INTENSITES,
  intensiteDe,
  ligneVide,
  lireFiltres,
  SANS_FILTRE,
  styleOk,
  viderLigne,
  type FiltresVestiaire,
  type PuceFiltre,
} from "../src/domaine/filtres";
import { evaluer } from "../src/domaine/reco";
import { SAISONS } from "../src/domaine/schema";
import { donneesPourMoteur, enregistrerImpression, fichesPerso, noterAppreciation, vueDe } from "../src/etat/perso";

const db = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"))).catalogue!;
const parfums = db.parfums;
const ids = (liste: { id: string }[]) => liste.map((p) => p.id);
const vue = () => vueDe(fichesPerso.lire());

interface FiltresDeReference {
  coup_de_coeur?: boolean;
  styles?: string[];
  saisons?: string[];
  intensites?: number[];
}
interface Scenario {
  id: string;
  libelle: string;
  filtres: FiltresDeReference;
  /** Ce que Simon aurait noté sur sa peau dans l'app avant de filtrer. */
  impressions?: Record<string, { sillage_sur_10: number; projection_sur_10: number }>;
  attendu: { nombre: number; ids: string[]; noms: string[] };
}
interface Compteurs {
  id: string;
  filtres: FiltresDeReference;
  attendu: { ligne: "saisons" | "intensites" | "coup_de_coeur"; valeur: string | number | boolean; nombre: number }[];
}
const reference = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.5.json", "utf8")).tests_filtres as {
  hypotheses: string[];
  scenarios: Scenario[];
  compteurs: Compteurs[];
};

/** Les filtres de la référence, dans la forme de l'app. Rien ne doit se perdre en route. */
function filtresDe(f: FiltresDeReference): FiltresVestiaire {
  const lus = lireFiltres({ coupDeCoeur: f.coup_de_coeur ?? false, styles: f.styles ?? [], saisons: f.saisons ?? [], intensites: f.intensites ?? [] });
  expect(lus.styles).toHaveLength(f.styles?.length ?? 0);
  expect(lus.saisons).toHaveLength(f.saisons?.length ?? 0);
  expect(lus.intensites).toHaveLength(f.intensites?.length ?? 0);
  return lus;
}
const puceDe = (c: Compteurs["attendu"][number]): PuceFiltre =>
  c.ligne === "coup_de_coeur" ? { ligne: "coupDeCoeur" } : c.ligne === "saisons" ? { ligne: "saisons", valeur: c.valeur as (typeof SAISONS)[number] } : { ligne: "intensites", valeur: c.valeur as 1 | 2 | 3 | 4 };

function noterSurMaPeau(impressions: Scenario["impressions"]): void {
  for (const [id, n] of Object.entries(impressions ?? {})) {
    enregistrerImpression(id, { tenue: null, sillage: n.sillage_sur_10, projection: n.projection_sur_10, commentaire: "" }, { ville: null, temperature: null });
  }
}

beforeEach(() => fichesPerso.ecrire([]));

describe("filtres du vestiaire — les scénarios de la référence", () => {
  it("la base est en 1.5.0 et porte les libellés des trois lignes", () => {
    expect(db.meta.version).toBe("1.5.0");
    const lignes = db.echelles.filtres_vestiaire;
    expect(lignes.ordre_des_lignes).toEqual(["style", "saison", "intensite"]);
    expect([lignes.lignes.style.libelle, lignes.lignes.saison.libelle, lignes.lignes.intensite.libelle]).toEqual(["Style", "Saison", "Intensité"]);
    expect(lignes.lignes.saison.choix).toEqual({ printemps: "Printemps", ete: "Été", automne: "Automne", hiver: "Hiver" });
    expect(lignes.lignes.intensite.choix).toEqual({ "1": "Léger", "2": "Modéré", "3": "Fort", "4": "Très fort" });
    expect([lignes.lignes.saison.tous, lignes.lignes.intensite.tous]).toEqual(["Toutes", "Toutes"]);
  });

  it("les douze scénarios sont là", () => {
    expect(reference.scenarios).toHaveLength(12);
    expect(reference.compteurs).toHaveLength(2);
  });

  it.each(reference.scenarios)("$libelle : $attendu.nombre parfum(s)", (s) => {
    noterSurMaPeau(s.impressions);
    const liste = filtrer(parfums, filtresDe(s.filtres), vue());
    // Même liste, dans l'ordre de la base.
    expect(ids(liste)).toEqual(s.attendu.ids);
    expect(liste.map((p) => p.nom)).toEqual(s.attendu.noms);
    expect(liste).toHaveLength(s.attendu.nombre);
  });

  it.each(reference.compteurs)("compteurs des puces : $id", (c) => {
    const filtres = filtresDe(c.filtres);
    for (const attendu of c.attendu) {
      expect({ ...attendu, nombre: compteur(parfums, filtres, puceDe(attendu), vue()) }).toEqual(attendu);
    }
  });

  it("avec Hiver choisi, Printemps affiche 38 : la toucher ajoute les parfums de printemps à ceux d'hiver", () => {
    const hiver = avecPuce(SANS_FILTRE, { ligne: "saisons", valeur: "hiver" });
    expect(filtrer(parfums, hiver)).toHaveLength(30);
    expect(compteur(parfums, hiver, { ligne: "saisons", valeur: "printemps" })).toBe(38);
    expect(filtrer(parfums, avecPuce(hiver, { ligne: "saisons", valeur: "printemps" }))).toHaveLength(38);
  });
});

describe("filtres du vestiaire — les règles", () => {
  const coeur: PuceFiltre = { ligne: "coupDeCoeur" };
  const hiver: PuceFiltre = { ligne: "saisons", valeur: "hiver" };
  const tresFort: PuceFiltre = { ligne: "intensites", valeur: 4 };

  it("sans filtre, tout passe : les 38 parfums, huiles comprises, dans l'ordre donné", () => {
    expect(filtreActif(SANS_FILTRE)).toBe(false);
    expect(ids(filtrer(parfums, SANS_FILTRE))).toEqual(ids(parfums));
    expect(filtrer(parfums, SANS_FILTRE).filter((p) => p.format === "huile")).toHaveLength(4);
    // L'ordre de l'écran n'est pas touché : la liste filtrée garde celui qu'on lui donne.
    const parNom = [...parfums].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    const hiverSeul = avecPuce(SANS_FILTRE, hiver);
    expect(ids(filtrer(parNom, hiverSeul))).toEqual(ids(parNom.filter((p) => p.usage.saisons.includes("hiver"))));
  });

  it("entre les lignes « et » : Coup de cœur + Hiver + Très fort", () => {
    const f = [coeur, hiver, tresFort].reduce(avecPuce, SANS_FILTRE);
    expect(filtrer(parfums, f).map((p) => p.nom)).toEqual(["Musc Nurāsana", "Grand Soir"]);
    for (const p of filtrer(parfums, f)) {
      expect(p.perso.appreciation).toBe(5);
      expect(p.usage.saisons).toContain("hiver");
      expect(p.performance.puissance).toBe(4);
    }
  });

  it("dans une ligne « ou » : Fort + Très fort = puissance 3 ou 4", () => {
    const f = avecPuce(avecPuce(SANS_FILTRE, tresFort), { ligne: "intensites", valeur: 3 });
    expect(f.intensites).toEqual([3, 4]);
    expect(ids(filtrer(parfums, f))).toEqual(ids(parfums.filter((p) => p.performance.puissance >= 3)));
    expect(filtrer(parfums, f)).toHaveLength(14 + 8);
  });

  it("les familles de la ligne Style : la règle d'avant, une grande famille par parfum, à plusieurs choix", () => {
    // Chaque parfum est rangé dans une seule famille : les sept compteurs font la collection.
    const parFamille = GROUPES.map((g) => compteur(parfums, SANS_FILTRE, { ligne: "styles", valeur: g.id }));
    expect(parFamille.reduce((a, b) => a + b, 0)).toBe(38);
    expect(parFamille.every((n) => n > 0)).toBe(true);
    for (const g of GROUPES) {
      const liste = filtrer(parfums, avecPuce(SANS_FILTRE, { ligne: "styles", valeur: g.id }));
      expect(ids(liste)).toEqual(ids(parfums.filter((p) => GROUPE_PAR_PARFUM[p.id] === g.id)));
    }
    // Frais + Boisé : l'un ou l'autre.
    const deux = avecPuce(avecPuce(SANS_FILTRE, { ligne: "styles", valeur: "boise" }), { ligne: "styles", valeur: "frais" });
    expect(deux.styles).toEqual(["frais", "boise"]);
    expect(filtrer(parfums, deux)).toHaveLength(7 + 5);
    expect(filtrer(parfums, deux).every((p) => styleOk(p, ["frais"]) || styleOk(p, ["boise"]))).toBe(true);
  });

  it("Coup de cœur s'ajoute aux familles en « et » : mes coups de cœur boisés, ambrés", () => {
    const boises = avecPuce(avecPuce(SANS_FILTRE, coeur), { ligne: "styles", valeur: "boise" });
    expect(filtrer(parfums, boises).map((p) => p.nom)).toEqual(["Safari Extreme"]);
    const boisesOuAmbres = avecPuce(boises, { ligne: "styles", valeur: "ambre" });
    expect(filtrer(parfums, boisesOuAmbres).map((p) => p.nom)).toEqual(["Safari Extreme", "Grand Soir", "Ambre Supermassive", "Babycat"]);
    // Le compteur d'une famille tient compte du coup de cœur déjà choisi.
    expect(compteur(parfums, avecPuce(SANS_FILTRE, coeur), { ligne: "styles", valeur: "ambre" })).toBe(3);
    expect(compteur(parfums, avecPuce(SANS_FILTRE, coeur), { ligne: "styles", valeur: "oud" })).toBe(0);
  });

  it("toucher une puce l'allume, la retoucher l'éteint", () => {
    const allumee = basculer(SANS_FILTRE, hiver);
    expect(estActive(allumee, hiver)).toBe(true);
    expect(filtreActif(allumee)).toBe(true);
    expect(basculer(allumee, hiver)).toEqual(SANS_FILTRE);
    expect(basculer(basculer(SANS_FILTRE, coeur), coeur)).toEqual(SANS_FILTRE);
    // Toucher deux fois la même puce ne l'ajoute pas deux fois.
    expect(avecPuce(allumee, hiver).saisons).toEqual(["hiver"]);
  });

  it("« Tous » et « Toutes » sont allumés quand leur ligne est vide, et ne vident que leur ligne", () => {
    const tout = [coeur, { ligne: "styles", valeur: "ambre" } as PuceFiltre, hiver, tresFort].reduce(avecPuce, SANS_FILTRE);
    expect([ligneVide(tout, "style"), ligneVide(tout, "saison"), ligneVide(tout, "intensite")]).toEqual([false, false, false]);
    expect(viderLigne(tout, "style")).toEqual({ coupDeCoeur: false, styles: [], saisons: ["hiver"], intensites: [4] });
    expect(viderLigne(tout, "saison")).toEqual({ coupDeCoeur: true, styles: ["ambre"], saisons: [], intensites: [4] });
    expect(viderLigne(tout, "intensite")).toEqual({ coupDeCoeur: true, styles: ["ambre"], saisons: ["hiver"], intensites: [] });
    // Le coup de cœur seul suffit à éteindre « Tous ».
    expect(ligneVide(avecPuce(SANS_FILTRE, coeur), "style")).toBe(false);
    expect([ligneVide(SANS_FILTRE, "style"), ligneVide(SANS_FILTRE, "saison"), ligneVide(SANS_FILTRE, "intensite")]).toEqual([true, true, true]);
  });

  it("aucun résultat : Coup de cœur + Été ne garde rien, et les puces qui ne mèneraient à rien sont à 0", () => {
    const f = avecPuce(avecPuce(SANS_FILTRE, coeur), { ligne: "saisons", valeur: "ete" });
    expect(filtrer(parfums, f)).toEqual([]);
    // Avec Coup de cœur choisi, la puce Été est à 0 (grisée), comme Léger et Modéré.
    const avecCoeur = avecPuce(SANS_FILTRE, coeur);
    expect(compteur(parfums, avecCoeur, { ligne: "saisons", valeur: "ete" })).toBe(0);
    expect(INTENSITES.map((n) => compteur(parfums, avecCoeur, { ligne: "intensites", valeur: n }))).toEqual([0, 0, 3, 2]);
    expect(SAISONS.map((s) => compteur(parfums, avecCoeur, { ligne: "saisons", valeur: s }))).toEqual([1, 0, 5, 5]);
  });
});

describe("filtres du vestiaire — ce que je saisis dans l'app passe devant la base", () => {
  const tresFortEnHiver: FiltresVestiaire = { ...SANS_FILTRE, saisons: ["hiver"], intensites: [4] };
  const reef = parfums.find((p) => p.id === "reef-33")!;

  it("quand je note un parfum sur ma peau, il change de case d'intensité sans autre action", () => {
    expect(intensiteDe(reef, vue())).toEqual({ puissance: 4, surMaPeau: false });
    expect(ids(filtrer(parfums, tresFortEnHiver, vue()))).toContain("reef-33");

    enregistrerImpression("reef-33", { tenue: null, sillage: 3, projection: 2, commentaire: "" }, { ville: "Rouen", temperature: 5 });
    expect(intensiteDe(reef, vue())).toEqual({ puissance: 1, surMaPeau: true });
    expect(ids(filtrer(parfums, tresFortEnHiver, vue()))).not.toContain("reef-33");
    expect(ids(filtrer(parfums, { ...tresFortEnHiver, intensites: [1] }, vue()))).toContain("reef-33");
    // Les compteurs suivent : une puce Très fort de moins, une Léger de plus.
    expect(compteur(parfums, SANS_FILTRE, { ligne: "intensites", valeur: 4 }, vue())).toBe(7);
    expect(compteur(parfums, SANS_FILTRE, { ligne: "intensites", valeur: 1 }, vue())).toBe(7);
    // La base, elle, n'a pas bougé.
    expect(reef.performance.puissance).toBe(4);
    expect(reef.perso.impression_peau).toBeNull();
  });

  it("une impression sans sillage ni projection ne déplace rien, et ne se dit pas « ma peau »", () => {
    enregistrerImpression("reef-33", { tenue: 4, sillage: null, projection: null, commentaire: "Tient peu." }, { ville: null, temperature: null });
    expect(intensiteDe(reef, vue())).toEqual({ puissance: 4, surMaPeau: false });
  });

  it("l'intensité est la puissance utilisée par le moteur, parfum par parfum", () => {
    enregistrerImpression("reef-33", { tenue: null, sillage: 3, projection: 2, commentaire: "" }, { ville: null, temperature: null });
    enregistrerImpression("hm-silk-stone", { tenue: null, sillage: 8.5, projection: null, commentaire: "" }, { ville: null, temperature: null });
    const perso = donneesPourMoteur(vue(), [], "2026-12-18");
    const contexte = { temperature: 18, humidite: 60, vent: "calme" as const, moment: "jour" as const, occasion: null, dedans: false };
    for (const p of parfums) {
      expect({ id: p.id, ...intensiteDe(p, vue()) }).toEqual({ id: p.id, ...evaluer(db, p, contexte, perso).projection });
    }
    expect(intensiteDe(parfums.find((p) => p.id === "hm-silk-stone")!, vue())).toEqual({ puissance: 4, surMaPeau: true });
  });

  it("le coup de cœur suit mon appréciation dans l'app", () => {
    const coeurs = { ...SANS_FILTRE, coupDeCoeur: true };
    expect(filtrer(parfums, coeurs, vue())).toHaveLength(5);
    noterAppreciation("lv-afternoon-swim", 5);
    noterAppreciation("ysl-babycat", 3);
    expect(filtrer(parfums, coeurs, vue()).map((p) => p.nom)).toEqual(["Afternoon Swim", "Musc Nurāsana", "Safari Extreme", "Grand Soir", "Ambre Supermassive"]);
    // Coup de cœur + Été n'est plus vide.
    expect(filtrer(parfums, { ...coeurs, saisons: ["ete"] }, vue()).map((p) => p.nom)).toEqual(["Afternoon Swim"]);
    // Sans saisie, la référence : les cinq coups de cœur de la base.
    expect(filtrer(parfums, coeurs, AUCUNE_SAISIE)).toHaveLength(5);
  });
});

describe("filtres du vestiaire — retrouvés à la prochaine ouverture", () => {
  const telephone = new Map<string, string>();
  const CLE = "olfacto.vestiaire.filtres";
  /** Rouvre l'app : le module relit ce que le téléphone a gardé. */
  const ouvrir = async () => {
    vi.resetModules();
    return import("../src/etat/vestiaire");
  };

  beforeEach(() => {
    telephone.clear();
    vi.stubGlobal("localStorage", {
      getItem: (cle: string) => telephone.get(cle) ?? null,
      setItem: (cle: string, valeur: string) => void telephone.set(cle, valeur),
      removeItem: (cle: string) => void telephone.delete(cle),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("au premier lancement, aucun filtre, et rien n'est écrit", async () => {
    const etat = await ouvrir();
    expect(etat.filtresVestiaire()).toEqual(SANS_FILTRE);
    expect(telephone.size).toBe(0);
  });

  it("mes filtres sont toujours là quand je rouvre le vestiaire", async () => {
    const avant = await ouvrir();
    avant.changerFiltres((f) => avecPuce(avecPuce(avecPuce(f, { ligne: "coupDeCoeur" }), { ligne: "saisons", valeur: "hiver" }), { ligne: "intensites", valeur: 4 }));
    avant.changerFiltres((f) => avecPuce(f, { ligne: "styles", valeur: "ambre" }));
    const attendu: FiltresVestiaire = { coupDeCoeur: true, styles: ["ambre"], saisons: ["hiver"], intensites: [4] };
    expect(avant.filtresVestiaire()).toEqual(attendu);

    const apres = await ouvrir();
    expect(apres.filtresVestiaire()).toEqual(attendu);
    expect(filtrer(parfums, apres.filtresVestiaire()).map((p) => p.nom)).toEqual(["Grand Soir"]);
    // Dans le stockage local du téléphone, sous sa propre clé : ni dans la base, ni dans mes fiches.
    expect([...telephone.keys()]).toEqual([CLE]);
  });

  it("« Effacer les filtres » se retient aussi", async () => {
    const avant = await ouvrir();
    avant.changerFiltres((f) => avecPuce(f, { ligne: "saisons", valeur: "ete" }));
    avant.effacerFiltres();
    expect((await ouvrir()).filtresVestiaire()).toEqual(SANS_FILTRE);
  });

  it("ignore une valeur qui n'existe plus, et garde les autres", async () => {
    telephone.set(CLE, JSON.stringify({ coupDeCoeur: true, styles: ["cuir", "oud"], saisons: ["mousson", "hiver", "hiver"], intensites: [0, 4, 7, "3"], humeur: "bonne" }));
    expect((await ouvrir()).filtresVestiaire()).toEqual({ coupDeCoeur: true, styles: ["oud"], saisons: ["hiver"], intensites: [4] });
  });

  it("un contenu illisible redonne « aucun filtre » sans rien casser", async () => {
    for (const brut of ["pas du JSON", "null", "[1,2]", '"hiver"', '{"saisons":"hiver","coupDeCoeur":"oui"}']) {
      telephone.set(CLE, brut);
      expect((await ouvrir()).filtresVestiaire()).toEqual(SANS_FILTRE);
    }
    expect(lireFiltres(undefined)).toEqual(SANS_FILTRE);
  });
});

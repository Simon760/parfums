/**
 * « Mes flacons ici » (mise à jour 1.4, §4) : où est chaque flacon, où je suis, et ce que le moteur propose.
 * L'exemple des dix flacons vient de `tests_moteur.flacons_disponibles` : ce n'est qu'un test, la vraie liste
 * est celle que Simon coche dans l'app.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { validerCatalogue } from "../src/domaine/controles";
import { changementsDeLaListe, endroitDeLaVille, estDisponible, flaconsDisponibles, lieuSiCoche, lieuSiDecoche, type LieuFlacon } from "../src/domaine/flacons";
import { niveauDeVent, recommander, type Contexte } from "../src/domaine/reco";
import type { Moment, Occasion } from "../src/domaine/schema";
import { journal, journalRetires } from "../src/etat/journal";
import { direOuJeSuis, disponiblesPour, donneesPourMoteur, endroitDe, fichesPerso, noterAppreciation, situerFlacon, situerFlacons, vueDe } from "../src/etat/perso";
import { villes, VILLES_PREREGLEES } from "../src/etat/reglages";
import { exporter, importer } from "../src/etat/sauvegarde";
import { lireFichePerso } from "../src/nuage/fusion";

const db = validerCatalogue(JSON.parse(readFileSync("data/olfactotheque_db.json", "utf8"))).catalogue!;
const ids = db.parfums.map((p) => p.id);
const vue = () => vueDe(fichesPerso.lire());

interface Cas {
  scenario: string;
  entree: { temperature_c: number; humidite_pct: number; vent_moyen_kmh: number; rafales_kmh: number; moment: Moment; occasion: Occasion | null; lieu: "dehors" | "dedans" };
  disponibles: string[];
  top3: { id: string; score: number }[];
  a_afficher: string[];
  aucun_parfum_prevu: boolean;
  classement_complet: { id: string; score: number }[];
}
const reference: Cas[] = JSON.parse(readFileSync("data/maj/olfactotheque_maj_v1.4.json", "utf8")).tests_moteur.flacons_disponibles;
/** Les dix flacons de l'exemple : ceux que Simon aurait avec lui en France. */
const DIX = reference[0]!.disponibles;
const contexteDe = (e: Cas["entree"]): Contexte => ({
  temperature: e.temperature_c,
  humidite: e.humidite_pct,
  vent: niveauDeVent(db, e.vent_moyen_kmh, e.rafales_kmh)!,
  moment: e.moment,
  occasion: e.occasion,
  dedans: e.lieu === "dedans",
});

const [dubai, rouen] = VILLES_PREREGLEES as [(typeof VILLES_PREREGLEES)[number], (typeof VILLES_PREREGLEES)[number]];

beforeEach(() => {
  fichesPerso.ecrire([]);
  journal.ecrire([]);
  journalRetires.ecrire({});
  villes.ecrire(VILLES_PREREGLEES);
});

describe("où je suis, d'après la ville", () => {
  it("Rouen → France, Dubaï → Dubaï", () => {
    expect(endroitDeLaVille(rouen)).toBe("france");
    expect(endroitDeLaVille(dubai)).toBe("dubai");
  });

  it("une autre ville de France ou des Émirats suit son pays ; un autre pays, c'est « ailleurs »", () => {
    expect(endroitDeLaVille({ id: "om-1", pays: "France" })).toBe("france");
    expect(endroitDeLaVille({ id: "om-2", pays: "Émirats arabes unis" })).toBe("dubai");
    expect(endroitDeLaVille({ id: "om-3", pays: "Royaume-Uni" })).toBe("ailleurs");
    expect(endroitDeLaVille({ id: "om-4", pays: "" })).toBe("ailleurs");
  });

  it("je peux le changer, ville par ville ; revenir à la ville efface ma correction", () => {
    expect(endroitDe(vue(), rouen)).toBe("france");
    direOuJeSuis("rouen", "dubai");
    expect(endroitDe(vue(), rouen)).toBe("dubai");
    expect(endroitDe(vue(), dubai)).toBe("dubai");
    direOuJeSuis("rouen", null);
    expect(endroitDe(vue(), rouen)).toBe("france");
    expect(vue().endroits).toEqual({});
  });
});

describe("où est chaque flacon", () => {
  it("un flacon est là s'il est resté ici, s'il est « avec moi », ou si je n'ai rien dit", () => {
    const attendu: [LieuFlacon | undefined, boolean, boolean, boolean][] = [
      // lieu, à Dubaï, en France, ailleurs
      [undefined, true, true, true],
      ["avec_moi", true, true, true],
      ["dubai", true, false, false],
      ["france", false, true, false],
    ];
    for (const [lieu, aDubai, enFrance, ailleurs] of attendu) {
      expect(estDisponible(lieu, "dubai")).toBe(aDubai);
      expect(estDisponible(lieu, "france")).toBe(enFrance);
      expect(estDisponible(lieu, "ailleurs")).toBe(ailleurs);
    }
  });

  it("tant que je n'ai rien dit, tous les flacons restent proposables", () => {
    expect(flaconsDisponibles(ids, {}, "france")).toBeNull();
    expect(disponiblesPour(vue(), "france")).toBeNull();
    expect(disponiblesPour(vue(), "ailleurs")).toBeNull();
  });

  it("le réglage de la fiche : Dubaï, France ou « avec moi » ; l'effacer rend le flacon proposable partout", () => {
    situerFlacon("mfk-grand-soir", "dubai");
    expect(vue().flacons).toEqual({ "mfk-grand-soir": "dubai" });
    expect(disponiblesPour(vue(), "france")!.has("mfk-grand-soir")).toBe(false);
    expect(disponiblesPour(vue(), "dubai")!.has("mfk-grand-soir")).toBe(true);
    // Un flacon dont je n'ai rien dit reste là, où que je sois.
    expect(disponiblesPour(vue(), "france")!.has("ysl-babycat")).toBe(true);

    // Le bouton rapide « Je l'ai avec moi ».
    situerFlacon("mfk-grand-soir", "avec_moi");
    expect(disponiblesPour(vue(), "france")!.has("mfk-grand-soir")).toBe(true);
    expect(disponiblesPour(vue(), "ailleurs")!.has("mfk-grand-soir")).toBe(true);

    situerFlacon("mfk-grand-soir", null);
    expect(vue().flacons).toEqual({});
    expect(disponiblesPour(vue(), "france")).toBeNull();
  });
});

describe("la liste à cocher « Quels flacons as-tu avec toi en France ? »", () => {
  it("rien de coché : rien n'est enregistré, tout reste proposable", () => {
    expect(changementsDeLaListe(ids, new Set(), {}, "france")).toEqual({});
  });

  it("en France : les flacons cochés sont « avec moi », les autres sont restés à Dubaï", () => {
    expect(lieuSiCoche("france")).toBe("avec_moi");
    expect(lieuSiDecoche("france")).toBe("dubai");
    const changements = changementsDeLaListe(ids, new Set(DIX), {}, "france");
    expect(Object.keys(changements)).toHaveLength(ids.length);
    for (const id of ids) expect(changements[id]).toBe(DIX.includes(id) ? "avec_moi" : "dubai");

    situerFlacons(changements);
    expect([...disponiblesPour(vue(), "france")!].sort()).toEqual([...DIX].sort());
    // De retour à Dubaï avec eux : toute la collection est là.
    expect(disponiblesPour(vue(), "dubai")!.size).toBe(ids.length);
    // Dans un autre pays : seulement ceux qui voyagent avec moi.
    expect([...disponiblesPour(vue(), "ailleurs")!].sort()).toEqual([...DIX].sort());
  });

  it("revalider sans rien changer n'écrit rien ; seuls les flacons dont l'état change sont réécrits", () => {
    situerFlacons(changementsDeLaListe(ids, new Set(DIX), {}, "france"));
    // Un flacon noté « en France » est coché en France : il garde son lieu si je ne le décoche pas.
    situerFlacon("lv-imagination", "france");
    const lieux = vue().flacons;
    const coches = new Set([...DIX, "lv-imagination"]);
    expect(changementsDeLaListe(ids, coches, lieux, "france")).toEqual({});

    // J'en décoche un, j'en coche un autre.
    coches.delete(DIX[0]!);
    coches.add("lv-afternoon-swim");
    expect(changementsDeLaListe(ids, coches, lieux, "france")).toEqual({ [DIX[0]!]: "dubai", "lv-afternoon-swim": "avec_moi" });
  });

  it("à Dubaï : cochés « à Dubaï », les autres « en France »", () => {
    expect(lieuSiCoche("dubai")).toBe("dubai");
    expect(lieuSiDecoche("dubai")).toBe("france");
    const changements = changementsDeLaListe(ids, new Set(["mfk-grand-soir"]), {}, "dubai");
    expect(changements["mfk-grand-soir"]).toBe("dubai");
    expect(changements["ysl-babycat"]).toBe("france");
  });

  it("une écriture groupée remplace les fiches existantes sans en doubler aucune", () => {
    situerFlacon("mfk-grand-soir", "dubai");
    situerFlacons({ "mfk-grand-soir": "avec_moi", "ysl-babycat": "dubai" });
    expect(fichesPerso.lire().filter((f) => f.genre === "flacon")).toHaveLength(2);
    expect(vue().flacons).toEqual({ "mfk-grand-soir": "avec_moi", "ysl-babycat": "dubai" });
    const avant = fichesPerso.lire();
    situerFlacons({});
    expect(fichesPerso.lire()).toBe(avant);
  });
});

describe("le moteur ne propose que les flacons que j'ai là où je suis", () => {
  it.each(reference)("$scenario : avec les dix flacons cochés en France, le classement est celui de la référence", (cas) => {
    situerFlacons(changementsDeLaListe(ids, new Set(DIX), {}, "france"));
    const ici = endroitDe(vue(), rouen);
    const r = recommander(db, contexteDe(cas.entree), donneesPourMoteur(vue(), []), disponiblesPour(vue(), ici));
    expect(r.classement.map((p) => ({ id: p.parfum.id, score: p.score }))).toEqual(cas.classement_complet);
    expect(r.troisPremiers.map((p) => ({ id: p.parfum.id, score: p.score }))).toEqual(cas.top3);
    expect(r.propositions.map((p) => p.parfum.id)).toEqual(cas.a_afficher);
    expect(r.aucunPrevu).toBe(cas.aucun_parfum_prevu);
    // Aucun flacon resté à Dubaï n'apparaît nulle part : ni proposé, ni « à éviter ».
    const montres = [...r.classement.map((p) => p.parfum.id), ...r.ecartes.map((x) => x.parfum.id)];
    for (const id of montres) expect(DIX).toContain(id);
  });

  it("à Rouen pour le sport, sans aucun parfum prévu avec moi : le meilleur seul, et le message « aucun parfum prévu »", () => {
    situerFlacons(changementsDeLaListe(ids, new Set(DIX), {}, "france"));
    const sport: Contexte = { temperature: 5, humidite: 85, vent: "calme", moment: "jour", occasion: "sport-plage", dedans: true };
    const r = recommander(db, sport, donneesPourMoteur(vue(), []), disponiblesPour(vue(), "france"));
    expect(r.aucunPrevu).toBe(true);
    expect(r.propositions).toHaveLength(1);
    // Musc Nurāsana et Liquid Brun sont avec moi, mais jamais proposés pour le sport : ils sont « à éviter ».
    const ecartes = r.ecartes.map((x) => x.parfum.id);
    expect(ecartes).toContain("crivelli-musc-nurasana");
    expect(ecartes).toContain("french-avenue-liquid-brun");
    // Dès que j'ai Afternoon Swim avec moi, c'est lui qui est proposé, sans message.
    situerFlacon("lv-afternoon-swim", "avec_moi");
    const avec = recommander(db, sport, donneesPourMoteur(vue(), []), disponiblesPour(vue(), "france"));
    expect(avec.aucunPrevu).toBe(false);
    expect(avec.propositions.map((p) => p.parfum.id)).toEqual(["lv-afternoon-swim"]);
  });

  it("de retour à Dubaï, les flacons restés en France ne sont plus proposés", () => {
    situerFlacon("mfk-grand-soir", "france");
    const ctx: Contexte = { temperature: 22, humidite: 50, vent: "calme", moment: "soir", occasion: null, dedans: false, decalage: 8 };
    const ici = recommander(db, ctx, donneesPourMoteur(vue(), []), disponiblesPour(vue(), endroitDe(vue(), dubai)));
    expect(ici.classement.some((p) => p.parfum.id === "mfk-grand-soir")).toBe(false);
    const laBas = recommander(db, ctx, donneesPourMoteur(vue(), []), disponiblesPour(vue(), endroitDe(vue(), rouen)));
    expect(laBas.classement.some((p) => p.parfum.id === "mfk-grand-soir")).toBe(true);
  });
});

describe("ce sont des données personnelles : synchronisées, exportées, jamais dans la base", () => {
  const le = "2026-12-16T09:00:00.000Z";

  it("les fiches « flacon » et « endroit » se lisent ; une valeur inconnue est ignorée", () => {
    expect(lireFichePerso("flacon-x", { id: "flacon-x", genre: "flacon", parfumId: "x", lieu: "avec_moi", modifieLe: le })).not.toBeNull();
    expect(lireFichePerso("flacon-x", { id: "flacon-x", genre: "flacon", parfumId: "x", lieu: "dubai", modifieLe: le, supprime: true })).not.toBeNull();
    expect(lireFichePerso("endroit-rouen", { id: "endroit-rouen", genre: "endroit", villeId: "rouen", endroit: "ailleurs", modifieLe: le })).not.toBeNull();
    expect(lireFichePerso("flacon-x", { id: "flacon-x", genre: "flacon", parfumId: "x", lieu: "paris", modifieLe: le })).toBeNull();
    expect(lireFichePerso("flacon-x", { id: "flacon-x", genre: "flacon", lieu: "dubai", modifieLe: le })).toBeNull();
    expect(lireFichePerso("endroit-rouen", { id: "endroit-rouen", genre: "endroit", villeId: "rouen", endroit: "avec_moi", modifieLe: le })).toBeNull();
  });

  it("export puis import sur un appareil vide : mes flacons et l'endroit où je suis reviennent", () => {
    situerFlacons({ "mfk-grand-soir": "avec_moi", "ysl-babycat": "dubai" });
    direOuJeSuis("rouen", "ailleurs");
    const fichier = JSON.parse(JSON.stringify(exporter()));
    // Rien de tout cela ne va dans la base : le bloc « pour la base » n'en dit rien.
    expect(JSON.stringify(fichier.pour_la_base)).not.toMatch(/flacon|avec_moi|endroit/);
    fichesPerso.ecrire([]);
    expect(importer(fichier)).toEqual({ ports: 0, fiches: 3, villes: 0 });
    expect(vue().flacons).toEqual({ "mfk-grand-soir": "avec_moi", "ysl-babycat": "dubai" });
    expect(vue().endroits).toEqual({ rouen: "ailleurs" });
  });

  it("mes données d'avant la mise à jour sont intactes : situer un flacon ne touche à aucune autre fiche", () => {
    noterAppreciation("mfk-grand-soir", 5);
    const avant = fichesPerso.lire();
    expect(vue().flacons).toEqual({});
    situerFlacons(changementsDeLaListe(ids, new Set(DIX), {}, "france"));
    direOuJeSuis("rouen", "dubai");
    for (const fiche of avant) expect(fichesPerso.lire()).toContain(fiche);
    expect(vue().appreciation).toEqual({ "mfk-grand-soir": 5 });
  });
});

/**
 * Moteur « Que porter ? » : déterministe, explicable, sans réseau ni stockage.
 * Il applique le barème de `regles_reco.score` tel quel ; chaque point ajouté ou retiré
 * laisse une trace (`Facteur`) qui sert à rédiger les raisons affichées.
 */
import { groupeDe } from "./familles";
import { MOMENTS } from "./listes";
import type {
  Ajustement,
  Catalogue,
  Combo,
  ContexteDosage,
  FacteurClimat,
  Moment,
  Occasion,
  Parfum,
} from "./schema";
import { LIBELLE_OCCASION, nombre, normaliser, plage } from "./texte";

const DE_MOMENT: Record<Moment, string> = { jour: "de jour", soir: "du soir", nuit: "de nuit" };
const LE_MOMENT: Record<Moment, string> = { jour: "le jour", soir: "le soir", nuit: "la nuit" };

export interface Contexte {
  /** Température extérieure, en °C. */
  temperature: number;
  /** Humidité relative en %, ou null si inconnue. */
  humidite: number | null;
  /** Vent en km/h, ou null si inconnu. */
  vent: number | null;
  moment: Moment;
  occasion: Occasion | null;
  /** true = « surtout dedans » (intérieur climatisé ou chauffé). */
  dedans: boolean;
  /** Ville, pour retrouver les retours peau qui la citent. */
  ville?: string | null;
}

/** Ce que le journal et les données personnelles apportent au moteur. */
export interface Historique {
  /** Date du jour (AAAA-MM-JJ), injectée pour que le moteur reste testable. */
  aujourdHui: string;
  /** id du parfum → date (AAAA-MM-JJ) de son dernier port. */
  dernierPort: Record<string, string>;
  /** id du parfum → note personnelle sur 5. */
  notePerso: Record<string, number>;
  /** id du parfum → ajustements créés dans l'app (même format que la base). */
  ajustements: Record<string, Ajustement[]>;
  /** Paires validées dans l'app, sous la forme « idA + idB » triée. */
  combosValides: string[];
}

export function historiqueVide(aujourdHui = "1970-01-01"): Historique {
  return { aujourdHui, dernierPort: {}, notePerso: {}, ajustements: {}, combosValides: [] };
}

export type CleFacteur =
  | "temperature"
  | FacteurClimat
  | "occasion"
  | "moment"
  | "puissance"
  | "rare"
  | "favori"
  | "ajustement"
  | "layering"
  | "porte_recemment";

export interface Facteur {
  cle: CleFacteur;
  points: number;
  texte: string;
  /** true quand le facteur vient d'un retour peau : il s'affiche toujours. */
  perso?: boolean;
}

export interface OptionLayering {
  combo: Combo;
  partenaire: Parfum;
}

export interface Proposition {
  parfum: Parfum;
  score: number;
  /** Score ramené à un pourcentage du maximum atteignable dans ce contexte. */
  adequation: number;
  facteurs: Facteur[];
  /** Deux ou trois raisons en clair, les plus importantes d'abord. */
  raisons: Facteur[];
  dosage: { contexte: ContexteDosage; sprays: string };
  retourPeau: string | null;
  layering: OptionLayering | null;
}

export interface Resultat {
  temperatureRessentie: number;
  /** Tous les parfums proposables, du meilleur au moins bon. */
  classement: Proposition[];
  /** Les trois propositions, couvrant au moins deux grandes familles. */
  propositions: Proposition[];
  autres: Proposition[];
  aEviter: Proposition[];
}

/** Part de la température intérieure dans le ressenti « surtout dedans » (texte du barème). */
const POIDS_INTERIEUR = 0.85;
const NOTE_PERSO_NEUTRE = 2.5;

export function cleDePaire(a: string, b: string): string {
  return [a, b].sort().join(" + ");
}

export function temperatureRessentie(db: Catalogue, ctx: Contexte): number {
  if (!ctx.dedans) return ctx.temperature;
  const interieur = db.regles_reco.seuils.temperature_interieur_c;
  return POIDS_INTERIEUR * interieur + (1 - POIDS_INTERIEUR) * ctx.temperature;
}

export function contexteDosage(db: Catalogue, ctx: Contexte): ContexteDosage {
  const s = db.regles_reco.seuils;
  if (ctx.dedans) return "doux_ou_climatise";
  if (ctx.temperature >= s.chaleur_c) return "exterieur_chaud";
  if (ctx.temperature < s.froid_c) return "froid";
  return "doux_ou_climatise";
}

/** Facteurs climatiques qui jouent dans ce contexte (seulement dehors). */
export function facteursClimatActifs(db: Catalogue, ctx: Contexte): FacteurClimat[] {
  if (ctx.dedans) return [];
  const s = db.regles_reco.seuils;
  const actifs: FacteurClimat[] = [];
  if (ctx.temperature >= s.chaleur_c) actifs.push("chaleur");
  if (ctx.humidite !== null && ctx.humidite >= s.humidite_elevee_pct) actifs.push("humidite");
  if (ctx.vent !== null && ctx.vent >= s.vent_fort_kmh) actifs.push("vent");
  if (ctx.temperature < s.froid_c) actifs.push("froid");
  return actifs;
}

export function ajustementApplicable(a: Ajustement, ctx: Contexte): boolean {
  const si = a.si;
  if (si.dehors !== undefined && si.dehors !== !ctx.dedans) return false;
  if (si.vent_min_kmh !== undefined && !(ctx.vent !== null && ctx.vent >= si.vent_min_kmh)) return false;
  if (si.vent_max_kmh !== undefined && !(ctx.vent !== null && ctx.vent <= si.vent_max_kmh)) return false;
  if (si.temperature_min_c !== undefined && !(ctx.temperature >= si.temperature_min_c)) return false;
  if (si.temperature_max_c !== undefined && !(ctx.temperature <= si.temperature_max_c)) return false;
  if (si.humidite_min_pct !== undefined && !(ctx.humidite !== null && ctx.humidite >= si.humidite_min_pct)) return false;
  return true;
}

function joursEntre(avant: string, apres: string): number {
  return Math.round((Date.parse(apres) - Date.parse(avant)) / 86_400_000);
}

const TEXTE_CLIMAT: Record<FacteurClimat, { favorable: string; defavorable: string }> = {
  chaleur: { favorable: "Forte chaleur : il y rayonne", defavorable: "Forte chaleur : elle l'alourdit" },
  humidite: { favorable: "Humidité élevée : il reste net", defavorable: "Humidité élevée : son sucre risque de monter" },
  vent: { favorable: "Vent fort : il y résiste", defavorable: "Vent fort : il s'y disperse" },
  froid: { favorable: "Froid : il s'y déploie", defavorable: "Froid : il s'y éteint" },
};

function estSpecialiste(p: Parfum, moment: Moment): boolean {
  const m = p.usage.moments;
  if (moment === "jour") return !m.includes("soir") && !m.includes("nuit");
  return !m.includes("jour");
}

function idsAvecComboValide(db: Catalogue, hist: Historique): Set<string> {
  const ids = new Set<string>();
  const validesApp = new Set(hist.combosValides);
  for (const c of db.layerings.combos) {
    if (c.statut === "a_eviter") continue;
    if (c.statut === "valide" || validesApp.has(cleDePaire(c.base, c.dessus))) {
      ids.add(c.base);
      ids.add(c.dessus);
    }
  }
  return ids;
}

export function estProposable(p: Parfum): boolean {
  return p.format !== "huile" && p.perso.reco !== "en_pause" && p.perso.reco !== "base_layering";
}

interface Evaluation {
  score: number;
  facteurs: Facteur[];
}

/** Applique le barème à un parfum. Ne tient pas compte des exclusions (voir `estProposable`). */
export function evaluer(
  db: Catalogue,
  p: Parfum,
  ctx: Contexte,
  hist: Historique,
  avecCombo: Set<string> = idsAvecComboValide(db, hist),
): Evaluation {
  const b = db.regles_reco.score;
  const facteurs: Facteur[] = [];
  let score = b.base;
  const ajouter = (f: Facteur) => {
    score += f.points;
    facteurs.push(f);
  };

  // Température
  const te = temperatureRessentie(db, ctx);
  const { min, max } = p.usage.temperature_ideale_c;
  const ou = ctx.dedans ? `Intérieur (≈ ${nombre(Math.round(te))} °C)` : `${nombre(ctx.temperature)} °C`;
  if (te >= min && te <= max) {
    const centre = (min + max) / 2;
    const demiPlage = (max - min) / 2;
    const centrage = Math.round(10 * (1 - Math.abs(te - centre) / demiPlage));
    const position =
      centrage >= 7 ? "au cœur de sa plage idéale" : centrage >= 3 ? "dans sa plage idéale" : "en bord de sa plage idéale";
    ajouter({
      cle: "temperature",
      points: b.temperature.dans_plage + centrage,
      texte: `${ou} : ${position} (${plage(min, max)})`,
    });
  } else {
    const tropFroid = te < min;
    const ecart = tropFroid ? min - te : te - max;
    const malus = Math.min(b.temperature.malus_max, b.temperature.malus_par_degre_hors_plage * ecart);
    const degres = Math.max(1, Math.round(ecart));
    ajouter({
      cle: "temperature",
      points: -malus,
      texte: `${ou} : ${degres}° ${tropFroid ? "sous" : "au-dessus de"} sa plage (${plage(min, max)})`,
    });
  }

  // Climat (dehors uniquement)
  const actifs = facteursClimatActifs(db, ctx);
  for (const f of actifs) {
    const effet = p.usage.climat[f];
    if (effet === "neutre") continue;
    ajouter({ cle: f, points: b.climat[effet], texte: TEXTE_CLIMAT[f][effet] });
  }

  // Occasion
  if (ctx.occasion) {
    const libelle = LIBELLE_OCCASION[ctx.occasion].toLowerCase();
    if (p.usage.occasions.includes(ctx.occasion)) {
      ajouter({ cle: "occasion", points: b.occasion.correspond, texte: `Dans son registre : ${libelle}` });
    } else {
      ajouter({ cle: "occasion", points: b.occasion.ne_correspond_pas, texte: `Pas pensé pour : ${libelle}` });
    }
  }

  // Moment
  if (p.usage.moments.includes(ctx.moment)) {
    if (estSpecialiste(p, ctx.moment)) {
      ajouter({
        cle: "moment",
        points: b.moment.correspond + b.moment.specialiste,
        texte: `Parfum ${DE_MOMENT[ctx.moment]} : c'est son moment`,
      });
    } else {
      ajouter({ cle: "moment", points: b.moment.correspond, texte: `Se porte aussi bien ${LE_MOMENT[ctx.moment]}` });
    }
  } else {
    const siens = MOMENTS.filter((m) => p.usage.moments.includes(m)).map((m) => DE_MOMENT[m]);
    ajouter({ cle: "moment", points: b.moment.ne_correspond_pas, texte: `Plutôt un parfum ${siens.join(" et ")}` });
  }

  // Puissance
  const ventFort = actifs.includes("vent");
  if ((ctx.dedans || ctx.occasion === "bureau") && p.performance.puissance === 4) {
    ajouter({
      cle: "puissance",
      points: b.puissance.interieur_ou_bureau_avec_puissance_4,
      texte: ctx.dedans ? "Très puissant pour un espace fermé" : "Très puissant pour le bureau",
    });
  }
  if (!ctx.dedans && ventFort && p.performance.puissance === 1) {
    ajouter({ cle: "puissance", points: b.puissance.exterieur_vente_avec_puissance_1, texte: "Léger : le vent l'emporte" });
  }

  // Perso
  if (p.perso.reco === "rare") ajouter({ cle: "rare", points: b.perso.reco_rare, texte: "Je le porte peu" });
  if (p.perso.favori) ajouter({ cle: "favori", points: b.perso.favori, texte: "Un de mes favoris" });
  for (const a of [...p.perso.ajustements, ...(hist.ajustements[p.id] ?? [])]) {
    if (ajustementApplicable(a, ctx)) ajouter({ cle: "ajustement", points: a.points, texte: a.raison, perso: true });
  }
  if (avecCombo.has(p.id)) {
    ajouter({ cle: "layering", points: b.layering.combo_valide_disponible, texte: "Un layering validé existe" });
  }
  const dernier = hist.dernierPort[p.id];
  if (dernier) {
    const jours = joursEntre(dernier, hist.aujourdHui);
    // Hier ou avant-hier. Le port du jour ne compte pas : choisir un parfum le matin
    // ne doit pas le faire reculer dans le classement de la journée.
    if (jours === 1 || jours === 2) {
      ajouter({
        cle: "porte_recemment",
        points: b.perso.porte_dans_les_2_derniers_jours,
        texte: jours === 1 ? "Porté hier" : "Porté avant-hier",
      });
    }
  }

  return { score, facteurs };
}

/** Score maximal atteignable dans ce contexte, hors bonus personnels : sert au pourcentage. */
export function scoreMaximal(db: Catalogue, ctx: Contexte): number {
  const b = db.regles_reco.score;
  return (
    b.base +
    b.temperature.dans_plage +
    10 +
    b.moment.correspond +
    b.moment.specialiste +
    (ctx.occasion ? b.occasion.correspond : 0) +
    b.climat.favorable * facteursClimatActifs(db, ctx).length
  );
}

function raisons(facteurs: Facteur[], sens: "pour" | "contre"): Facteur[] {
  const temperature = facteurs.find((f) => f.cle === "temperature");
  const perso = facteurs.filter((f) => f.perso);
  const reste = facteurs
    .filter((f) => f !== temperature && !f.perso)
    .filter((f) => (sens === "pour" ? true : f.points < 0))
    .sort((a, b) => (sens === "pour" ? Math.abs(b.points) - Math.abs(a.points) : a.points - b.points));
  const choisis: Facteur[] = [];
  if (temperature && (sens === "pour" || temperature.points < 0)) choisis.push(temperature);
  choisis.push(...perso);
  for (const f of reste) {
    if (choisis.length >= 3) break;
    choisis.push(f);
  }
  return choisis;
}

/** Retour peau de la base qui concerne ce contexte (ville citée, vent, chaleur, froid). */
export function retourPeauPertinent(db: Catalogue, p: Parfum, ctx: Contexte): string | null {
  const s = db.regles_reco.seuils;
  const mots: string[] = [];
  if (ctx.ville) mots.push(normaliser(ctx.ville));
  if (!ctx.dedans && ctx.vent !== null && ctx.vent >= s.vent_fort_kmh) mots.push("vent");
  if (!ctx.dedans && ctx.temperature >= s.chaleur_c) mots.push("chaud", "chaleur");
  if (!ctx.dedans && ctx.temperature < s.froid_c) mots.push("froid");
  if (!mots.length) return null;
  for (const retour of p.perso.retour_peau) {
    const texte = ` ${normaliser(retour)} `;
    if (mots.some((m) => m && texte.includes(` ${m} `))) return retour;
  }
  return null;
}

function optionLayering(db: Catalogue, p: Parfum, ctx: Contexte, hist: Historique): OptionLayering | null {
  const parId = new Map(db.parfums.map((x) => [x.id, x]));
  const te = temperatureRessentie(db, ctx);
  const validesApp = new Set(hist.combosValides);
  let meilleur: { option: OptionLayering; rang: number } | null = null;
  for (const combo of db.layerings.combos) {
    if (combo.statut === "a_eviter") continue;
    if (combo.base !== p.id && combo.dessus !== p.id) continue;
    const partenaire = parId.get(combo.base === p.id ? combo.dessus : combo.base);
    if (!partenaire || partenaire.perso.reco === "en_pause") continue;
    const t = partenaire.usage.temperature_ideale_c;
    const adapte = te >= t.min && te <= t.max && (partenaire.format === "huile" || partenaire.usage.moments.includes(ctx.moment));
    if (!adapte) continue;
    const valide = combo.statut === "valide" || validesApp.has(cleDePaire(combo.base, combo.dessus));
    const centre = (t.min + t.max) / 2;
    const rang = (valide ? 1000 : 0) - Math.abs(te - centre);
    if (!meilleur || rang > meilleur.rang) meilleur = { option: { combo, partenaire }, rang };
  }
  return meilleur?.option ?? null;
}

export function recommander(db: Catalogue, ctx: Contexte, hist: Historique = historiqueVide()): Resultat {
  const avecCombo = idsAvecComboValide(db, hist);
  const maximum = scoreMaximal(db, ctx);
  const dosage = contexteDosage(db, ctx);

  const classement: Proposition[] = db.parfums.filter(estProposable).map((parfum) => {
    const { score, facteurs } = evaluer(db, parfum, ctx, hist, avecCombo);
    return {
      parfum,
      score,
      adequation: Math.max(0, Math.min(100, Math.round((score / maximum) * 100))),
      facteurs,
      raisons: raisons(facteurs, "pour"),
      dosage: { contexte: dosage, sprays: parfum.usage.dosage_sprays[dosage] },
      retourPeau: retourPeauPertinent(db, parfum, ctx),
      layering: null,
    };
  });

  // Départage : note perso, le moins récemment porté, note de tenue, ordre alphabétique.
  const tenue = (p: Parfum) => p.performance.tenue?.note_sur_10 ?? -1;
  classement.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const na = hist.notePerso[a.parfum.id] ?? NOTE_PERSO_NEUTRE;
    const nb = hist.notePerso[b.parfum.id] ?? NOTE_PERSO_NEUTRE;
    if (nb !== na) return nb - na;
    const da = hist.dernierPort[a.parfum.id] ?? "";
    const dbb = hist.dernierPort[b.parfum.id] ?? "";
    if (da !== dbb) return da < dbb ? -1 : 1;
    if (tenue(b.parfum) !== tenue(a.parfum)) return tenue(b.parfum) - tenue(a.parfum);
    return a.parfum.nom.localeCompare(b.parfum.nom, "fr");
  });

  // Diversité : les trois propositions couvrent au moins deux grandes familles.
  const propositions = classement.slice(0, 3);
  if (propositions.length === 3) {
    const groupes = new Set(propositions.map((x) => groupeDe(x.parfum.id).id));
    if (groupes.size === 1) {
      const autre = classement.slice(3).find((x) => !groupes.has(groupeDe(x.parfum.id).id));
      if (autre) propositions[2] = autre;
    }
  }
  for (const prop of propositions) prop.layering = optionLayering(db, prop.parfum, ctx, hist);

  const retenus = new Set(propositions);
  const suite = classement.filter((x) => !retenus.has(x));
  const autres = suite.slice(0, 4);
  const aEviter = suite
    .slice(4)
    .slice(-2)
    .reverse()
    .map((x) => ({ ...x, raisons: raisons(x.facteurs, "contre") }));

  return { temperatureRessentie: temperatureRessentie(db, ctx), classement, propositions, autres, aEviter };
}

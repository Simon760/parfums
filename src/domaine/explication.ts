/**
 * Le détail des points d'une proposition, en clair : ce qui s'affiche derrière « Pourquoi ? ».
 * Sept rubriques sont toujours présentes (température, vent, occasion, moment, être senti, mes goûts, mon appréciation),
 * même quand elles valent zéro ; les autres n'apparaissent que si elles comptent.
 * La somme des lignes, base comprise, donne exactement le score.
 */
import { LIBELLE_VENT } from "./regles";
import { pointsGouts, temperatureDeReference, type Contexte, type DonneesPerso, type Facteur, type Proposition } from "./reco";
import type { Catalogue } from "./schema";
import { LIBELLE_FACTEUR, nombre } from "./texte";

export interface LigneDePoints {
  rubrique: string;
  texte: string;
  points: number;
  /** Précision facultative, en plus petit (le détail des accords pour les goûts). */
  precision?: string;
  /** Vient d'un retour de Simon sur sa peau. */
  perso?: boolean;
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const signe = (n: number) => (n > 0 ? `+${nombre(n)}` : nombre(n));

export function detailEnClair(db: Catalogue, p: Proposition, ctx: Contexte, perso: DonneesPerso): LigneDePoints[] {
  const de = (cle: Facteur["cle"]) => p.facteurs.filter((f) => f.cle === cle);
  const lignes: LigneDePoints[] = [{ rubrique: "Départ", texte: "Le même pour tous les parfums", points: p.detail.base }];

  for (const f of de("regle_peau")) lignes.push({ rubrique: "Ma règle", texte: f.texte, points: f.points, perso: true });

  for (const f of de("temperature")) lignes.push({ rubrique: "Température", texte: f.texte, points: f.points });

  const vent = de("vent")[0];
  lignes.push({
    rubrique: "Vent",
    texte: vent
      ? vent.texte
      : ctx.dedans
        ? "Surtout dedans : le vent ne compte pas"
        : ctx.vent === "calme"
          ? "Pas de vent"
          : `${LIBELLE_VENT[ctx.vent]} : sans effet sur lui`,
    points: vent?.points ?? 0,
  });
  for (const cle of ["chaleur", "humidite", "froid"] as const) {
    for (const f of de(cle)) lignes.push({ rubrique: LIBELLE_FACTEUR[cle], texte: f.texte, points: f.points });
  }

  const occasion = de("occasion")[0];
  lignes.push({ rubrique: "Occasion", texte: occasion?.texte ?? "Aucune occasion choisie", points: occasion?.points ?? 0 });

  for (const f of de("moment")) lignes.push({ rubrique: "Moment", texte: f.texte, points: f.points });
  for (const f of de("etre_senti")) lignes.push({ rubrique: "Être senti", texte: f.texte, points: f.points });

  const g = pointsGouts(db, p.parfum, ctx, temperatureDeReference(db, ctx), perso);
  for (const f of de("gouts")) {
    lignes.push({
      rubrique: "Mes goûts",
      texte: majuscule(f.texte.replace(/^Mes goûts : /, "")),
      points: f.points,
      precision: g.parts.length ? g.parts.map((x) => `${x.accord} ${signe(x.valeur)}`).join(" · ") : undefined,
    });
  }
  for (const f of de("appreciation")) {
    lignes.push({ rubrique: "Mon appréciation", texte: majuscule(f.texte.replace(/^Mon appréciation : /, "")), points: f.points });
  }

  for (const f of de("layering")) lignes.push({ rubrique: "Layering", texte: f.texte, points: f.points });
  for (const f of de("journal")) lignes.push({ rubrique: "Journal", texte: f.texte, points: f.points });
  return lignes;
}

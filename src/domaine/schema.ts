/**
 * Schéma du catalogue (`data/olfactotheque_db.json`).
 * Les types TypeScript de toute l'app en sont déduits : on ne les écrit jamais à la main.
 * Les objets sont stricts : une clé inconnue fait échouer `npm run valider`.
 */
import { z } from "zod";

import {
  SAISONS,
  MOMENTS,
  OCCASIONS,
  EFFETS_CLIMAT,
  FACTEURS_CLIMAT,
  NIVEAUX_PREUVE,
  NIVEAUX_FIABILITE,
  RECOS,
  STATUTS_COMBO,
  CONTEXTES_DOSAGE,
  NIVEAUX_ETRE_SENTI,
  NIVEAUX_VENT,
  CONFIANCES,
  LIGNES_FILTRES,
} from "./listes";

export * from "./listes";

const texte = z.string().min(1);
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "identifiant en minuscules, chiffres et tirets");
const urlHttps = z.string().regex(/^https:\/\/[^\s]+$/, "l'URL doit commencer par https://");
const jour = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date attendue : AAAA-MM-JJ");
const moisOuJour = z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, "date attendue : AAAA-MM ou AAAA-MM-JJ");

const noteCommunautaire = z.strictObject({
  note_sur_10: z.number().min(0).max(10),
  votes: z.number().int().positive(),
  source: texte,
});

/** Note sur 10, par demi-point. */
const demiPoint = z
  .number()
  .min(0)
  .max(10)
  .refine((n) => Number.isInteger(n * 2), "note attendue par demi-point");

/** Note globale : tenue et sillage estimés à partir des avis de plusieurs plateformes. */
export const noteGlobaleSchema = z.strictObject({
  tenue_sur_10: demiPoint,
  sillage_sur_10: demiPoint,
  confiance: z.enum(CONFIANCES),
  avis_pris_en_compte: z.number().int().positive(),
  resume: texte,
  sources: z.array(urlHttps).min(1),
  calculee_le: jour,
});

/** Conditions d'une règle peau ou d'un modificateur de goûts : toutes facultatives, et cumulées. */
export const conditionsSchema = z.strictObject({
  dehors: z.boolean().optional(),
  vent_min: z.enum(["sensible", "fort"]).optional(),
  /** Température extérieure, pas la ressentie. */
  temperature_min_c: z.number().optional(),
  temperature_max_c: z.number().optional(),
  humidite_min_pct: z.number().optional(),
  moment: z.array(z.enum(MOMENTS)).min(1).optional(),
  occasion: z.array(z.enum(OCCASIONS)).min(1).optional(),
});

/** Règle tirée d'un retour peau. Selon l'effet : rien de plus, des points (négatifs) ou un dosage. */
export const reglePeauSchema = z.discriminatedUnion("effet", [
  z.strictObject({ si: conditionsSchema, effet: z.literal("ecarter"), raison: texte }),
  z.strictObject({ si: conditionsSchema, effet: z.literal("malus"), points: z.number().int().negative(), raison: texte }),
  z.strictObject({ si: conditionsSchema, effet: z.literal("dosage"), dosage: texte, raison: texte }),
]);

/** Ce que le parfum donne sur la peau de Simon. Chaque note peut rester vide. */
export const impressionPeauSchema = z.strictObject({
  tenue_sur_10: demiPoint.nullable(),
  sillage_sur_10: demiPoint.nullable(),
  projection_sur_10: demiPoint.nullable(),
  commentaire: z.string().nullable(),
  notee_le: jour,
  ville: texte.nullable().optional(),
  temperature_c: z.number().nullable().optional(),
});

export const parfumSchema = z.strictObject({
  id,
  nom: texte,
  alias: z.array(texte),
  marque: texte,
  ligne: texte.nullable(),
  concentration: texte,
  format: z.enum(["spray", "huile"]),
  contenance: texte.nullable(),
  annee: z.number().int().min(1800).max(2100).nullable(),
  annee_note: z.string(),
  parfumeurs: z.array(texte),
  parfumeur_note: z.string(),
  genre: z.enum(["masculin", "feminin", "mixte"]),
  pays_marque: texte,
  famille: texte,
  accords: z.array(texte).min(1),
  accords_source: texte,
  pyramide: z.strictObject({
    structure: z.enum(["pyramide", "notes_cles"]),
    tete: z.array(texte),
    coeur: z.array(texte),
    fond: z.array(texte),
    notes_cles: z.array(texte),
    source: texte,
    variantes: z.string(),
  }),
  description: texte,
  proches: z.array(z.strictObject({ nom: texte, source: texte })),
  alerte_muscs: z.boolean(),
  performance: z.strictObject({
    tenue: noteCommunautaire.nullable(),
    sillage: noteCommunautaire.nullable(),
    tenue_heures: z.strictObject({ min: z.number(), max: z.number(), source: texte }).nullable(),
    projection: texte,
    puissance: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    niveau_preuve: z.enum(NIVEAUX_PREUVE),
    commentaire: z.string(),
    note_globale: noteGlobaleSchema.nullable(),
  }),
  usage: z.strictObject({
    saisons: z.array(z.enum(SAISONS)).min(1),
    moments: z.array(z.enum(MOMENTS)).min(1),
    occasions: z.array(z.enum(OCCASIONS)).min(1),
    temperature_ideale_c: z.strictObject({ min: z.number(), max: z.number() }),
    climat: z.strictObject({
      chaleur: z.enum(EFFETS_CLIMAT),
      humidite: z.enum(EFFETS_CLIMAT),
      vent: z.enum(EFFETS_CLIMAT),
      froid: z.enum(EFFETS_CLIMAT),
    }),
    conseil_climat: texte,
    dosage_sprays: z.strictObject({
      exterieur_chaud: texte,
      doux_ou_climatise: texte,
      froid: texte,
    }),
    zones: texte,
  }),
  perso: z.strictObject({
    statut: z.enum(["original", "dupe"]),
    dupe: z
      .strictObject({
        de: texte,
        fournisseur_ref: texte.nullable(),
        remplacement_par_original: texte,
        avertissement: texte,
      })
      .nullable(),
    ajoute: moisOuJour.nullable(),
    lieu_achat: texte.nullable(),
    retour_peau: z.array(texte),
    note: texte.nullable(),
    reco: z.enum(RECOS),
    /** Note de Simon, de 1 à 5 ; null tant qu'il ne l'a pas donnée. */
    appreciation: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
    appreciation_source: texte.nullable(),
    regles_peau: z.array(reglePeauSchema),
    impression_peau: impressionPeauSchema.nullable(),
  }),
  image: z.strictObject({
    fichier: z.string().regex(/^images\/[a-z0-9-]+\.webp$/, "chemin attendu : images/<id>.webp"),
    type: z.enum(["packshot", "photo_perso"]),
    page_reference: urlHttps.nullable(),
    requete: texte,
  }),
  fiabilite: z.strictObject({
    niveau: z.enum(NIVEAUX_FIABILITE),
    commentaire: texte,
    a_verifier: z.array(texte),
  }),
  sources: z.array(urlHttps),
  verifie_le: jour,
});

export const comboSchema = z.strictObject({
  id: texte,
  base: id,
  dessus: id,
  accord_resultant: texte.nullable(),
  pourquoi: texte,
  comment: texte.nullable(),
  quand: texte.nullable(),
  statut: z.enum(STATUTS_COMBO),
});

const parPuissance = z.strictObject({ "1": z.number().int(), "2": z.number().int(), "3": z.number().int(), "4": z.number().int() });
/** Le juste milieu d'une occasion : des points par puissance, ou `null` pour écarter le parfum. */
const pointsOuEcarte = z.number().int().nullable();
const parPuissanceOuEcarte = z.strictObject({ "1": pointsOuEcarte, "2": pointsOuEcarte, "3": pointsOuEcarte, "4": pointsOuEcarte });
const occasion = z.enum(OCCASIONS);

/**
 * Barème du moteur (`regles_reco.score`). Depuis la 1.3, « être senti » remplace l'ancien terme « puissance » ;
 * depuis la 1.4, il cherche le juste milieu selon l'occasion (`etre_senti.par_occasion`).
 */
const baremeSchema = z.strictObject({
  description: texte,
  arrondis: texte,
  puissance_utilisee: texte,
  exclusions: z.array(texte),
  base: z.number().int(),
  temperature_ressentie: texte,
  temperature: z.strictObject({
    dans_plage: z.number().int(),
    malus_par_degre_hors_plage: z.number(),
    malus_max: z.number(),
    centrage: texte,
    malus_hors_plage: texte,
  }),
  climat: z.strictObject({
    favorable: z.number().int(),
    neutre: z.number().int(),
    defavorable: z.number().int(),
    facteurs_actifs: texte,
    vent: texte,
  }),
  occasion: z.strictObject({
    correspond: z.number().int(),
    ne_correspond_pas: z.number().int(),
    non_renseignee: z.number().int(),
    /** Occasions pour lesquelles l'écran ne montre que les parfums prévus pour elles (le sport). */
    strictes: z.array(occasion),
    note_strictes: texte,
    /** Malus propre à une occasion quand le parfum n'est pas prévu pour elle ; sinon `ne_correspond_pas`. */
    ne_correspond_pas_par_occasion: z.partialRecord(occasion, z.number().int()),
    note_sport: texte,
  }),
  moment: z.strictObject({
    correspond: z.number().int(),
    ne_correspond_pas: z.number().int(),
    specialiste: z.number().int(),
    specialiste_regle: texte,
    /** Occasions pour lesquelles le moment de la journée ne compte pas (le sport). */
    ignore_pour_occasions: z.array(occasion),
    note: texte,
  }),
  preferences: texte,
  appreciation: z.strictObject({
    regle: texte,
    points: z.strictObject({
      "1": z.number().int(),
      "2": z.number().int(),
      "3": z.number().int(),
      "4": z.number().int(),
      "5": z.number().int(),
    }),
  }),
  regles_peau: z.strictObject({ ecarter: texte, malus: texte, dosage: texte, conditions: texte }),
  layering: z.strictObject({ combo_valide_disponible: z.number().int() }),
  journal: z.strictObject({ porte_dans_les_2_derniers_jours: z.number().int() }),
  departage: z.array(texte),
  diversite: texte,
  etre_senti: z.strictObject({
    description: texte,
    puissance_utilisee: texte,
    /** Points selon la puissance utilisée, dehors puis dedans. */
    dehors: parPuissance,
    dedans: parPuissance,
    facteurs_dehors: z.strictObject({ chaleur: z.number().nonnegative(), froid_ou_vent_fort: z.number().nonnegative() }),
    ordre_des_facteurs: texte,
    calcul: texte,
    pourquoi: texte,
    /** Sport, bureau, voyage : cette table remplace le calcul général (ni météo, ni priorité). */
    par_occasion: z.partialRecord(occasion, parPuissanceOuEcarte),
    juste_milieu: texte,
    /** La raison affichée quand une valeur `null` de `par_occasion` écarte le parfum. */
    exclusion_raison: z.partialRecord(occasion, texte),
    exclusion: texte,
    dosage_par_occasion: z.partialRecord(occasion, texte),
  }),
});

const seuilVent = z.strictObject({ vent_moyen_kmh: z.number(), rafales_kmh: z.number() });
const valeurGout = z.number().int().min(-2).max(2);

/** Bloc `preferences` : les goûts de Simon par famille d'accords et par bande de température. */
export const preferencesSchema = z.strictObject({
  principe: texte,
  statut: texte,
  echelle: z.strictObject({ "-2": texte, "-1": texte, "0": texte, "1": texte, "2": texte }),
  familles_de_gout: z.record(z.string().regex(/^[a-z_]+$/, "identifiant en minuscules et tirets bas"), z.strictObject({ libelle: texte, accords: z.array(texte).min(1) })),
  accords_ignores: z.array(texte),
  bandes: z.array(texte).min(1),
  grille: z.record(z.string(), z.record(z.string(), valeurGout)),
  modificateurs: z.array(
    z.strictObject({
      id: texte,
      libelle: texte,
      si: conditionsSchema,
      deltas: z.record(z.string(), z.number().int()),
      origine: texte,
      /** Absent = actif. Un modificateur coupé par Simon porte `false`. */
      actif: z.boolean().optional(),
    }),
  ),
  calcul: z.strictObject({ etapes: z.array(texte), points_max: z.number().int().positive() }),
  origine_des_valeurs: z.array(texte),
  /** Ma priorité à la projection : elle règle le poids du terme `regles_reco.score.etre_senti`. */
  etre_senti: z.strictObject({
    libelle: texte,
    niveau: z.enum(NIVEAUX_ETRE_SENTI),
    niveaux: z.strictObject({ peu_important: texte, important: texte, essentiel: texte }),
    coefficients: z.strictObject({ peu_important: z.number().min(0).max(1), important: z.number().min(0).max(1), essentiel: z.number().min(0).max(1) }),
    origine: texte,
    statut: texte,
  }),
});

export const catalogueSchema = z.strictObject({
  meta: z
    .looseObject({
      titre: texte,
      version: z.string().regex(/^\d+\.\d+\.\d+$/),
      date: jour,
      langue: z.literal("fr"),
      nombre_de_parfums: z.number().int().nonnegative(),
      methode: z.array(texte),
      hors_base: z.array(z.strictObject({ nom: texte, marque: texte, raison: texte })),
      historique_retires: z.array(texte),
    })
    // Seules clés libres admises : le journal des changements de chaque version (`changements_v1_2`…).
    .superRefine((meta, ctx) => {
      const connues = ["titre", "version", "date", "langue", "nombre_de_parfums", "methode", "hors_base", "historique_retires"];
      for (const [cle, valeur] of Object.entries(meta)) {
        if (connues.includes(cle)) continue;
        if (!/^changements_v\d+_\d+$/.test(cle)) {
          ctx.addIssue({ code: "custom", path: [cle], message: "clé inconnue" });
        } else if (!z.array(texte).safeParse(valeur).success) {
          ctx.addIssue({ code: "custom", path: [cle], message: "liste de phrases attendue" });
        }
      }
    }),
  echelles: z.strictObject({
    puissance: z.strictObject({ "1": texte, "2": texte, "3": texte, "4": texte, regle: texte }),
    niveau_preuve: z.strictObject({
      communaute: texte,
      communaute_faible: texte,
      avis_isoles: texte,
      marque: texte,
      retour_peau: texte,
      estimation: texte,
      synthese_avis: texte,
    }),
    fiabilite: z.strictObject({ haute: texte, moyenne: texte, faible: texte }),
    climat: z.strictObject({ favorable: texte, neutre: texte, defavorable: texte }),
    reco: z.strictObject({ normal: texte, en_pause: texte, base_layering: texte }),
    alias: texte,
    pyramide_structure: z.strictObject({ pyramide: texte, notes_cles: texte }),
    saisons: z.array(z.enum(SAISONS)),
    moments: z.array(z.enum(MOMENTS)),
    occasions: z.array(z.enum(OCCASIONS)),
    note_globale: z.strictObject({
      definition: texte,
      methode: z.array(texte),
      confiance: z.strictObject({ moyenne: texte, faible: texte }),
      affichage: texte,
    }),
    appreciation: z.strictObject({ "1": texte, "2": texte, "3": texte, "4": texte, "5": texte, regle: texte }),
    etre_senti: texte,
    regles_peau: texte,
    impression_peau: z.strictObject({
      definition: texte,
      champs: z.strictObject({
        tenue_sur_10: texte,
        sillage_sur_10: texte,
        projection_sur_10: texte,
        commentaire: texte,
        notee_le: texte,
        ville: texte,
        temperature_c: texte,
      }),
      regles: z.array(texte),
    }),
    /**
     * Depuis la 1.5 : les trois lignes de filtres du vestiaire. Les libellés des puces viennent d'ici ;
     * la règle est dans `src/domaine/filtres.ts`.
     */
    filtres_vestiaire: z.strictObject({
      principe: texte,
      ordre_des_lignes: z.array(z.enum(LIGNES_FILTRES)),
      lignes: z.strictObject({
        style: z.strictObject({ libelle: texte, regle: texte }),
        saison: z.strictObject({
          libelle: texte,
          champ: texte,
          tous: texte,
          choix: z.strictObject({ printemps: texte, ete: texte, automne: texte, hiver: texte }),
        }),
        intensite: z.strictObject({
          libelle: texte,
          champ: texte,
          tous: texte,
          choix: z.strictObject({ "1": texte, "2": texte, "3": texte, "4": texte }),
        }),
      }),
      compteurs: texte,
      memorisation: texte,
    }),
  }),
  preferences: preferencesSchema,
  parfums: z.array(parfumSchema),
  layerings: z.strictObject({
    regles: z.strictObject({
      ordre: texte,
      dosage: texte,
      zones: texte,
      une_huile_max: texte,
      saturation_ambroxan: z.strictObject({
        ids: z.array(id),
        max_ensemble: z.number().int().positive(),
        raison: texte,
      }),
      test: texte,
      statuts: z.strictObject({ valide: texte, a_tester: texte, a_eviter: texte }),
    }),
    combos: z.array(comboSchema),
  }),
  regles_reco: z.strictObject({
    version_moteur: z.literal(4),
    priorite: texte,
    bandes_temperature_c: z.array(
      z.strictObject({
        id: texte,
        min: z.number().optional(),
        max: z.number().optional(),
        libelle: texte,
      }),
    ),
    seuils: z.strictObject({
      humidite_elevee_pct: z.number(),
      chaleur_c: z.number(),
      froid_c: z.number(),
      temperature_interieur_c: z.number(),
      /** Au sport, le corps chauffe : la température ressentie retenue ne descend pas sous cette valeur. */
      temperature_ressentie_min_sport_c: z.number(),
      temperature_ressentie_min_sport_note: texte,
      vent: z.strictObject({
        niveaux: z.array(z.enum(NIVEAUX_VENT)),
        sensible: seuilVent,
        fort: seuilVent,
        regle: texte,
        saisie_manuelle: z.strictObject({ calme: z.number(), sensible: z.number(), fort: z.number() }),
        saisie_manuelle_note: texte,
      }),
    }),
    principes: z.array(z.strictObject({ id: texte, texte })),
    score: baremeSchema,
    garde_fous: z.array(texte),
    dosage: z.strictObject({ lecture: texte, regle: texte }),
    application: z.strictObject({ ete: texte, hiver: texte, huile: texte }),
  }),
  wishlist: z.strictObject({
    avertissement: texte,
    manque_principal: texte,
    priorites: z.array(
      z.strictObject({
        rang: z.number().int().positive(),
        nom: texte,
        marque: texte.nullable(),
        role: texte,
        regle: texte.optional(),
        alternatives: z.array(texte),
      }),
    ),
    envies: z.array(z.strictObject({ nom: texte, marque: texte.nullable(), note: texte.nullable() })),
    en_suspens: z.array(texte),
    ecartes: z.array(texte),
    plan_remplacement_dupes: texte,
  }),
});

export type Catalogue = z.infer<typeof catalogueSchema>;
export type Parfum = z.infer<typeof parfumSchema>;
export type Combo = z.infer<typeof comboSchema>;
export type Conditions = z.infer<typeof conditionsSchema>;
export type ReglePeau = z.infer<typeof reglePeauSchema>;
export type ImpressionPeau = z.infer<typeof impressionPeauSchema>;
export type NoteGlobale = z.infer<typeof noteGlobaleSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export type NiveauVent = (typeof NIVEAUX_VENT)[number];
export type NiveauEtreSenti = (typeof NIVEAUX_ETRE_SENTI)[number];
export type Appreciation = 1 | 2 | 3 | 4 | 5;
export type Bareme = z.infer<typeof baremeSchema>;
export type Saison = (typeof SAISONS)[number];
export type Moment = (typeof MOMENTS)[number];
export type Occasion = (typeof OCCASIONS)[number];
export type EffetClimat = (typeof EFFETS_CLIMAT)[number];
export type FacteurClimat = (typeof FACTEURS_CLIMAT)[number];
export type NiveauPreuve = (typeof NIVEAUX_PREUVE)[number];
export type StatutCombo = (typeof STATUTS_COMBO)[number];
export type ContexteDosage = (typeof CONTEXTES_DOSAGE)[number];
export type Puissance = 1 | 2 | 3 | 4;

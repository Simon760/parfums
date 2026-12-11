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

export const conditionsAjustement = z.strictObject({
  dehors: z.boolean().optional(),
  vent_min_kmh: z.number().optional(),
  vent_max_kmh: z.number().optional(),
  temperature_min_c: z.number().optional(),
  temperature_max_c: z.number().optional(),
  humidite_min_pct: z.number().optional(),
});

export const ajustementSchema = z.strictObject({
  si: conditionsAjustement,
  points: z.number().int(),
  raison: texte,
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
    favori: z.boolean(),
    ajustements: z.array(ajustementSchema),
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

const baremeSchema = z.strictObject({
  description: texte,
  base: z.number(),
  temperature_ressentie: texte,
  temperature: z.strictObject({
    dans_plage: z.number(),
    malus_par_degre_hors_plage: z.number(),
    malus_max: z.number(),
    centrage: texte,
  }),
  climat: z.strictObject({
    favorable: z.number(),
    neutre: z.number(),
    defavorable: z.number(),
    facteurs_actifs: texte,
  }),
  occasion: z.strictObject({
    correspond: z.number(),
    ne_correspond_pas: z.number(),
    non_renseignee: z.number(),
  }),
  moment: z.strictObject({
    correspond: z.number(),
    ne_correspond_pas: z.number(),
    specialiste: z.number(),
    specialiste_regle: texte,
  }),
  puissance: z.strictObject({
    interieur_ou_bureau_avec_puissance_4: z.number(),
    exterieur_vente_avec_puissance_1: z.number(),
  }),
  layering: z.strictObject({ combo_valide_disponible: z.number() }),
  perso: z.strictObject({
    favori: z.number(),
    ajustements: texte,
    reco_rare: z.number(),
    reco_en_pause: texte,
    reco_base_layering: texte,
    porte_dans_les_2_derniers_jours: z.number(),
  }),
  departage: z.array(texte),
  diversite: texte,
});

export const catalogueSchema = z.strictObject({
  meta: z.strictObject({
    titre: texte,
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    date: jour,
    langue: z.literal("fr"),
    nombre_de_parfums: z.number().int().nonnegative(),
    methode: z.array(texte),
    hors_base: z.array(z.strictObject({ nom: texte, marque: texte, raison: texte })),
    historique_retires: z.array(texte),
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
    }),
    fiabilite: z.strictObject({ haute: texte, moyenne: texte, faible: texte }),
    climat: z.strictObject({ favorable: texte, neutre: texte, defavorable: texte }),
    reco: z.strictObject({ normal: texte, rare: texte, en_pause: texte, base_layering: texte }),
    ajustements: texte,
    alias: texte,
    favori: texte,
    pyramide_structure: z.strictObject({ pyramide: texte, notes_cles: texte }),
    saisons: z.array(z.enum(SAISONS)),
    moments: z.array(z.enum(MOMENTS)),
    occasions: z.array(z.enum(OCCASIONS)),
  }),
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
      vent_fort_kmh: z.number(),
      chaleur_c: z.number(),
      froid_c: z.number(),
      temperature_interieur_c: z.number(),
    }),
    principes: z.array(z.strictObject({ id: texte, texte })),
    score: baremeSchema,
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
export type Ajustement = z.infer<typeof ajustementSchema>;
export type ConditionsAjustement = z.infer<typeof conditionsAjustement>;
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

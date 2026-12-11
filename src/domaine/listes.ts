/**
 * Les listes fermées du catalogue (saisons, moments, occasions…).
 * Dans un fichier à part, sans dépendance : l'app les utilise sans embarquer l'outil de validation.
 */
export const SAISONS = ["printemps", "ete", "automne", "hiver"] as const;
export const MOMENTS = ["jour", "soir", "nuit"] as const;
export const OCCASIONS = [
  "quotidien",
  "bureau",
  "rendez-vous",
  "soiree",
  "evenement",
  "detente",
  "sport-plage",
  "voyage",
] as const;
export const EFFETS_CLIMAT = ["favorable", "neutre", "defavorable"] as const;
export const FACTEURS_CLIMAT = ["chaleur", "humidite", "vent", "froid"] as const;
export const NIVEAUX_PREUVE = [
  "communaute",
  "communaute_faible",
  "avis_isoles",
  "marque",
  "retour_peau",
  "estimation",
] as const;
export const NIVEAUX_FIABILITE = ["haute", "moyenne", "faible"] as const;
export const RECOS = ["normal", "rare", "en_pause", "base_layering"] as const;
export const STATUTS_COMBO = ["valide", "a_tester", "a_eviter"] as const;
export const CONTEXTES_DOSAGE = ["exterieur_chaud", "doux_ou_climatise", "froid"] as const;

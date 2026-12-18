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
  "synthese_avis",
] as const;
export const NIVEAUX_FIABILITE = ["haute", "moyenne", "faible"] as const;
export const RECOS = ["normal", "en_pause", "base_layering"] as const;
export const STATUTS_COMBO = ["valide", "a_tester", "a_eviter"] as const;
export const CONTEXTES_DOSAGE = ["exterieur_chaud", "doux_ou_climatise", "froid"] as const;
/** Niveaux de vent du moteur, du plus faible au plus fort. */
export const NIVEAUX_VENT = ["calme", "sensible", "fort"] as const;
/** Ma priorité à la projection (« être senti »), de la moins forte à la plus forte. */
export const NIVEAUX_ETRE_SENTI = ["peu_important", "important", "essentiel"] as const;
export const EFFETS_REGLE = ["ecarter", "malus", "dosage"] as const;
export const CONFIANCES = ["moyenne", "faible"] as const;
export const APPRECIATIONS = [1, 2, 3, 4, 5] as const;
/** Les lignes de filtres du vestiaire, dans l'ordre où elles peuvent s'afficher (`echelles.filtres_vestiaire`). */
export const LIGNES_FILTRES = ["style", "saison", "intensite"] as const;

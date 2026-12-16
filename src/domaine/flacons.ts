/**
 * « Mes flacons ici » (mise à jour 1.4, §4) : où est chaque flacon, où je suis, et donc lesquels je peux porter.
 * Sans interface ni réseau. Rien de tout cela n'est dans la base : ce sont des données personnelles, saisies dans l'app.
 */

/** Où est un flacon : resté à Dubaï, resté en France, ou « avec moi » (il voyage avec moi : il est là où je suis). */
export const LIEUX_FLACON = ["dubai", "france", "avec_moi"] as const;
export type LieuFlacon = (typeof LIEUX_FLACON)[number];

/** Où je suis. « ailleurs » : ni à Dubaï ni en France, je n'ai que les flacons « avec moi ». */
export const ENDROITS = ["dubai", "france", "ailleurs"] as const;
export type Endroit = (typeof ENDROITS)[number];

export const LIBELLE_LIEU_FLACON: Record<LieuFlacon, string> = { dubai: "Dubaï", france: "France", avec_moi: "Avec moi" };
/** « Ce flacon est … » */
export const OU_EST_LE_FLACON: Record<LieuFlacon, string> = { dubai: "à Dubaï", france: "en France", avec_moi: "avec moi" };
/** « Je suis … » */
export const OU_JE_SUIS: Record<Endroit, string> = { dubai: "à Dubaï", france: "en France", ailleurs: "ailleurs" };

const sansAccent = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/**
 * Où je suis, d'après la ville choisie : Rouen → France, Dubaï → Dubaï. Une ville d'un autre pays : « ailleurs ».
 * Ce n'est qu'un point de départ : je peux le changer, ville par ville.
 */
export function endroitDeLaVille(ville: { id: string; pays: string }): Endroit {
  const pays = sansAccent(ville.pays);
  if (pays.includes("france")) return "france";
  if (ville.id === "dubai" || pays.includes("emirats") || pays.includes("emirates")) return "dubai";
  return "ailleurs";
}

/** Un flacon dont je n'ai pas dit où il est reste disponible partout. */
export function estDisponible(lieu: LieuFlacon | undefined, ici: Endroit): boolean {
  return lieu === undefined || lieu === "avec_moi" || lieu === ici;
}

/**
 * Les flacons que j'ai là où je suis : le paramètre `disponibles` de `recommander`.
 * `null` tant que je n'ai situé aucun flacon : toute la collection reste proposable.
 */
export function flaconsDisponibles(ids: readonly string[], lieux: Readonly<Record<string, LieuFlacon>>, ici: Endroit): ReadonlySet<string> | null {
  if (!ids.some((id) => lieux[id] !== undefined)) return null;
  return new Set(ids.filter((id) => estDisponible(lieux[id], ici)));
}

/** Ce que devient un flacon que je coche dans « Mes flacons ici » : là où je vis, il y reste ; en voyage, il est « avec moi ». */
export function lieuSiCoche(ici: Endroit): LieuFlacon {
  return ici === "dubai" ? "dubai" : "avec_moi";
}

/** Ce que devient un flacon que je ne coche pas : il est resté de l'autre côté. */
export function lieuSiDecoche(ici: Endroit): LieuFlacon {
  return ici === "dubai" ? "france" : "dubai";
}

/**
 * Ce qu'il faut enregistrer en validant la liste à cocher. Seuls les flacons dont l'état change sont réécrits :
 * un flacon « en France » qui reste coché en France garde son lieu.
 * Rien de coché et rien de situé jusque-là : rien n'est enregistré, tous les flacons restent proposables.
 */
export function changementsDeLaListe(
  ids: readonly string[],
  coches: ReadonlySet<string>,
  lieux: Readonly<Record<string, LieuFlacon>>,
  ici: Endroit,
): Record<string, LieuFlacon> {
  const changements: Record<string, LieuFlacon> = {};
  const dejaSitues = ids.some((id) => lieux[id] !== undefined);
  if (!dejaSitues && !ids.some((id) => coches.has(id))) return changements;
  for (const id of ids) {
    const lieu = lieux[id];
    const ici_ = lieu !== undefined && estDisponible(lieu, ici);
    if (coches.has(id)) {
      if (!ici_) changements[id] = lieuSiCoche(ici);
    } else if (lieu === undefined || ici_) {
      changements[id] = lieuSiDecoche(ici);
    }
  }
  return changements;
}

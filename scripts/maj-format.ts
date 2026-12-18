/**
 * Format des fichiers de mise à jour de la base (`data/maj/*.json`) et leur application.
 * Fonctions pures : ni disque ni réseau, pour pouvoir les tester. La commande est dans `maj.ts`.
 *
 * Un fichier de mise à jour ne remplace pas la base, il décrit des modifications :
 *  - `parfums`  : par identifiant, jusqu'à trois opérations (`definir`, `ajouter_a_la_liste`, `supprimer`) ;
 *  - `blocs`    : `preferences` et `regles_reco` remplacent le bloc entier ; les autres blocs
 *                 (`echelles`, `meta`…) portent les mêmes opérations qu'un parfum ;
 *  - `tests_moteur`, `tests_filtres` : résultats attendus (du moteur, des filtres du vestiaire), lus par
 *                 les tests, jamais écrits dans la base.
 *
 * Règle : on ne devine rien. Un identifiant inconnu ou un chemin introuvable arrête tout,
 * et la base n'est pas touchée.
 */

export interface Operations {
  /** Chemins séparés par des points → nouvelle valeur. Une liste donnée ici remplace la liste entière. */
  definir?: Record<string, unknown>;
  /** Chemin d'une liste → éléments à y ajouter s'ils n'y sont pas déjà. */
  ajouter_a_la_liste?: Record<string, unknown[]>;
  /** Chemins à retirer. */
  supprimer?: string[];
}

export interface FichierMaj {
  meta: { de_version: string; vers_version: string; [cle: string]: unknown };
  parfums?: Record<string, Operations>;
  blocs?: Record<string, unknown>;
  tests_moteur?: unknown;
  /** Depuis la 1.5 : résultats attendus des filtres du vestiaire (`tests/filtres.test.ts`). */
  tests_filtres?: unknown;
}

/** Les blocs de premier niveau donnés en entier : ils remplacent celui de la base, ou le créent. */
const BLOCS_ENTIERS = ["preferences", "regles_reco"];

export class ErreurMaj extends Error {}

export interface Changement {
  /** « parfum « id » » ou « bloc echelles ». */
  ou: string;
  chemin: string;
  nature: "cree" | "modifie" | "supprime" | "ajoute" | "remplace";
  avant?: unknown;
  apres?: unknown;
}

export type ResultatMaj =
  | { etat: "deja_a_jour"; version: string }
  | { etat: "appliquee"; base: Record<string, unknown>; changements: Changement[]; inchanges: number };

type Objet = Record<string, unknown>;

function estObjet(v: unknown): v is Objet {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function memeValeur(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => memeValeur(x, b[i]));
  if (estObjet(a) && estObjet(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && memeValeur(a[k], b[k]));
  }
  return false;
}

/** Descend jusqu'au parent du dernier segment. Chaque étape doit exister et être un objet. */
function parentDe(racine: Objet, chemin: string, ou: string): { parent: Objet; cle: string } {
  const segments = chemin.split(".");
  if (segments.some((s) => s === "")) throw new ErreurMaj(`${ou} : chemin mal formé « ${chemin} »`);
  let courant: Objet = racine;
  for (const s of segments.slice(0, -1)) {
    const suite = courant[s];
    if (!estObjet(suite)) {
      throw new ErreurMaj(`${ou} : le chemin « ${chemin} » n'existe pas (« ${s} » ${suite === undefined ? "est absent" : "n'est pas un objet"})`);
    }
    courant = suite;
  }
  return { parent: courant, cle: segments[segments.length - 1]! };
}

function appliquer(cible: Objet, ops: unknown, ou: string, changements: Changement[]): number {
  if (!estObjet(ops)) throw new ErreurMaj(`${ou} : opérations illisibles`);
  const connues = ["definir", "ajouter_a_la_liste", "supprimer"];
  const inconnue = Object.keys(ops).find((k) => !connues.includes(k));
  if (inconnue) throw new ErreurMaj(`${ou} : opération inconnue « ${inconnue} »`);
  const { definir, ajouter_a_la_liste: ajouter, supprimer } = ops as Operations;
  let inchanges = 0;

  for (const [chemin, valeur] of Object.entries(definir ?? {})) {
    const { parent, cle } = parentDe(cible, chemin, ou);
    const existe = Object.hasOwn(parent, cle);
    if (existe && memeValeur(parent[cle], valeur)) {
      inchanges += 1;
      continue;
    }
    changements.push({ ou, chemin, nature: existe ? "modifie" : "cree", avant: existe ? parent[cle] : undefined, apres: valeur });
    parent[cle] = structuredClone(valeur);
  }

  for (const [chemin, elements] of Object.entries(ajouter ?? {})) {
    const { parent, cle } = parentDe(cible, chemin, ou);
    const liste = parent[cle];
    if (!Array.isArray(liste)) throw new ErreurMaj(`${ou} : « ${chemin} » n'est pas une liste, impossible d'y ajouter`);
    if (!Array.isArray(elements)) throw new ErreurMaj(`${ou} : les éléments à ajouter à « ${chemin} » ne sont pas une liste`);
    for (const e of elements) {
      if (liste.some((x) => memeValeur(x, e))) {
        inchanges += 1;
        continue;
      }
      liste.push(structuredClone(e));
      changements.push({ ou, chemin, nature: "ajoute", apres: e });
    }
  }

  for (const chemin of supprimer ?? []) {
    const { parent, cle } = parentDe(cible, chemin, ou);
    if (!Object.hasOwn(parent, cle)) throw new ErreurMaj(`${ou} : le chemin à supprimer « ${chemin} » n'existe pas`);
    changements.push({ ou, chemin, nature: "supprime", avant: parent[cle] });
    delete parent[cle];
  }
  return inchanges;
}

/**
 * Applique une mise à jour à une copie de la base. Ne modifie jamais `base`.
 * Lève `ErreurMaj` au premier problème : rien n'est alors appliqué.
 */
export function appliquerMaj(base: unknown, maj: unknown): ResultatMaj {
  if (!estObjet(base) || !estObjet(base.meta) || typeof base.meta.version !== "string" || !Array.isArray(base.parfums)) {
    throw new ErreurMaj("La base est illisible : « meta.version » ou « parfums » manque.");
  }
  if (!estObjet(maj) || !estObjet(maj.meta) || typeof maj.meta.de_version !== "string" || typeof maj.meta.vers_version !== "string") {
    throw new ErreurMaj("Le fichier de mise à jour est illisible : « meta.de_version » ou « meta.vers_version » manque.");
  }
  const { de_version: de, vers_version: vers } = maj.meta as FichierMaj["meta"];
  const version = base.meta.version;
  if (version === vers) return { etat: "deja_a_jour", version };
  if (version !== de) {
    throw new ErreurMaj(`La base est en version ${version} : cette mise à jour part de la version ${de} (vers ${vers}).`);
  }

  const copie = structuredClone(base) as Objet;
  const changements: Changement[] = [];
  let inchanges = 0;

  const parId = new Map<string, Objet>();
  for (const p of copie.parfums as unknown[]) {
    if (estObjet(p) && typeof p.id === "string") parId.set(p.id, p);
  }
  if (maj.parfums !== undefined && !estObjet(maj.parfums)) throw new ErreurMaj("« parfums » doit associer un identifiant à ses opérations.");
  for (const [id, ops] of Object.entries((maj.parfums ?? {}) as Objet)) {
    const parfum = parId.get(id);
    if (!parfum) throw new ErreurMaj(`Parfum inconnu dans la base : « ${id} ».`);
    inchanges += appliquer(parfum, ops, `parfum « ${id} »`, changements);
  }

  if (maj.blocs !== undefined && !estObjet(maj.blocs)) throw new ErreurMaj("« blocs » doit associer un nom de bloc à son contenu.");
  for (const [nom, contenu] of Object.entries((maj.blocs ?? {}) as Objet)) {
    const ou = `bloc ${nom}`;
    if (BLOCS_ENTIERS.includes(nom)) {
      const existe = Object.hasOwn(copie, nom);
      if (existe && memeValeur(copie[nom], contenu)) {
        inchanges += 1;
        continue;
      }
      changements.push({ ou, chemin: "(bloc entier)", nature: existe ? "remplace" : "cree", avant: existe ? copie[nom] : undefined, apres: contenu });
      copie[nom] = structuredClone(contenu);
      continue;
    }
    const bloc = copie[nom];
    if (!estObjet(bloc)) throw new ErreurMaj(`${ou} : ce bloc n'existe pas dans la base.`);
    inchanges += appliquer(bloc, contenu, ou, changements);
  }

  const apres = (copie.meta as Objet).version;
  if (apres !== vers) {
    throw new ErreurMaj(`Après application, la base serait en version ${String(apres)} au lieu de ${vers} : la mise à jour ne fixe pas « meta.version ».`);
  }
  return { etat: "appliquee", base: copie, changements, inchanges };
}

/** Valeur courte, pour l'affichage d'un changement. */
export function apercu(v: unknown, max = 90): string {
  if (v === undefined) return "(absent)";
  const s = typeof v === "string" ? `« ${v} »` : JSON.stringify(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/**
 * npm run maj -- <fichier de mise à jour> [--essai] [--detail]
 *
 * Applique une mise à jour à `data/olfactotheque_db.json` (format décrit dans `maj-format.ts`).
 *  - La base doit être dans la version de départ du fichier. Déjà dans la version d'arrivée : rien n'est fait.
 *  - Un identifiant inconnu ou un chemin introuvable arrête tout, sans rien écrire.
 *  - La base obtenue est validée avant d'être écrite : une base invalide n'est jamais enregistrée.
 *
 * `--essai` montre ce qui changerait sans écrire ; `--detail` liste chaque valeur modifiée, avant et après.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { validerCatalogue } from "../src/domaine/controles";
import { ErreurMaj, apercu, appliquerMaj, type Changement } from "./maj-format";

const BASE = resolve("data/olfactotheque_db.json");
const args = process.argv.slice(2);
const fichier = args.find((a) => !a.startsWith("--"));
const essai = args.includes("--essai");
const detail = args.includes("--detail");

function echec(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!fichier) echec("Indique le fichier de mise à jour : npm run maj -- data/maj/<fichier>.json");

function lire(chemin: string): unknown {
  try {
    return JSON.parse(readFileSync(chemin, "utf8"));
  } catch (e) {
    return echec(`${chemin} : illisible (${(e as Error).message})`);
  }
}

const base = lire(BASE);
const maj = lire(resolve(fichier));

let resultat;
try {
  resultat = appliquerMaj(base, maj);
} catch (e) {
  if (e instanceof ErreurMaj) echec(`${e.message}\n  Rien n'a été modifié.`);
  throw e;
}

if (resultat.etat === "deja_a_jour") {
  console.log(`✓ La base est déjà en version ${resultat.version} : rien à faire.`);
  process.exit(0);
}

const { changements, inchanges } = resultat;
const LIBELLE: Record<Changement["nature"], string> = {
  cree: "créé",
  modifie: "modifié",
  supprime: "supprimé",
  ajoute: "ajouté à la liste",
  remplace: "remplacé",
};

// Résumé : par chemin, combien de fiches touchées et comment.
const parChemin = new Map<string, { n: number; ou: Set<string> }>();
for (const c of changements) {
  const cle = `${c.ou.startsWith("parfum") ? "parfums" : c.ou} · ${c.chemin} · ${LIBELLE[c.nature]}`;
  const ligne = parChemin.get(cle) ?? { n: 0, ou: new Set<string>() };
  ligne.n += 1;
  ligne.ou.add(c.ou);
  parChemin.set(cle, ligne);
}
const de = (base as { meta: { version: string } }).meta.version;
const vers = (resultat.base.meta as { version: string }).version;
console.log(`Mise à jour ${de} → ${vers} : ${changements.length} changement(s), ${inchanges} valeur(s) déjà identique(s).`);
for (const [cle, ligne] of [...parChemin].sort((a, b) => a[0].localeCompare(b[0], "fr"))) {
  const qui = ligne.ou.size <= 6 ? ` (${[...ligne.ou].map((o) => o.replace(/^parfum « (.*) »$/, "$1")).join(", ")})` : "";
  console.log(`  ${String(ligne.n).padStart(3)} × ${cle}${cle.startsWith("parfums") ? qui : ""}`);
}

if (detail) {
  console.log("\nDétail des valeurs modifiées ou supprimées (avant → après) :");
  for (const c of changements) {
    if (c.nature === "cree" || c.nature === "ajoute") continue;
    console.log(`  ${c.ou} · ${c.chemin}\n      avant : ${apercu(c.avant, 200)}\n      après : ${c.nature === "supprime" ? "(supprimé)" : apercu(c.apres, 200)}`);
  }
}

const rapport = validerCatalogue(resultat.base);
if (!rapport.ok) {
  console.error(`\n✗ La base obtenue ne passe pas la validation : ${rapport.erreurs.length} erreur(s). Rien n'a été écrit.`);
  for (const e of rapport.erreurs) console.error(`  - ${e}`);
  process.exit(1);
}

if (essai) {
  console.log("\nEssai : la base obtenue est valide. Rien n'a été écrit.");
  process.exit(0);
}

// Même mise en forme que la base livrée : deux espaces, pas de saut de ligne final.
writeFileSync(BASE, JSON.stringify(resultat.base, null, 2), "utf8");
console.log(`\n✓ ${BASE} est en version ${vers}, validée.`);

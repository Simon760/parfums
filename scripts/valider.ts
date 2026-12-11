/**
 * npm run valider [chemin]
 * Échoue (code 1) si le catalogue est invalide. Sans argument : data/olfactotheque_db.json.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validerCatalogue } from "../src/domaine/controles";

const chemin = resolve(process.argv[2] ?? "data/olfactotheque_db.json");

let brut: unknown;
try {
  brut = JSON.parse(readFileSync(chemin, "utf8"));
} catch (e) {
  console.error(`✗ ${chemin} : JSON illisible (${(e as Error).message})`);
  process.exit(1);
}

const rapport = validerCatalogue(brut);
if (!rapport.ok) {
  console.error(`✗ ${chemin} : ${rapport.erreurs.length} erreur(s)`);
  for (const e of rapport.erreurs) console.error(`  - ${e}`);
  process.exit(1);
}

const db = rapport.catalogue!;
const huiles = db.parfums.filter((p) => p.format === "huile").length;
const dupes = db.parfums.filter((p) => p.perso.statut === "dupe").length;
console.log(
  `✓ Catalogue ${db.meta.version} valide : ${db.parfums.length} parfums ` +
    `(${db.parfums.length - huiles} sprays, ${huiles} huiles, ${dupes} dupes), ${db.layerings.combos.length} layerings.`,
);

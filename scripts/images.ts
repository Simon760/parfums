/**
 * `npm run images` : récupère le visuel du flacon de chaque parfum « packshot ».
 *
 * Pour chaque parfum : ouvre `image.page_reference`, repère le visuel principal du produit
 * (données structurées de la page, puis balises de partage), le détoure de ses marges,
 * le réduit à 800 px de haut au plus et l'enregistre en WebP dans `public/<image.fichier>`.
 *
 * Le script ne juge pas l'image : chaque visuel récupéré doit être regardé. Un visuel
 * douteux s'écarte en l'inscrivant dans `scripts/images-ecartees.json` ({ "<id>": "raison" }) :
 * le fichier est alors supprimé et le parfum retrouve son visuel de remplacement.
 *
 * Usage :
 *   npm run images                 les parfums sans visuel
 *   npm run images -- <id> <id>    seulement ceux-là
 *   npm run images -- --tout       tout reprendre, même les visuels déjà présents
 *
 * Rapport : `images-manquantes.md` à la racine du dépôt.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { validerCatalogue } from "../src/domaine/controles";
import type { Parfum } from "../src/domaine/schema";
import { candidats } from "./visuels";

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = resolve(RACINE, "public");
const RAPPORT = resolve(RACINE, "images-manquantes.md");
const ECARTEES = resolve(RACINE, "scripts/images-ecartees.json");
const HAUTEUR_MAX = 800;
const COTE_MIN = 300;

const EN_TETES = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.7",
};

interface Resultat {
  parfum: Parfum;
  etat: "present" | "recupere" | "echec" | "ecarte";
  detail: string;
  source?: string;
}

async function telecharger(url: string, accepte: string, referent?: string): Promise<Response> {
  const reponse = await fetch(url, {
    headers: { ...EN_TETES, Accept: accepte, ...(referent ? { Referer: referent } : {}) },
    redirect: "follow",
    signal: AbortSignal.timeout(25_000),
  });
  if (!reponse.ok) throw new Error(`réponse ${reponse.status}`);
  return reponse;
}

/** Fond blanc, marges retirées, 800 px de haut au plus, WebP. */
async function preparer(octets: Buffer): Promise<{ image: Buffer; largeur: number; hauteur: number }> {
  const aPlat = await sharp(octets).rotate().flatten({ background: "#ffffff" }).png().toBuffer();
  let detoure = aPlat;
  try {
    detoure = await sharp(aPlat).trim({ background: "#ffffff", threshold: 14 }).png().toBuffer();
  } catch {
    // Image unie ou impossible à détourer : on la garde entière.
  }
  const image = await sharp(detoure)
    .resize({ height: HAUTEUR_MAX, width: HAUTEUR_MAX, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();
  const meta = await sharp(image).metadata();
  return { image, largeur: meta.width ?? 0, hauteur: meta.height ?? 0 };
}

async function recuperer(parfum: Parfum): Promise<Resultat> {
  const page = parfum.image.page_reference;
  if (!page) return { parfum, etat: "echec", detail: "pas de page de référence" };

  let html: string;
  try {
    html = await (await telecharger(page, "text/html,application/xhtml+xml")).text();
  } catch (e) {
    return { parfum, etat: "echec", detail: `page inaccessible (${(e as Error).message})` };
  }

  const liste = candidats(html, page);
  if (!liste.length) return { parfum, etat: "echec", detail: "aucun visuel repéré dans la page" };

  let dernier = "";
  for (const url of liste.slice(0, 4)) {
    try {
      const reponse = await telecharger(url, "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5", page);
      if (!(reponse.headers.get("content-type") ?? "").startsWith("image/")) throw new Error("ce n'est pas une image");
      const brut = Buffer.from(await reponse.arrayBuffer());
      const meta = await sharp(brut).metadata();
      if ((meta.width ?? 0) < COTE_MIN || (meta.height ?? 0) < COTE_MIN) throw new Error(`trop petite (${meta.width} × ${meta.height})`);
      const { image, largeur, hauteur } = await preparer(brut);
      const sortie = resolve(PUBLIC, parfum.image.fichier);
      await mkdir(dirname(sortie), { recursive: true });
      await writeFile(sortie, image);
      return { parfum, etat: "recupere", detail: `${largeur} × ${hauteur} px, ${Math.round(image.length / 1024)} ko`, source: url };
    } catch (e) {
      dernier = (e as Error).message;
    }
  }
  return { parfum, etat: "echec", detail: `visuel inutilisable (${dernier})` };
}

function ligne(r: Resultat): string {
  const page = r.parfum.image.page_reference;
  return `| ${r.parfum.nom} | ${r.parfum.marque} | ${r.detail} | ${page ? `[page](${page})` : "–"} |`;
}

async function ecrireRapport(resultats: Resultat[], huiles: Parfum[], total: number): Promise<void> {
  const manquants = resultats.filter((r) => r.etat === "echec");
  const ecartes = resultats.filter((r) => r.etat === "ecarte");
  const presents = resultats.filter((r) => r.etat === "present" || r.etat === "recupere");
  const entete = "| Parfum | Marque | Raison | Référence |\n| --- | --- | --- | --- |";
  const texte = [
    "# Images manquantes",
    "",
    `Rapport écrit par \`npm run images\`. ${presents.length} visuel(s) en place sur ${total} parfums ; les autres gardent le visuel de remplacement (silhouette dans la couleur de la famille).`,
    "",
    `## Page inaccessible ou visuel introuvable (${manquants.length})`,
    "",
    manquants.length ? [entete, ...manquants.map(ligne)].join("\n") : "Aucun.",
    "",
    `## Visuel écarté après examen (${ecartes.length})`,
    "",
    ecartes.length ? [entete, ...ecartes.map(ligne)].join("\n") : "Aucun.",
    "",
    `## Huiles : photo personnelle attendue (${huiles.length})`,
    "",
    ...huiles.map((h) => `- ${h.nom} (${h.marque})`),
    "",
    "## Visuels récupérés à cette exécution",
    "",
    resultats.some((r) => r.etat === "recupere")
      ? resultats
          .filter((r) => r.etat === "recupere")
          .map((r) => `- ${r.parfum.nom} : ${r.detail} — [source](${r.source})`)
          .join("\n")
      : "Aucun.",
    "",
  ].join("\n");
  await writeFile(RAPPORT, texte);
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2);
  const tout = args.includes("--tout");
  const demandes = new Set(args.filter((a) => !a.startsWith("--")));

  const brut: unknown = JSON.parse(await readFile(resolve(RACINE, "data/olfactotheque_db.json"), "utf8"));
  const { catalogue, erreurs } = validerCatalogue(brut);
  if (!catalogue) {
    console.error("Catalogue invalide : lance `npm run valider`.", erreurs.slice(0, 3));
    process.exit(1);
  }
  const ecartees = JSON.parse(await readFile(ECARTEES, "utf8")) as Record<string, string>;

  const packshots = catalogue.parfums.filter((p) => p.image.type === "packshot");
  const huiles = catalogue.parfums.filter((p) => p.image.type !== "packshot");
  const inconnus = [...demandes].filter((d) => !catalogue.parfums.some((p) => p.id === d));
  if (inconnus.length) {
    console.error(`Identifiant(s) inconnu(s) : ${inconnus.join(", ")}`);
    process.exit(1);
  }

  const resultats: Resultat[] = [];
  for (const parfum of packshots) {
    const fichier = resolve(PUBLIC, parfum.image.fichier);
    const demande = demandes.has(parfum.id);
    let r: Resultat;
    if (ecartees[parfum.id] && !demande) {
      await rm(fichier, { force: true });
      r = { parfum, etat: "ecarte", detail: ecartees[parfum.id]! };
    } else if (existsSync(fichier) && !tout && !demande) {
      r = { parfum, etat: "present", detail: "déjà en place" };
    } else if (demandes.size && !demande) {
      r = { parfum, etat: "echec", detail: "pas encore récupéré" };
    } else {
      r = await recuperer(parfum);
    }
    resultats.push(r);
    const signe = { present: "·", recupere: "✓", echec: "✗", ecarte: "–" }[r.etat];
    console.log(`${signe} ${parfum.id.padEnd(36)} ${r.detail}`);
  }

  await ecrireRapport(resultats, huiles, catalogue.parfums.length);
  const n = (e: Resultat["etat"]) => resultats.filter((r) => r.etat === e).length;
  console.log(
    `\n${n("recupere")} récupéré(s), ${n("present")} déjà en place, ${n("echec")} manquant(s), ${n("ecarte")} écarté(s). Rapport : images-manquantes.md`,
  );
  if (n("recupere")) console.log("Regarde chaque visuel récupéré avant de le garder : bon flacon, bonne concentration, bonne édition.");
}

await principal();

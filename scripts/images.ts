/**
 * `npm run images` : récupère le visuel du flacon de chaque parfum « packshot ».
 *
 * Pour chaque parfum : ouvre `image.page_reference`, repère le visuel principal du produit
 * (données structurées de la page, puis balises de partage), le détoure de ses marges,
 * le réduit à 800 px au plus et l'enregistre en WebP dans `public/<image.fichier>`.
 *
 * Le script ne juge pas l'image : chaque visuel récupéré doit être regardé. Un visuel
 * douteux s'écarte en l'inscrivant dans `scripts/images-ecartees.json` ({ "<id>": "raison" }) :
 * le fichier est alors supprimé et le parfum retrouve son visuel de remplacement.
 *
 * Usage :
 *   npm run images                 les parfums sans visuel
 *   npm run images -- <id> <id>    seulement ceux-là
 *   npm run images -- --tout       tout reprendre, même les visuels déjà présents
 *   npm run images -- --depuis <id> <fichier> [adresse d'origine]
 *                                  prendre une image enregistrée à la main (site qui refuse le script) ;
 *                                  elle est ensuite protégée : seul un nouvel appel avec son identifiant la remplace
 *   npm run images -- --retraiter  refaire le traitement depuis les originaux gardés dans .cache/visuels
 *
 * Détourage : les packshots sur fond blanc sont rendus transparents. Si l'outil de segmentation
 * est installé (`npm i --no-save @imgly/background-removal-node`), il donne un contour net même
 * sur le verre clair et les étiquettes pâles ; sinon le détourage maison de `detourage.ts` prend
 * le relais. `scripts/images-detourage.json` choisit la méthode pour un parfum : "simple" (détourage maison)
 * ou "force" (détourer aussi une photo d'ambiance, quand le flacon s'y découpe bien).
 *
 * Rapport : `images-manquantes.md` à la racine du dépôt.
 * Registre : `src/domaine/visuels.json` garde, pour chaque visuel en place, sa provenance et la
 * nature de son fond (blanc : le flacon est détouré et flotte sur sa scène ; photo : affichée plein cadre).
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { validerCatalogue } from "../src/domaine/controles";
import type { Parfum } from "../src/domaine/schema";
import { detourer } from "./detourage";
import { candidats } from "./visuels";

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = resolve(RACINE, "public");
const RAPPORT = resolve(RACINE, "images-manquantes.md");
const ECARTEES = resolve(RACINE, "scripts/images-ecartees.json");
const REGISTRE = resolve(RACINE, "src/domaine/visuels.json");
const ORIGINAUX = resolve(RACINE, ".cache/visuels");
const METHODES = resolve(RACINE, "scripts/images-detourage.json");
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
  fond?: Fond;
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

type Fond = "blanc" | "photo";

/**
 * Un packshot détouré est bordé de blanc : deux bords blancs au moins, ou un seul si les
 * quatre coins le sont (un flacon étroit touche le haut et le bas du cadre, son ombre un côté).
 * Sinon c'est une photo d'ambiance.
 */
async function fondDe(aPlat: Buffer): Promise<Fond> {
  const { data, info } = await sharp(aPlat).resize({ width: 160, height: 160, fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const blanc = (x: number, y: number): boolean => {
    const i = (y * info.width + x) * info.channels;
    return Math.min(data[i]!, data[i + 1]!, data[i + 2]!) >= 232;
  };
  const part = (points: [number, number][]): number => points.filter(([x, y]) => blanc(x, y)).length / points.length;
  const colonne = (x: number): [number, number][] => Array.from({ length: info.height }, (_, y) => [x, y]);
  const rangee = (y: number): [number, number][] => Array.from({ length: info.width }, (_, x) => [x, y]);
  const bordsBlancs = [colonne(0), colonne(info.width - 1), rangee(0), rangee(info.height - 1)].filter((b) => part(b) >= 0.9).length;
  const coinsBlancs = blanc(0, 0) && blanc(info.width - 1, 0) && blanc(0, info.height - 1) && blanc(info.width - 1, info.height - 1);
  return bordsBlancs >= 2 || (coinsBlancs && bordsBlancs >= 1) ? "blanc" : "photo";
}

/** « force » : comme « fin », mais aussi sur une photo d'ambiance (fond non blanc). */
type Methode = "fin" | "simple" | "force";

/** Détourage par segmentation, si l'outil est installé ; `null` sinon. */
async function detourageFin(aPlat: Buffer): Promise<Buffer | null> {
  try {
    const module = "@imgly/background-removal-node";
    const { removeBackground } = (await import(module)) as {
      removeBackground: (image: Blob, options: object) => Promise<Blob>;
    };
    const decoupe = await removeBackground(new Blob([new Uint8Array(aPlat)], { type: "image/png" }), {
      model: "medium",
      output: { format: "image/png" },
    });
    return await sansFrange(Buffer.from(await decoupe.arrayBuffer()));
  } catch {
    return null;
  }
}

/**
 * La segmentation laisse parfois un voile clair au bord du flacon (reste du fond blanc ou de
 * l'ombre) : un pixel à demi transparent, clair et sans couleur, est estompé.
 */
async function sansFrange(decoupe: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(decoupe).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]!;
    if (a === 0 || a >= 250) continue;
    const min = Math.min(data[i]!, data[i + 1]!, data[i + 2]!);
    const max = Math.max(data[i]!, data[i + 1]!, data[i + 2]!);
    if (min >= 190 && max - min <= 26) data[i + 3] = Math.round(a * 0.15);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/** Détourage maison : marges blanches retirées, puis fond rendu transparent depuis les bords. */
async function detourageSimple(aPlat: Buffer): Promise<Buffer> {
  let rogne = aPlat;
  try {
    rogne = await sharp(aPlat).trim({ background: "#ffffff", threshold: 14 }).png().toBuffer();
  } catch {
    // Image unie ou impossible à rogner : on la garde entière.
  }
  const { data, info } = await sharp(rogne).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgba = detourer({ donnees: data, largeur: info.width, hauteur: info.height });
  return sharp(Buffer.from(rgba), { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/**
 * Packshot sur fond blanc : détouré (fond transparent), marges retirées.
 * Photo d'ambiance : gardée entière. Dans les deux cas : 800 px au plus, WebP.
 */
async function preparer(
  octets: Buffer,
  methode: Methode = "fin",
): Promise<{ image: Buffer; largeur: number; hauteur: number; fond: Fond; detourage: Methode | null }> {
  const aPlat = await sharp(octets).rotate().flatten({ background: "#ffffff" }).png().toBuffer();
  let fond = await fondDe(aPlat);
  let image: Buffer;
  let detourage: Methode | null = null;
  // Sur une photo d'ambiance, seule la segmentation sait isoler le flacon : sans elle, la photo reste entière.
  const fin = (fond === "blanc" ? methode !== "simple" : methode === "force") ? await detourageFin(aPlat) : null;
  if (fond === "blanc" || fin) {
    fond = "blanc";
    detourage = fin ? "fin" : "simple";
    let decoupe = fin ?? (await detourageSimple(aPlat));
    try {
      decoupe = await sharp(decoupe).trim({ threshold: 8 }).png().toBuffer();
    } catch {
      // Rien à rogner.
    }
    image = await sharp(decoupe)
      .resize({ height: HAUTEUR_MAX, width: HAUTEUR_MAX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88, alphaQuality: 92 })
      .toBuffer();
  } else {
    image = await sharp(aPlat)
      .resize({ height: HAUTEUR_MAX, width: HAUTEUR_MAX, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();
  }
  const meta = await sharp(image).metadata();
  return { image, largeur: meta.width ?? 0, hauteur: meta.height ?? 0, fond, detourage };
}

async function lireMethodes(): Promise<Record<string, Methode>> {
  try {
    return JSON.parse(await readFile(METHODES, "utf8")) as Record<string, Methode>;
  } catch {
    return {};
  }
}

const enClair = (fond: Fond, detourage: Methode | null): string =>
  fond === "photo" ? "photo d'ambiance" : detourage === "fin" ? "détouré" : "détouré (méthode simple)";

/** Les originaux sont gardés hors dépôt, pour pouvoir refaire le traitement sans retourner sur les sites. */
async function garderOriginal(id: string, octets: Buffer): Promise<void> {
  await mkdir(ORIGINAUX, { recursive: true });
  await writeFile(resolve(ORIGINAUX, id), octets);
}

/** Le registre des visuels en place : nature du fond (pour l'affichage) et provenance. */
/** `aLaMain` : image fournie avec `--depuis`. La récupération automatique ne la remplace ni ne la retire jamais. */
type Registre = Record<string, { fond: Fond; source: string; le: string; aLaMain?: true }>;

async function lireRegistre(): Promise<Registre> {
  try {
    return JSON.parse(await readFile(REGISTRE, "utf8")) as Registre;
  } catch {
    return {};
  }
}

async function ecrireRegistre(registre: Registre, idsValides: Set<string>): Promise<void> {
  const trie: Registre = {};
  for (const id of Object.keys(registre).sort()) {
    if (idsValides.has(id) && existsSync(resolve(PUBLIC, "images", `${id}.webp`))) trie[id] = registre[id]!;
  }
  await writeFile(REGISTRE, `${JSON.stringify(trie, null, 2)}\n`);
}

const aujourdHui = (): string => new Date().toISOString().slice(0, 10);

async function recuperer(parfum: Parfum, methode: Methode): Promise<Resultat> {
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
      await garderOriginal(parfum.id, brut);
      const { image, largeur, hauteur, fond, detourage } = await preparer(brut, methode);
      const sortie = resolve(PUBLIC, parfum.image.fichier);
      await mkdir(dirname(sortie), { recursive: true });
      await writeFile(sortie, image);
      return { parfum, etat: "recupere", detail: `${largeur} × ${hauteur} px, ${Math.round(image.length / 1024)} ko, ${enClair(fond, detourage)}`, source: url, fond };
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
    `Rapport écrit par \`npm run images\`. ${presents.length} visuel(s) en place sur ${total} parfums ; les autres gardent le visuel de remplacement (flacon dessiné dans la couleur de la famille), ou la photo prise dans l'app avec « Changer la photo ».`,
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

  const brut: unknown = JSON.parse(await readFile(resolve(RACINE, "data/olfactotheque_db.json"), "utf8"));
  const { catalogue, erreurs } = validerCatalogue(brut);
  if (!catalogue) {
    console.error("Catalogue invalide : lance `npm run valider`.", erreurs.slice(0, 3));
    process.exit(1);
  }

  const methodes = await lireMethodes();

  // Une image enregistrée à la main (site qui refuse le script) passe par le même traitement.
  if (args[0] === "--depuis") {
    const parfum = catalogue.parfums.find((p) => p.id === args[1]);
    if (!parfum || !args[2]) {
      console.error("Usage : npm run images -- --depuis <id du parfum> <fichier image> [adresse d'origine]");
      process.exit(1);
    }
    const original = await readFile(resolve(args[2]));
    await garderOriginal(parfum.id, original);
    const { image, largeur, hauteur, fond, detourage } = await preparer(original, methodes[parfum.id]);
    const sortie = resolve(PUBLIC, parfum.image.fichier);
    await mkdir(dirname(sortie), { recursive: true });
    await writeFile(sortie, image);
    const registre = await lireRegistre();
    registre[parfum.id] = { fond, source: args[3] ?? "image enregistrée à la main", le: aujourdHui(), aLaMain: true };
    await ecrireRegistre(registre, new Set(catalogue.parfums.map((p) => p.id)));
    console.log(`✓ ${parfum.id} : ${largeur} × ${hauteur} px, ${Math.round(image.length / 1024)} ko, ${enClair(fond, detourage)}`);
    return;
  }

  // Refaire le traitement (détourage, taille) depuis les originaux déjà téléchargés, sans réseau.
  if (args[0] === "--retraiter") {
    const registre = await lireRegistre();
    for (const parfum of catalogue.parfums) {
      const original = resolve(ORIGINAUX, parfum.id);
      if (!registre[parfum.id] || !existsSync(original)) continue;
      const { image, largeur, hauteur, fond, detourage } = await preparer(await readFile(original), methodes[parfum.id]);
      await writeFile(resolve(PUBLIC, parfum.image.fichier), image);
      registre[parfum.id] = { ...registre[parfum.id]!, fond };
      console.log(`✓ ${parfum.id.padEnd(36)} ${largeur} × ${hauteur} px, ${Math.round(image.length / 1024)} ko, ${enClair(fond, detourage)}`);
    }
    await ecrireRegistre(registre, new Set(catalogue.parfums.map((p) => p.id)));
    return;
  }

  const tout = args.includes("--tout");
  const demandes = new Set(args.filter((a) => !a.startsWith("--")));
  const ecartees = JSON.parse(await readFile(ECARTEES, "utf8")) as Record<string, string>;

  const packshots = catalogue.parfums.filter((p) => p.image.type === "packshot");
  const huiles = catalogue.parfums.filter((p) => p.image.type !== "packshot");
  const inconnus = [...demandes].filter((d) => !catalogue.parfums.some((p) => p.id === d));
  if (inconnus.length) {
    console.error(`Identifiant(s) inconnu(s) : ${inconnus.join(", ")}`);
    process.exit(1);
  }

  const registre = await lireRegistre();
  const resultats: Resultat[] = [];
  for (const parfum of packshots) {
    const fichier = resolve(PUBLIC, parfum.image.fichier);
    const demande = demandes.has(parfum.id);
    let r: Resultat;
    if (registre[parfum.id]?.aLaMain && existsSync(fichier) && !demande) {
      // Avant tout le reste : ni `--tout` ni la liste des visuels écartés ne touchent à une image fournie à la main.
      r = { parfum, etat: "present", detail: "fourni à la main" };
    } else if (ecartees[parfum.id] && !demande) {
      await rm(fichier, { force: true });
      r = { parfum, etat: "ecarte", detail: ecartees[parfum.id]! };
    } else if (existsSync(fichier) && !tout && !demande) {
      r = { parfum, etat: "present", detail: "déjà en place" };
    } else if (demandes.size && !demande) {
      continue;
    } else {
      r = await recuperer(parfum, methodes[parfum.id] ?? "fin");
    }
    if (r.etat === "recupere" && r.fond && r.source) registre[parfum.id] = { fond: r.fond, source: r.source, le: aujourdHui() };
    resultats.push(r);
    const signe = { present: "·", recupere: "✓", echec: "✗", ecarte: "–" }[r.etat];
    console.log(`${signe} ${parfum.id.padEnd(36)} ${r.detail}`);
  }

  await ecrireRegistre(registre, new Set(catalogue.parfums.map((p) => p.id)));
  if (demandes.size) {
    console.log("\nExécution ciblée : le rapport images-manquantes.md n'est pas réécrit (relance sans identifiant pour le mettre à jour).");
    return;
  }
  await ecrireRapport(resultats, huiles, catalogue.parfums.length);
  const n = (e: Resultat["etat"]) => resultats.filter((r) => r.etat === e).length;
  console.log(
    `\n${n("recupere")} récupéré(s), ${n("present")} déjà en place, ${n("echec")} manquant(s), ${n("ecarte")} écarté(s). Rapport : images-manquantes.md`,
  );
  if (n("recupere")) console.log("Regarde chaque visuel récupéré avant de le garder : bon flacon, bonne concentration, bonne édition.");
}

await principal();

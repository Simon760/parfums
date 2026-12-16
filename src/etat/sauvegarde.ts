/**
 * Export et import de mes données personnelles en un seul fichier JSON versionné :
 * journal, appréciations, impressions sur ma peau, règles peau, goûts, ressenti du climat, endroit où sont
 * mes flacons, villes et thème.
 * Les photos de flacons restent sur l'appareil (elles ne sont pas dans le fichier).
 *
 * L'import ne remplace rien : il rapproche le fichier et l'appareil comme le fait la synchronisation.
 * Ce qui manque est ajouté, et pour une même fiche la version la plus récente l'emporte.
 *
 * Le bloc `bilan_des_ports` compte le journal parfum par parfum (moment, occasion, dehors ou dedans) : il sert à voir
 * ce que je porte le plus. L'import ne le relit pas : il se recalcule du journal.
 *
 * Le bloc `pour_la_base` redit mes règles, mes appréciations, mes impressions et mes goûts avec les noms
 * de champs de la base : c'est lui que je donne à Claude Code pour les y intégrer. L'endroit où sont mes
 * flacons n'y figure pas : il ne va jamais dans la base.
 */
import { catalogue, parfumParId } from "../domaine/catalogue";
import type { ImpressionPeau, NiveauEtreSenti, ReglePeau } from "../domaine/schema";
import { fusionnerFiches, fusionnerJournal, lireFiche, lireFichePerso, type FicheJournal } from "../nuage/fusion";
import { bilanDesPorts, journal, journalRetires, type BilanDesPorts, type EntreeJournal } from "./journal";
import { fichesPerso, vueDe, type FichePerso } from "./perso";
import { theme, villeCourante, villes, type Ville } from "./reglages";
import { creerStock } from "./stock";

export const FORMAT = "olfactotheque-donnees";
export const VERSION = 1;

export interface Etat {
  journal: EntreeJournal[];
  retires: Record<string, string>;
  fiches: FichePerso[];
  villes: Ville[];
  villeCourante: string;
  theme: "sombre" | "clair";
}

export interface Sauvegarde {
  format: typeof FORMAT;
  version: typeof VERSION;
  exporte_le: string;
  version_de_la_base: string;
  journal: EntreeJournal[];
  journal_retires: Record<string, string>;
  /** Le journal compté parfum par parfum (moment, occasion, dehors ou dedans) : ce que je porte le plus. Relu nulle part. */
  bilan_des_ports: BilanDesPorts;
  /** Appréciations, impressions, règles, goûts, climat et flacons, tels que l'app les range (retraits compris). */
  fiches: FichePerso[];
  villes: Ville[];
  ville_courante: string;
  theme: "sombre" | "clair";
  pour_la_base: {
    regles_peau: ({ parfum: string; nom: string } & ReglePeau)[];
    appreciations: { parfum: string; nom: string; appreciation: number }[];
    impressions_peau: ({ parfum: string; nom: string } & ImpressionPeau)[];
    preferences: {
      grille: Record<string, Record<string, number>>;
      modificateurs: { id: string; actif: boolean }[];
      /** Ma priorité « être senti » : celle réglée dans l'app, sinon celle de la base. */
      etre_senti: { niveau: NiveauEtreSenti };
      validee_le: string | null;
    } | null;
  };
}

/** Date du dernier export fait depuis cet appareil. */
export const dernierExport = creerStock<string | null>(null, "olfacto.export.le");

const nomDe = (id: string) => parfumParId(id)?.nom ?? id;

export function composerSauvegarde(etat: Etat, le = new Date()): Sauvegarde {
  const vue = vueDe(etat.fiches);
  const gouts = vue.gouts;
  return {
    format: FORMAT,
    version: VERSION,
    exporte_le: le.toISOString(),
    version_de_la_base: catalogue.meta.version,
    journal: etat.journal,
    journal_retires: etat.retires,
    bilan_des_ports: bilanDesPorts(etat.journal, nomDe),
    fiches: etat.fiches,
    villes: etat.villes,
    ville_courante: etat.villeCourante,
    theme: etat.theme,
    pour_la_base: {
      regles_peau: Object.entries(vue.regles).flatMap(([parfum, liste]) => liste.map((f) => ({ parfum, nom: nomDe(parfum), ...f.regle }))),
      appreciations: Object.entries(vue.appreciation).map(([parfum, appreciation]) => ({ parfum, nom: nomDe(parfum), appreciation })),
      impressions_peau: Object.entries(vue.impressions).flatMap(([parfum, liste]) =>
        liste.map((f) => ({
          parfum,
          nom: nomDe(parfum),
          tenue_sur_10: f.tenue,
          sillage_sur_10: f.sillage,
          projection_sur_10: f.projection,
          commentaire: f.commentaire || null,
          notee_le: f.noteeLe,
          ville: f.ville,
          temperature_c: f.temperature,
        })),
      ),
      preferences: gouts
        ? {
            grille: gouts.grille ?? catalogue.preferences.grille,
            modificateurs: catalogue.preferences.modificateurs.map((m) => ({ id: m.id, actif: !gouts.coupes.includes(m.id) })),
            etre_senti: { niveau: gouts.etreSenti ?? catalogue.preferences.etre_senti.niveau },
            validee_le: gouts.valideLe,
          }
        : null,
    },
  };
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Ce qu'un fichier apporte, une fois lu : `null` si ce n'est pas une sauvegarde de l'app. Les éléments illisibles sont ignorés. */
export function lireSauvegarde(brut: unknown): Pick<Etat, "journal" | "retires" | "fiches" | "villes"> | null {
  if (!estObjet(brut) || brut.format !== FORMAT || brut.version !== VERSION) return null;
  const entrees = Array.isArray(brut.journal) ? brut.journal : [];
  const journalLu = entrees.flatMap((e) => {
    const f = estObjet(e) && typeof e.id === "string" ? lireFiche(e.id, { entree: e }) : null;
    return f && !f.supprime ? [f.entree] : [];
  });
  const retires: Record<string, string> = {};
  if (estObjet(brut.journal_retires)) {
    for (const [id, le] of Object.entries(brut.journal_retires)) if (typeof le === "string") retires[id] = le;
  }
  const fiches = (Array.isArray(brut.fiches) ? brut.fiches : []).flatMap((f) => (estObjet(f) && typeof f.id === "string" ? (lireFichePerso(f.id, f) ?? []) : []));
  const villesLues = (Array.isArray(brut.villes) ? brut.villes : []).filter(
    (v): v is Ville => estObjet(v) && typeof v.id === "string" && typeof v.nom === "string" && typeof v.latitude === "number" && typeof v.longitude === "number",
  );
  return { journal: journalLu, retires, fiches, villes: villesLues };
}

export interface BilanImport {
  /** Ports ajoutés au journal ou mis à jour. */
  ports: number;
  /** Appréciations, impressions, règles et goûts ajoutés ou mis à jour. */
  fiches: number;
  villes: number;
}

/** Rapproche l'état de l'appareil et une sauvegarde. Fonction pure : ne touche ni au stockage ni au réseau. */
export function fusionnerSauvegarde(etat: Etat, lu: NonNullable<ReturnType<typeof lireSauvegarde>>): { etat: Etat; bilan: BilanImport } {
  const enFace: FicheJournal[] = [
    ...lu.journal.map((entree) => ({ id: entree.id, supprime: false as const, entree })),
    ...Object.entries(lu.retires).map(([id, retireLe]) => ({ id, supprime: true as const, retireLe })),
  ];
  const j = fusionnerJournal(etat.journal, etat.retires, enFace);
  const avant = new Map(etat.journal.map((e) => [e.id, e]));
  const ports = j.journal.filter((e) => avant.get(e.id) !== e).length;

  const f = fusionnerFiches(etat.fiches, lu.fiches);
  const fichesAvant = new Map(etat.fiches.map((x) => [x.id, x]));
  const fiches = f.fiches.filter((x) => fichesAvant.get(x.id) !== x).length;

  const connues = new Set(etat.villes.map((v) => v.id));
  const nouvelles = lu.villes.filter((v) => !connues.has(v.id));

  return {
    etat: { ...etat, journal: j.journal, retires: j.retires, fiches: f.fiches, villes: nouvelles.length ? [...etat.villes, ...nouvelles] : etat.villes },
    bilan: { ports, fiches, villes: nouvelles.length },
  };
}

function etatCourant(): Etat {
  return {
    journal: journal.lire(),
    retires: journalRetires.lire(),
    fiches: fichesPerso.lire(),
    villes: villes.lire(),
    villeCourante: villeCourante.lire(),
    theme: theme.lire(),
  };
}

export function exporter(le = new Date()): Sauvegarde {
  const s = composerSauvegarde(etatCourant(), le);
  dernierExport.ecrire(s.exporte_le);
  return s;
}

/** Importe une sauvegarde ; `null` si le fichier n'en est pas une. Rien n'est effacé sur l'appareil. */
export function importer(brut: unknown): BilanImport | null {
  const lu = lireSauvegarde(brut);
  if (!lu) return null;
  const avant = etatCourant();
  const { etat, bilan } = fusionnerSauvegarde(avant, lu);
  if (etat.retires !== avant.retires) journalRetires.ecrire(etat.retires);
  if (etat.journal !== avant.journal) journal.ecrire(etat.journal);
  if (etat.fiches !== avant.fiches) fichesPerso.ecrire(etat.fiches);
  if (etat.villes !== avant.villes) villes.ecrire(etat.villes);
  return bilan;
}

/**
 * Liaison avec la base en ligne (Firebase : connexion par e-mail et mot de passe, données dans Firestore).
 *
 * L'app reste « appareil d'abord » : tout se lit et s'écrit dans le stockage du téléphone, et ce module
 * recopie le journal, mes données personnelles (appréciations, impressions, règles, goûts) et les réglages
 * sous `users/{uid}/…` quand on est connecté. Hors ligne, Firestore
 * garde les écritures en attente et les envoie au retour du réseau.
 *
 * La bibliothèque Firebase n'est chargée que si `configFirebase` est renseigné.
 */
import type { FirebaseOptions } from "firebase/app";
import { journal, journalRetires } from "../etat/journal";
import { fichesPerso, type FichePerso } from "../etat/perso";
import { theme, villeCourante, villes } from "../etat/reglages";
import { creerStock } from "../etat/stock";
import { configFirebase } from "./config";
import {
  arbitrerReglages,
  fusionnerFiches,
  fusionnerJournal,
  lireFiche,
  lireFichePerso,
  lireReglages,
  type FicheJournal,
  type ReglagesEnLigne,
} from "./fusion";

export interface EtatNuage {
  /** « absent » : aucune base configurée ; « demarrage » : on ne sait pas encore si une session existe. */
  etat: "absent" | "demarrage" | "deconnecte" | "connecte";
  courriel: string | null;
  /** Une connexion est en cours. */
  enCours: boolean;
  erreur: string | null;
}

export const nuage = creerStock<EtatNuage>({
  etat: configFirebase ? "demarrage" : "absent",
  courriel: null,
  enCours: false,
  erreur: null,
});

/** Dernier moment où l'appareil et la base en ligne ont été constatés à jour l'un de l'autre. */
export const synchroLe = creerStock<string | null>(null, "olfacto.synchro.le");

/** Date de la dernière modification des réglages sur cet appareil (`null` : jamais touchés). */
const reglagesModifiesLe = creerStock<string | null>(null, "olfacto.reglages.modifieLe");

/**
 * Le compte avec lequel cet appareil a déjà rapproché ses réglages. À la toute première connexion,
 * ceux de la base l'emportent : un téléphone neuf ne doit pas écraser les villes favorites déjà en ligne.
 */
export const compteDesReglages = creerStock<string | null>(null, "olfacto.reglages.compte");

/**
 * Le compte avec lequel cet appareil a déjà rapproché mes données personnelles. Même prudence que pour les
 * réglages : à la première connexion, mes goûts et mes appréciations déjà en ligne l'emportent sur ceux
 * d'un appareil qui vient de démarrer.
 */
export const compteDesFiches = creerStock<string | null>(null, "olfacto.perso.compte");

/** Vrai pendant qu'on applique des données venues de la base : ces écritures-là ne repartent pas en ligne. */
let enReception = false;

function recevoir(appliquer: () => void): void {
  enReception = true;
  try {
    appliquer();
  } finally {
    enReception = false;
  }
}

// Toute modification locale des réglages est datée, connecté ou non : à la connexion, la plus récente l'emporte.
for (const stock of [villes, villeCourante, theme]) {
  stock.abonner(() => {
    if (!enReception) reglagesModifiesLe.ecrire(new Date().toISOString());
  });
}

type Outils = Awaited<ReturnType<typeof charger>>;

async function charger(config: FirebaseOptions) {
  const [{ initializeApp }, A, F] = await Promise.all([import("firebase/app"), import("firebase/auth"), import("firebase/firestore")]);
  const app = initializeApp(config);
  // Pas de `getAuth` : il charge un script Google pour les connexions par fenêtre, dont on ne se sert pas.
  const auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence] });
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  return { A, F, auth, db };
}

let outils: Promise<Outils> | null = null;
let arreter: (() => void) | null = null;

/** À appeler une fois au lancement de l'app. Sans configuration, ne fait rien. */
export function demarrerNuage(): void {
  if (!configFirebase || outils) return;
  outils = charger(configFirebase);
  outils.then(
    (o) => {
      o.A.onAuthStateChanged(o.auth, (compte) => {
        arreter?.();
        arreter = null;
        if (compte) {
          nuage.ecrire({ etat: "connecte", courriel: compte.email, enCours: false, erreur: null });
          arreter = suivre(o, compte.uid);
        } else {
          nuage.ecrire((avant) => ({ etat: "deconnecte", courriel: null, enCours: false, erreur: avant.erreur }));
        }
      });
    },
    () => {
      // Bibliothèque introuvable (hors ligne avant sa mise en cache) : on réessaiera au prochain lancement.
      outils = null;
      nuage.ecrire({ etat: "deconnecte", courriel: null, enCours: false, erreur: "Synchronisation indisponible pour l'instant." });
    },
  );
}

function codeDe(erreur: unknown): string {
  return typeof erreur === "object" && erreur !== null && "code" in erreur ? String((erreur as { code: unknown }).code) : "";
}

export function messageDeConnexion(code: string): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-email":
    case "auth/missing-password":
      return "E-mail ou mot de passe incorrect.";
    case "auth/too-many-requests":
      return "Trop d'essais. Réessaie dans quelques minutes.";
    case "auth/network-request-failed":
      return "Pas de réseau. Réessaie une fois connecté à Internet.";
    case "auth/user-disabled":
      return "Ce compte est désactivé.";
    case "auth/operation-not-allowed":
      return "La connexion par e-mail n'est pas activée dans Firebase.";
    default:
      return "Connexion impossible pour l'instant.";
  }
}

export async function seConnecter(courriel: string, motDePasse: string): Promise<void> {
  demarrerNuage();
  if (!outils) return;
  nuage.ecrire((avant) => ({ ...avant, enCours: true, erreur: null }));
  try {
    const o = await outils;
    await o.A.signInWithEmailAndPassword(o.auth, courriel.trim(), motDePasse);
  } catch (erreur) {
    nuage.ecrire((avant) => ({ ...avant, enCours: false, erreur: messageDeConnexion(codeDe(erreur)) }));
  }
}

/** Les données restent sur l'appareil : seule la liaison avec la base s'arrête. */
export async function seDeconnecter(): Promise<void> {
  if (!outils) return;
  const o = await outils;
  await o.A.signOut(o.auth);
}

function noterRefus(erreur: unknown): void {
  const refus = codeDe(erreur) === "permission-denied";
  nuage.ecrire((avant) => ({
    ...avant,
    erreur: refus ? "La base en ligne refuse l'accès : les règles Firestore sont à vérifier." : "La synchronisation a échoué. Elle reprendra toute seule.",
  }));
}

/** Suit le journal, mes données personnelles et les réglages du compte ; renvoie de quoi tout arrêter. Exportée pour les tests. */
export function suivre({ F, db }: Pick<Outils, "F" | "db">, uid: string): () => void {
  const colJournal = F.collection(db, "users", uid, "journal");
  const colPerso = F.collection(db, "users", uid, "perso");
  const docReglages = F.doc(db, "users", uid, "reglages", "app");

  // ——— Journal ———
  let enFace: FicheJournal[] = [];
  let journalRecu = false;

  const rapprocher = () => {
    if (!journalRecu) return;
    const r = fusionnerJournal(journal.lire(), journalRetires.lire(), enFace);
    if (r.change) {
      recevoir(() => {
        journalRetires.ecrire(r.retires);
        journal.ecrire(r.journal);
      });
    }
    for (const f of r.aEnvoyer) F.setDoc(F.doc(colJournal, f.id), f).catch(noterRefus);
  };

  const finJournal = F.onSnapshot(
    colJournal,
    { includeMetadataChanges: true },
    (instantane) => {
      enFace = instantane.docs.flatMap((d) => lireFiche(d.id, d.data()) ?? []);
      journalRecu = true;
      rapprocher();
      if (!instantane.metadata.fromCache && !instantane.metadata.hasPendingWrites) {
        synchroLe.ecrire(new Date().toISOString());
        nuage.ecrire((avant) => (avant.erreur ? { ...avant, erreur: null } : avant));
      }
    },
    noterRefus,
  );
  const finJournalLocal = journal.abonner(() => {
    if (!enReception) rapprocher();
  });

  // ——— Mes données personnelles : appréciations, impressions, règles, goûts ———
  let fichesEnFace: FichePerso[] = [];
  let fichesRecues = false;

  const rapprocherFiches = () => {
    if (!fichesRecues) return;
    const premiereFois = compteDesFiches.lire() !== uid;
    const r = fusionnerFiches(fichesPerso.lire(), fichesEnFace, premiereFois ? "distant" : "recent");
    if (premiereFois) compteDesFiches.ecrire(uid);
    if (r.change) recevoir(() => fichesPerso.ecrire(r.fiches));
    for (const f of r.aEnvoyer) F.setDoc(F.doc(colPerso, f.id), f).catch(noterRefus);
  };

  const finFiches = F.onSnapshot(
    colPerso,
    { includeMetadataChanges: true },
    (instantane) => {
      // Un cache encore vide ne dit rien de ce qui est en ligne : on attend la réponse de la base.
      if (instantane.metadata.fromCache && instantane.docs.length === 0 && compteDesFiches.lire() !== uid) return;
      fichesEnFace = instantane.docs.flatMap((d) => lireFichePerso(d.id, d.data()) ?? []);
      fichesRecues = true;
      rapprocherFiches();
    },
    noterRefus,
  );
  const finFichesLocales = fichesPerso.abonner(() => {
    if (!enReception) rapprocherFiches();
  });

  // ——— Réglages ———
  let reglagesRecus = false;

  const envoyerReglages = () => {
    const modifieLe = reglagesModifiesLe.lire();
    if (!reglagesRecus || !modifieLe) return;
    const r: ReglagesEnLigne = { villes: villes.lire(), villeCourante: villeCourante.lire(), theme: theme.lire(), modifieLe };
    F.setDoc(docReglages, r).catch(noterRefus);
  };

  const finReglages = F.onSnapshot(
    docReglages,
    { includeMetadataChanges: true },
    (instantane) => {
      // Notre propre écriture en route, ou un cache encore vide : on attend la réponse de la base.
      if (instantane.metadata.hasPendingWrites) return;
      if (!instantane.exists() && instantane.metadata.fromCache) return;
      reglagesRecus = true;
      const d = instantane.exists() ? lireReglages(instantane.data()) : null;
      const premiereFois = compteDesReglages.lire() !== uid;
      const decision = premiereFois && d ? "recevoir" : arbitrerReglages(reglagesModifiesLe.lire(), d);
      if (premiereFois) compteDesReglages.ecrire(uid);
      if (decision === "recevoir" && d) {
        recevoir(() => {
          villes.ecrire(d.villes);
          villeCourante.ecrire(d.villeCourante);
          theme.ecrire(d.theme);
          reglagesModifiesLe.ecrire(d.modifieLe);
        });
      } else if (decision === "envoyer") {
        envoyerReglages();
      }
    },
    noterRefus,
  );
  const finReglagesLocaux = reglagesModifiesLe.abonner(() => {
    if (!enReception) envoyerReglages();
  });

  return () => {
    finJournal();
    finJournalLocal();
    finFiches();
    finFichesLocales();
    finReglages();
    finReglagesLocaux();
  };
}

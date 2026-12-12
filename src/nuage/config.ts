import type { FirebaseOptions } from "firebase/app";

/**
 * Le bloc « firebaseConfig » donné par la console Firebase (Paramètres du projet → Tes applications → Web).
 * Il est fait pour être visible : ce qui protège les données, ce sont la connexion et les règles Firestore
 * (`firestore.rules`). Tant qu'il vaut `null`, l'app ne parle à aucune base et tout reste sur l'appareil.
 */
export const configFirebase: FirebaseOptions | null = null;

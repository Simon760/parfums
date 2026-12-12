import type { FirebaseOptions } from "firebase/app";

/**
 * Le bloc « firebaseConfig » donné par la console Firebase (Paramètres du projet → Tes applications → Web).
 * Il est fait pour être visible : ce qui protège les données, ce sont la connexion et les règles Firestore
 * (`firestore.rules`). S'il vaut `null`, l'app ne parle à aucune base et tout reste sur l'appareil.
 */
export const configFirebase: FirebaseOptions | null = {
  apiKey: "AIzaSyDNPCnIcUxd-uP81ECumJXcLLY_ZbZ_HbM",
  authDomain: "parfums-b8515.firebaseapp.com",
  projectId: "parfums-b8515",
  storageBucket: "parfums-b8515.firebasestorage.app",
  messagingSenderId: "36658132813",
  appId: "1:36658132813:web:b2a71f3af901da543fe904",
};

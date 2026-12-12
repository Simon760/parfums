/**
 * Mes photos de flacons (« Changer la photo ») : rangées sur le téléphone, dans IndexedDB,
 * rattachées au parfum par son `id`. Elles remplacent le visuel officiel à l'affichage
 * et ne quittent jamais l'appareil.
 */
import { creerStock } from "./stock";

const BASE = "olfacto";
const MAGASIN = "photos";
const COTE_MAX = 1400;

/** Adresse locale (blob:) de ma photo, par identifiant de parfum. */
export const photosPerso = creerStock<Record<string, string>>({});

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resoudre, rejeter) => {
    const demande = indexedDB.open(BASE, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
    demande.onsuccess = () => resoudre(demande.result);
    demande.onerror = () => rejeter(demande.error ?? new Error("IndexedDB indisponible"));
  });
}

function operation<T>(mode: IDBTransactionMode, faire: (magasin: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return ouvrir().then(
    (base) =>
      new Promise<T>((resoudre, rejeter) => {
        const transaction = base.transaction(MAGASIN, mode);
        const demande = faire(transaction.objectStore(MAGASIN));
        transaction.oncomplete = () => {
          base.close();
          resoudre(demande.result);
        };
        transaction.onerror = () => {
          base.close();
          rejeter(transaction.error ?? new Error("écriture impossible"));
        };
      }),
  );
}

async function charger(): Promise<void> {
  const cles = await operation("readonly", (m) => m.getAllKeys());
  const valeurs = await operation("readonly", (m) => m.getAll() as IDBRequest<Blob[]>);
  const adresses: Record<string, string> = {};
  cles.forEach((cle, i) => {
    const photo = valeurs[i];
    if (photo) adresses[String(cle)] = URL.createObjectURL(photo);
  });
  photosPerso.ecrire(adresses);
}

/** Réduit la photo (1400 px au plus) avant de la ranger : une photo d'iPhone pèse plusieurs Mo. */
async function reduire(fichier: Blob): Promise<Blob> {
  const image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  return new Promise((resoudre, rejeter) =>
    toile.toBlob((b) => (b ? resoudre(b) : rejeter(new Error("image illisible"))), "image/jpeg", 0.86),
  );
}

export async function changerPhoto(id: string, fichier: Blob): Promise<void> {
  const photo = await reduire(fichier);
  await operation("readwrite", (m) => m.put(photo, id));
  photosPerso.ecrire((avant) => {
    if (avant[id]) URL.revokeObjectURL(avant[id]);
    return { ...avant, [id]: URL.createObjectURL(photo) };
  });
}

export async function retirerPhoto(id: string): Promise<void> {
  await operation("readwrite", (m) => m.delete(id));
  photosPerso.ecrire((avant) => {
    const { [id]: ancienne, ...reste } = avant;
    if (ancienne) URL.revokeObjectURL(ancienne);
    return reste;
  });
}

if (typeof indexedDB !== "undefined") {
  void charger().catch(() => {
    // Navigation privée ou stockage refusé : l'app garde les visuels officiels.
  });
}

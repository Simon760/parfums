# Olfactothèque

Application personnelle (PWA installable sur iPhone) pour gérer une collection de parfums :
« Que porter ? » selon la météo et le moment, layering, journal de port.

Le cahier des charges est dans [`docs/brief.md`](docs/brief.md). La base est le fichier
[`data/olfactotheque_db.json`](data/olfactotheque_db.json) : c'est la seule source des fiches.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance l'app en local |
| `npm run valider` | Vérifie la base (schéma, identifiants, échelles, cohérences) |
| `npm test` | Tests des moteurs et de la validation |
| `npm run build` | Valide la base, vérifie les types, construit le site dans `dist/` |
| `npm run images` | Récupère les visuels des flacons, les détoure, écrit `images-manquantes.md` |
| `npm run icones` | Régénère les icônes de l'app |

## Organisation

- `data/` : la base. Elle n'est jamais modifiée par l'app.
- `src/domaine/` : schéma, contrôles, moteur de recommandation. Sans interface ni réseau.
- `src/ecrans/`, `src/ui/` : l'interface.
- `src/etat/` : ce qui est propre à l'usage (journal, villes, réglages, mes photos de flacons).
- `src/nuage/` : la liaison avec la base en ligne (connexion, synchronisation du journal et des réglages).
- `scripts/` : validation, photos, icônes.
- `tests/` : tests des moteurs.

## Photos des flacons

Trois origines, dans cet ordre de priorité à l'affichage :

1. **Ma photo**, prise dans l'app (fiche du parfum, appareil photo en haut à droite). Elle reste
   sur le téléphone (IndexedDB) et ne passe jamais par le dépôt.
2. **Le visuel officiel**, récupéré par `npm run images` depuis `image.page_reference`. Un packshot
   sur fond blanc est détouré (fond transparent) ; une photo d'ambiance est gardée plein cadre.
   Provenance et nature de chaque visuel : `src/domaine/visuels.json`.
3. **Un flacon dessiné**, dans la couleur de la famille, tant qu'il n'y a ni l'un ni l'autre.

Variantes de la commande :

- `npm run images -- <id> <id>` : seulement ces parfums ;
- `npm run images -- --depuis <id> <fichier> [adresse d'origine]` : une image enregistrée à la main,
  quand le site refuse le script. Elle est ensuite protégée :
  ni `--tout` ni la liste des visuels écartés ne la remplacent ou ne la retirent ;
- `npm run images -- --retraiter` : refaire le traitement depuis les originaux gardés dans `.cache/visuels` ;
- un visuel faux s'écarte dans `scripts/images-ecartees.json`.

Le détourage est plus net avec l'outil de segmentation, à installer à part parce qu'il est lourd :
`npm i --no-save @imgly/background-removal-node`. Sans lui, `scripts/detourage.ts` prend le relais.
`scripts/images-detourage.json` choisit la méthode pour un parfum : `"simple"` (détourage maison, quand
la segmentation abîme un socle ou un bouchon clair) ou `"force"` (détourer aussi une photo d'ambiance).

## Direction visuelle

Parfumerie de niche, le soir : fond presque noir et chaud, texte ivoire, ambre en accent ; thème clair
en option. Une seule police, Manrope, embarquée pour que l'app s'affiche hors ligne : noms et titres en
gras serré, grands chiffres fins (le brief demandait une serif pour les noms ; choix revu sur maquettes).
Chaque flacon flotte sur un halo dans la couleur de sa grande famille. Les jetons de couleur, les
surfaces de verre et les mouvements sont dans `src/app.css`.

## Mise en ligne

Chaque envoi sur la branche principale valide la base, lance les tests et publie le site
sur GitHub Pages (`.github/workflows/mise-en-ligne.yml`). Réglage à faire une fois :
Settings → Pages → Source : « GitHub Actions ».

## Synchronisation

Le brief demandait une app sans compte ni base serveur ; ce choix a été revu : le journal et les
réglages sont aussi recopiés dans Firestore (Firebase), pour les retrouver d'un appareil à l'autre.

- L'app reste « appareil d'abord » : tout se lit et s'écrit sur le téléphone, connecté ou non. Hors
  ligne, les changements attendent et partent au retour du réseau.
- Connexion par e-mail et mot de passe, depuis l'onglet Plus. Un seul compte, créé dans la console
  Firebase ; la création de compte depuis l'app est désactivée côté Firebase.
- Données sous `users/{uid}/journal/{id}` et `users/{uid}/reglages/app`. Les règles (`firestore.rules`,
  à coller dans la console) n'ouvrent à chaque compte que son propre dossier.
- Un port retiré laisse une trace (`supprime: true`) : c'est elle qui le retire sur les autres appareils.
- Réglages : les plus récents l'emportent ; à la première connexion d'un appareil, ceux de la base.
- Les photos de flacons prises dans l'app restent sur l'appareil.
- Aucune statistique d'usage : ni Analytics, ni script Google en dehors de la connexion et de Firestore.

Pour relier l'app : coller le bloc `firebaseConfig` de la console dans `src/nuage/config.ts`. Tant qu'il
vaut `null`, l'app ne contacte aucune base.

## Règles sur les données

- Rien n'est inventé : une donnée absente vaut `null` et s'affiche « non renseigné ».
- Un champ sourcé ne change pas sans nouvelle source.
- Les parfums s'ajoutent en modifiant la base, pas depuis l'app.

Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.

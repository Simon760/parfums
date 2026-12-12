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
  quand le site refuse le script ;
- `npm run images -- --retraiter` : refaire le traitement depuis les originaux gardés dans `.cache/visuels` ;
- un visuel faux s'écarte dans `scripts/images-ecartees.json`.

Le détourage est plus net avec l'outil de segmentation, à installer à part parce qu'il est lourd :
`npm i --no-save @imgly/background-removal-node`. Sans lui, `scripts/detourage.ts` prend le relais.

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

## Règles sur les données

- Rien n'est inventé : une donnée absente vaut `null` et s'affiche « non renseigné ».
- Un champ sourcé ne change pas sans nouvelle source.
- Les parfums s'ajoutent en modifiant la base, pas depuis l'app.

Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.

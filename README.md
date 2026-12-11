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
| `npm run images` | Récupère les visuels des flacons, écrit `images-manquantes.md` |
| `npm run icones` | Régénère les icônes de l'app |

## Organisation

- `data/` : la base. Elle n'est jamais modifiée par l'app.
- `src/domaine/` : schéma, contrôles, moteur de recommandation. Sans interface ni réseau.
- `src/ecrans/`, `src/ui/` : l'interface.
- `src/etat/` : ce qui est propre à l'usage (journal, villes, réglages).
- `scripts/` : validation, photos, icônes.
- `tests/` : tests des moteurs.

## Mise en ligne

Chaque envoi sur la branche principale valide la base, lance les tests et publie le site
sur GitHub Pages (`.github/workflows/mise-en-ligne.yml`). Réglage à faire une fois :
Settings → Pages → Source : « GitHub Actions ».

## Règles sur les données

- Rien n'est inventé : une donnée absente vaut `null` et s'affiche « non renseigné ».
- Un champ sourcé ne change pas sans nouvelle source.
- Les parfums s'ajoutent en modifiant la base, pas depuis l'app.

Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.

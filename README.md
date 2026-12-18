# Olfactothèque

Application personnelle (PWA installable sur iPhone) pour gérer une collection de parfums :
« Que porter ? » selon la météo et le moment, layering, journal de port.

Le cahier des charges est dans [`docs/brief.md`](docs/brief.md), les mises à jour 1.2 à 1.5 dans
[`docs/maj-1.2.md`](docs/maj-1.2.md), [`docs/maj-1.3.md`](docs/maj-1.3.md), [`docs/maj-1.4.md`](docs/maj-1.4.md)
et [`docs/maj-1.5.md`](docs/maj-1.5.md).
La base est le fichier [`data/olfactotheque_db.json`](data/olfactotheque_db.json) (version 1.5.0) : c'est la
seule source des fiches.
Le schéma et les procédures (ajouter un parfum, noter un retour peau…) sont dans [`CLAUDE.md`](CLAUDE.md).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance l'app en local |
| `npm run valider` | Vérifie la base (schéma, identifiants, échelles, cohérences) |
| `npm run maj -- <fichier>` | Applique un fichier de mise à jour à la base (`--essai` pour voir sans écrire, `--detail` pour les valeurs avant et après) |
| `npm test` | Tests des moteurs et de la validation |
| `npm run build` | Valide la base, vérifie les types, construit le site dans `dist/` |
| `npm run images` | Récupère les visuels des flacons, les détoure, écrit `images-manquantes.md` |
| `npm run icones` | Régénère les icônes de l'app |

## Organisation

- `data/` : la base, et dans `data/maj/` les fichiers de mise à jour appliqués. Elle n'est jamais modifiée par l'app.
- `src/domaine/` : schéma, contrôles, moteur de recommandation, priorité des notes, règles peau, filtres du
  vestiaire. Sans interface ni réseau.
- `src/ecrans/`, `src/ui/` : l'interface.
- `src/etat/` : ce qui est propre à l'usage (journal, appréciations, impressions sur ma peau, règles,
  goûts, villes, réglages, mes photos de flacons), et l'export / import.
- `src/nuage/` : la liaison avec la base en ligne (connexion, synchronisation).
- `scripts/` : validation, mise à jour de la base, photos, icônes.
- `tests/` : moteur, règles, filtres du vestiaire, données personnelles, synchronisation, validation.

## Le vestiaire (filtres, depuis la 1.5)

Trois lignes de puces qui s'additionnent : **Style** (Tous, Coup de cœur, puis les sept grandes familles),
**Saison** et **Intensité** (Léger, Modéré, Fort, Très fort). Entre les lignes, « et » ; dans une même ligne,
« ou ». Chaque puce éteinte affiche le nombre de parfums que j'obtiendrais en la touchant ; à 0, elle est
grisée. L'intensité est la puissance utilisée par le moteur : quand je note un parfum sur ma peau, il change
de case tout seul, et sa carte dit « · ma peau ». Mes filtres sont gardés sur le téléphone et retrouvés à
la prochaine ouverture.

## « Que porter ? » (moteur v4)

Le barème est dans la base (`regles_reco.score`), le code dans `src/domaine/reco.ts`. Seuls les flacons
que j'ai là où je suis sont proposés. Dans l'ordre : un parfum trop puissant pour l'occasion sort, puis
mes règles peau (une règle qui écarte sort le parfum, quel que soit son score), puis température,
vent et climat, occasion, moment, être senti, mes goûts, mon appréciation, layering, journal. Chaque
proposition détaille ses points derrière « Pourquoi ? ».

- **Être senti** (depuis la 1.3, à la place de l'ancien terme « puissance ») : un parfum qui projette
  gagne des points, un parfum qui reste près de la peau en perd, davantage dehors par temps froid ou par
  vent fort, moins par forte chaleur. À ne pas confondre avec `usage.climat.froid`, qui dit si l'odeur
  s'accorde avec le froid, pas si elle s'y fait sentir. Le poids se règle dans Plus → Mes goûts
  (Peu important, Important, Essentiel) ; chaque proposition porte le libellé « Se fait sentir » ou
  « Près de la peau ».
- **Le juste milieu selon l'occasion** (depuis la 1.4) : pour le sport, le bureau et le voyage, une table
  par puissance remplace ce calcul, sans météo ni priorité. Au sport, un parfum léger gagne 6 points, une
  puissance 3 en perd 8, une puissance 4 est écartée (« Trop puissant pour le sport », dans « À éviter
  aujourd'hui ») ; le corps chauffe (au moins 28 °C retenus), le moment ne compte pas, et l'écran ne
  montre que les parfums prévus pour le sport, ou « le moins gênant » s'il n'y en a aucun avec moi. Au
  bureau et en voyage, la puissance 3 est idéale et la 4 est de trop. Dosage : 1 spray au sport (2 pour
  un parfum très discret), 1 à 2 sprays au bureau et en voyage pour une puissance 4.
- **Mes flacons ici** (depuis la 1.4) : sur chaque fiche, « Où est ce flacon ? » (« Je l'ai avec moi »,
  « Resté à Dubaï », « Resté en France »). L'app déduit où je suis de la ville (Rouen → France, Dubaï →
  Dubaï), et je peux le changer. Au premier lancement, une liste à cocher : « Quels flacons as-tu avec
  toi en France ? ». Tant que je n'ai rien coché, tous les flacons restent proposables.

- **Vent** : trois niveaux (pas de vent, un peu, beaucoup), d'après le vent moyen et les rafales
  d'Open-Meteo. Un appui sur l'écran d'accueil remplace le niveau détecté pendant trois heures.
- **Notes de tenue et de sillage**, critère par critère : mon impression sur ma peau, sinon la note d'un
  site avec ses votes, sinon la note globale (synthèse d'avis, marquée « ≈ » avec sa confiance), sinon rien.
- **Mon ressenti du climat**, ville par ville : 25 °C à Dubaï ne se vivent pas comme 25 °C en France. Un
  décalage par ville (Dubaï part de 8 °C, les autres de 0) déplace les plages idéales et les bandes de
  goûts ; l'effet de la forte chaleur, le dosage et mes règles lisent toujours le vrai thermomètre.
- **Mes goûts** (Plus → Mes goûts) : huit familles, cinq bandes de température, de −2 à +2.
- **Mes règles** : le Journal demande « C'était comment ? » et propose une règle, jamais créée sans accord.
  « On ne me sentait pas » propose de retirer 15 points dans les conditions du jour (ou d'écarter le
  parfum), puis ouvre « Mon impression » pour noter la projection.

Sous les trois propositions, « Aussi compatibles » liste tous les autres parfums dont la fiche convient
au moment, à la température et à l'occasion choisie ; « Je porte autre chose » donne le reste de la
collection. Chacun s'inscrit au journal d'un geste, avec le moment, l'occasion et la place qu'il avait
au classement.

## Mes données

Tout ce que je saisis dans l'app (journal, appréciations, impressions, règles, goûts, ressenti du climat, endroit
où sont mes flacons, villes) passe
devant la valeur de la base, sans jamais la modifier. Plus → « Exporter mes données » en fait un seul
fichier ; « Importer un fichier » le relit sans rien effacer (pour une même fiche, la plus récente
l'emporte). Les photos des flacons n'y sont pas. Le bloc `pour_la_base` du fichier sert à reporter mes
règles, mes notes et mes goûts (grille, priorité « être senti ») dans la base (procédure `importer-verdicts`). Le bloc `bilan_des_ports` compte le
journal parfum par parfum, par moment et par occasion : c'est lui qui dit ce que je porte le plus
(procédure `bilan-des-ports`).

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

Le brief demandait une app sans compte ni base serveur ; ce choix a été revu : le journal, mes données
personnelles et les réglages sont aussi recopiés dans Firestore (Firebase), pour les retrouver d'un
appareil à l'autre.

- L'app reste « appareil d'abord » : tout se lit et s'écrit sur le téléphone, connecté ou non. Hors
  ligne, les changements attendent et partent au retour du réseau.
- Connexion par e-mail et mot de passe, depuis l'onglet Plus. Un seul compte, créé dans la console
  Firebase ; la création de compte depuis l'app est désactivée côté Firebase.
- Données sous `users/{uid}/journal/{id}`, `users/{uid}/perso/{id}` (appréciations, impressions, règles,
  goûts) et `users/{uid}/reglages/app`. Les règles (`firestore.rules`, à coller dans la console)
  n'ouvrent à chaque compte que son propre dossier.
- Un port ou une fiche retirés laissent une trace (`supprime: true`) : c'est elle qui les retire sur les
  autres appareils.
- Réglages : les plus récents l'emportent ; à la première connexion d'un appareil, ceux de la base.
- Les photos de flacons prises dans l'app restent sur l'appareil.
- Aucune statistique d'usage : ni Analytics, ni script Google en dehors de la connexion et de Firestore.

Pour relier l'app : coller le bloc `firebaseConfig` de la console dans `src/nuage/config.ts`. Tant qu'il
vaut `null`, l'app ne contacte aucune base.

## Règles sur les données

- Rien n'est inventé : une donnée absente vaut `null` et s'affiche « non renseigné ».
- Un champ sourcé ne change pas sans nouvelle source.
- Les parfums s'ajoutent en modifiant la base, pas depuis l'app.
- Une donnée saisie dans l'app n'est jamais écrasée, ni par une mise à jour de la base ni par un import.

Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.

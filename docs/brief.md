# Olfactothèque — brief de construction pour Claude Code

Tu vas construire avec moi **Olfactothèque** : une web app installable sur iPhone (PWA) qui gère ma collection de parfums.

L'idée : « Fragrantica, mais pour un seul vestiaire, le mien ». Pas de catalogue mondial, pas de recherche globale, pas de compte utilisateur. Seulement mes parfums (38 aujourd'hui), avec leurs photos, leurs notes, leur performance, mes retours sur ma peau, et deux outils que je veux vraiment réussis :

1. **Que porter ?** Je donne le pays, la ville, la température, éventuellement une occasion, et l'app me propose plusieurs parfums avec le pourquoi et le dosage.
2. **Layering.** Je touche un parfum, l'app me montre avec quoi le superposer, l'accord que ça donne, pourquoi ça marche et comment l'appliquer.

Lis ce brief en entier, lis `data/olfactotheque_db.json` en entier, puis réponds d'abord par un plan (voir section 13) avant d'écrire du code.

---

## 1. Qui s'en sert, et comment

- Je m'appelle Simon. Je vis entre **Dubaï** (chaleur, humidité, climatisation partout) et **Rouen** (froid humide, pluie, vent). La même collection doit servir dans les deux climats.
- J'utilise l'app sur **iPhone**, à une main, souvent une minute avant de sortir. Tout ce qui est important doit être atteignable en deux touches.
- Ma collection : 34 vaporisateurs et 4 huiles. 10 sont des dupes, que je remplace peu à peu par les originaux. J'achète d'abord un dupe pour tester, puis l'original si je l'aime.
- Je porte beaucoup de layering, notamment une huile d'oud sous un parfum vaporisé.
- **Mes retours sur ma peau priment sur les avis en ligne.** Si j'écris qu'un parfum est trop froid par 24 °C avec du vent, l'app doit en tenir compte, même si la fiche dit le contraire.
- Toute l'interface est en **français**, notes olfactives comprises.

---

## 2. Ce que je te fournis : `olfactotheque_db.json`

Place ce fichier dans `data/olfactotheque_db.json`. C'est **la source de vérité du catalogue**. Il a été construit par recherche en ligne, parfum par parfum, avec les sources.

Structure du fichier :

| Bloc | Contenu |
|---|---|
| `meta` | Version, date, méthode de collecte, parfums possédés mais hors base, parfums retirés. |
| `echelles` | Définition de toutes les valeurs fermées : puissance (1 à 4), niveau de preuve, fiabilité, climat, statut de recommandation, saisons, moments, occasions. |
| `parfums[]` | Une fiche par parfum (détail ci-dessous). |
| `layerings.regles` | Règles générales : ordre d'application, dosage, une seule huile, groupe « saturation Ambroxan ». |
| `layerings.combos[]` | Paires `base` + `dessus`, avec `accord_resultant`, `pourquoi`, `comment`, `quand`, `statut` (`valide`, `a_tester`, `a_eviter`). |
| `regles_reco` | Seuils météo, principes, **barème de score** du moteur de recommandation, règles de dosage et d'application. |
| `wishlist` | Priorités, envies, parfums en suspens, parfums écartés. |

Chaque fiche de `parfums[]` contient :

- **Identité** : `id` (stable, ne jamais le renommer), `nom`, `alias[]` (les autres noms que j'emploie, par exemple « Cayenne » pour Kayan), `marque`, `ligne`, `concentration`, `format` (`spray` ou `huile`), `contenance`, `annee` + `annee_note`, `parfumeurs[]` + `parfumeur_note`, `genre`, `pays_marque`, `famille`.
- **Olfaction** : `accords[]` (du plus dominant au moins dominant) + `accords_source`, `pyramide` (`structure` vaut `pyramide` ou `notes_cles` ; `tete`, `coeur`, `fond`, `notes_cles`, `source`, `variantes`), `description`, `proches[]`, `alerte_muscs`.
- **Performance** : `tenue` et `sillage` (note sur 10, nombre de votes, source), `tenue_heures`, `projection`, `puissance` (1 à 4), `niveau_preuve`, `commentaire`.
- **Usage** (recommandations, pas des faits sourcés) : `saisons`, `moments`, `occasions`, `temperature_ideale_c` (min, max), `climat` (chaleur, humidité, vent, froid : `favorable`, `neutre`, `defavorable`), `conseil_climat`, `dosage_sprays` (trois contextes), `zones`.
- **Perso** : `statut` (`original` ou `dupe`), bloc `dupe` (de quel parfum, référence fournisseur, remplacement prévu), `retour_peau[]` (mes phrases), `note`, `reco` (`normal`, `rare`, `en_pause`, `base_layering`), `favori`, `ajustements[]` (corrections du score tirées de mes retours : conditions `si`, `points`, `raison`), `ajoute`, `lieu_achat`.
- **Image** : `fichier` attendu, `type` (`packshot` ou `photo_perso`), `page_reference` (page où le visuel officiel est visible), `requete`.
- **Traçabilité** : `fiabilite` (`niveau`, `commentaire`, `a_verifier[]`), `sources[]`, `verifie_le`.

### Règles d'or sur les données

1. **N'invente rien.** Une information absente vaut `null` dans la base et s'affiche « non renseigné » dans l'app. Ne comble jamais un trou avec ce que tu crois savoir.
2. **Ne modifie pas un champ sourcé sans nouvelle source.** Si tu trouves mieux, ajoute la source et garde l'ancienne version dans le champ de note correspondant.
3. **Affiche d'où vient chaque chiffre.** Une note de tenue s'affiche avec son nombre de votes. Une puissance fondée sur une `estimation` porte une marque visible « à confirmer sur peau ».
4. **Distingue trois natures d'information** dans l'interface : les faits sourcés (notes, parfumeur, année), les recommandations (usage, layering) et mes retours peau. Trois traitements visuels différents.
5. Pour un **dupe**, la fiche décrit l'original. Affiche un badge « Dupe » et l'avertissement du champ `perso.dupe.avertissement`.

---

## 3. Cadre technique

- **PWA statique, mobile d'abord.** Aucune base de données serveur, aucun compte, aucune télémétrie. L'app doit s'ouvrir et fonctionner **hors ligne** une fois installée (catalogue, photos, moteur de recommandation, layering). Seule la météo automatique demande du réseau.
- **Pile suggérée** : Vite, React, TypeScript strict. Graphiques en SVG maison, pas de grosse bibliothèque. Si tu préfères une autre pile aussi légère, dis-le en une phrase et justifie.
- **Types et validation** : écris un schéma (par exemple avec zod) qui décrit exactement `olfactotheque_db.json`, déduis-en les types TypeScript, et fournis une commande `npm run valider` qui échoue si la base est invalide : `id` en double, `id` de layering inconnu, valeur hors échelle, plage de température inversée, puissance incohérente avec la règle de `echelles.puissance.regle`, URL qui ne commence pas par `https://`.
- **Deux couches de données, bien séparées** :
  - le **catalogue** (`olfactotheque_db.json`), versionné dans le dépôt, modifié uniquement via Claude Code ;
  - mes **données personnelles d'usage** (journal, notes, niveaux de flacon, essais de layering, photos perso, favoris, réglages), stockées sur le téléphone (IndexedDB), rattachées aux parfums par leur `id`.
- **Sauvegarde** : export et import de toutes mes données personnelles en un seul fichier JSON versionné, plus un rappel discret si je n'ai pas exporté depuis 30 jours.
- **iPhone** : manifeste, icônes, écran de lancement, `viewport-fit=cover` et zones sûres, barre d'onglets en bas, cibles tactiles d'au moins 44 px, pas de survol. Prévois une bannière « Nouvelle version disponible » quand le catalogue change.
- **Hébergement** : je veux une adresse que j'ouvre dans Safari, puis « Sur l'écran d'accueil ». Propose l'option statique gratuite la plus simple, compatible avec un dépôt privé, et dis-moi laquelle et pourquoi.
- **Qualité** : tests unitaires sur le moteur de recommandation et sur le moteur de layering (voir sections 6 et 7), contraste suffisant, respect du réglage « réduire les animations ».

---

## 4. Les photos

« Il faut les photos » : chaque parfum doit avoir son flacon.

1. Écris un script `npm run images` qui, pour chaque parfum dont `image.type` vaut `packshot`, ouvre `image.page_reference`, récupère le visuel principal du flacon, le recadre, le convertit en WebP (800 px de haut maximum) et l'enregistre à l'emplacement `image.fichier`.
2. **Regarde chaque image récupérée** et vérifie que c'est le bon flacon, la bonne concentration, la bonne édition. En cas de doute, ne la garde pas.
3. Si une page bloque le téléchargement ou si l'image est douteuse, laisse un visuel de remplacement élégant (silhouette de flacon dans la couleur de la famille, initiales de la marque) et liste le parfum dans un rapport `images-manquantes.md`.
4. Les **dupes** utilisent le visuel de l'original, avec le badge « Dupe ».
5. Les **huiles** (`photo_perso`) n'ont pas de visuel officiel : visuel de remplacement en attendant.
6. Dans l'app, sur chaque fiche : **« Changer la photo »** (appareil photo ou photothèque). Ma photo est stockée sur le téléphone et remplace le visuel officiel.

Les visuels appartiennent aux marques : c'est un usage strictement personnel. Dépôt privé, site non indexé (`noindex`), aucun partage public.

---

## 5. Écrans

Navigation par cinq onglets en bas : **Aujourd'hui · Vestiaire · Layering · Journal · Plus**.

### 5.1 Aujourd'hui (écran d'accueil)

- Un formulaire court : **pays**, **ville** (avec suggestions), **température** (saisie à la main, ou remplie par le bouton « Météo actuelle »), humidité et vent (remplis par la météo, modifiables), **moment** (jour, soir, nuit), **occasion** (facultative), et un interrupteur **« surtout dehors / surtout dedans »**.
- Raccourcis en un geste : mes villes favorites (Dubaï et Rouen préréglées, modifiables).
- Résultat : **trois propositions** (voir section 6), chacune avec photo, adéquation, deux ou trois raisons en clair, dosage pour ce contexte, zones d'application, et une **option layering** quand un combo s'y prête.
- En dessous : « Autres bonnes options » (trois ou quatre suivantes), puis **« À éviter aujourd'hui »** (deux parfums, avec la raison).
- Un bouton « Je porte celui-ci » qui crée l'entrée du journal avec la météo du moment.

### 5.2 Vestiaire

- Grille à deux colonnes, photos en grand, nom, marque, pastille de famille, badge « Dupe » si besoin.
- Recherche **dans ma collection uniquement** (nom, alias, marque, note, parfumeur), insensible aux accents et aux majuscules.
- Filtres combinables : famille, saison, moment, occasion, statut (original ou dupe), puissance, format, fiabilité.
- Tris : nom, dernier porté, le plus porté, puissance, année.
- Vues alternatives : par famille, par saison, « jamais porté depuis 30 jours ».

### 5.3 Fiche parfum

Dans cet ordre :

1. Photo, nom, marque, ligne, concentration, année, parfumeur, badges (dupe, favori, fiabilité).
2. **Pyramide** dessinée en trois étages (tête, cœur, fond). Si `structure` vaut `notes_cles`, affiche une seule rangée « Notes clés » et la phrase de `variantes`. Toucher une note ouvre l'explorateur de notes (5.7).
3. **Accords** en barres horizontales, dans l'ordre de la base, avec la source en petit.
4. **Description**.
5. **Performance** : deux jauges (tenue, sillage) avec le nombre de votes et la source, durée en heures si connue, puissance en quatre points, commentaire. Si la note est `null` : « pas de note communautaire », et le niveau de preuve en clair.
6. **Quand le porter** : saisons, moments, occasions, une réglette de température avec la plage idéale, les quatre facteurs climatiques en pictogrammes, le conseil climat, le dosage selon les trois contextes, les zones.
7. **Sur ma peau** : mes retours (base + ceux que j'ajoute dans l'app), ma note personnelle, mon niveau de flacon.
8. **Layering** : les combos de ce parfum, renvoi vers l'onglet Layering.
9. **Proches** et, pour un dupe, le bloc « original à acheter ».
10. **Sources** (liens) et **« À vérifier »** (liste `fiabilite.a_verifier`).

Si `alerte_muscs` vaut `true`, affiche une note discrète : « Parfum porté par les muscs : certaines personnes les perçoivent mal. À juger sur peau, et demander l'avis de quelqu'un. »

### 5.4 Layering (voir section 7)

### 5.5 Journal

- Une entrée : date, parfum (ou combo), lieu, météo enregistrée automatiquement, nombre de sprays, note sur 5, compteur de compliments, commentaire libre.
- Vue calendrier et vue liste.
- **Rotation** : les plus portés, les oubliés, répartition par famille et par saison, parfums jamais portés.
- Ces données alimentent le moteur (malus si porté dans les deux derniers jours, départage par « le moins récemment porté »).

### 5.6 Plus

- **Wishlist et manques** : la wishlist de la base, modifiable, et une carte des familles présentes et absentes de ma collection (aujourd'hui, il manque un iris).
- **Test de doublon** : je saisis un parfum que j'envisage (famille, accords, notes) et l'app le compare à ma collection **par famille et par rôle** (frais de jour, ambre de soirée, oud habillé…), pas en comptant des notes communes entre parfums de genres différents. Attention : avoir plusieurs parfums chauds (ambre, vanille, musc) n'est pas un doublon pour moi ; signale seulement les quasi-copies.
- **Dupes vers originaux** : la liste de mes dupes, l'original correspondant, le statut de remplacement, la priorité.
- **Valise** : je choisis une destination et des dates, l'app lit les prévisions et propose trois à cinq parfums à emporter qui couvrent le jour, le soir et une occasion habillée, avec les combos de layering possibles entre eux.
- **Calendrier** : pour Dubaï et pour Rouen, mois par mois, les parfums de saison, calculés avec le moteur à partir de **vraies normales climatiques** (récupère-les, ne les estime pas).
- **Réglages** : villes favorites, export et import, thème, à propos (version de la base, date, méthode).

### 5.7 Explorateur de notes

Toucher une note ou un accord, n'importe où dans l'app, ouvre la liste de mes parfums qui le contiennent, avec la position de la note (tête, cœur, fond). Utile pour répondre à « qu'est-ce que j'ai en oud ? ».

---

## 6. Moteur « Que porter ? »

Déterministe, explicable, testé. Pas d'appel à un modèle de langage à l'exécution.

### Entrées

`T` (°C), `humidite` (%), `vent` (km/h), `moment`, `occasion` (facultative), `dedans` (booléen), plus le journal.

**Météo automatique** : utilise un service gratuit et sans clé (Open-Meteo propose le géocodage, la météo actuelle et les prévisions ; vérifie sa documentation avant de coder). La saisie manuelle doit toujours rester possible et prioritaire.

### Calcul

Applique le barème de `regles_reco.score` tel quel. En pseudo-code :

```
exclure si perso.reco vaut "en_pause" ou "base_layering"

Te = dedans ? 0,85 × 22 + 0,15 × T : T          # température ressentie
score = 50

si min ≤ Te ≤ max :
    score += 30 + arrondi(10 × (1 − |Te − centre| / demi_plage))
sinon :
    score −= min(40, 4 × écart_en_degrés)

si non dedans :                                  # facteurs climatiques actifs
    si T ≥ 28           : score += valeur(climat.chaleur)
    si humidite ≥ 65    : score += valeur(climat.humidite)
    si vent ≥ 25        : score += valeur(climat.vent)
    si T < 12           : score += valeur(climat.froid)
    # favorable +8, neutre 0, defavorable −12

si occasion renseignée : +15 si elle est dans usage.occasions, sinon −10
si moment dans usage.moments : +10, et +5 si le parfum est réservé à ce moment
sinon : −15

si (dedans ou occasion = bureau) et puissance = 4 : −10
si non dedans et vent ≥ 25 et puissance = 1      : −8
si perso.reco = "rare"   : −10
si perso.favori          : +6
pour chaque entrée de perso.ajustements dont toutes les conditions "si" sont réunies : += points
si un combo "valide" existe pour ce parfum        : +5
si porté dans les 2 derniers jours               : −8
```

Départage des égalités, dans l'ordre : ma note personnelle, le moins récemment porté, la note de tenue, puis l'ordre alphabétique.

**Diversité** : les trois propositions couvrent au moins deux familles différentes.

**Mes retours passent avant tout.** La base contient déjà des `perso.ajustements` (exemple : D'Or Trésor perd 20 points dehors quand il y a du vent et qu'il fait 26 °C ou moins, parce que je le trouve alors trop « froid »). L'app doit pouvoir en créer d'autres, au même format, dans mes données personnelles : chaque fois que j'enregistre dans le journal une note de 1 ou 2 sur 5, elle me demande pourquoi (trop fort, trop faible, trop sucré, trop froid, pas adapté à la météo) et propose un ajustement pour des conditions proches. Je dois pouvoir voir, modifier et supprimer ces ajustements, et la raison s'affiche quand l'un d'eux joue.

### Sortie, pour chaque proposition

- Adéquation (score ramené à un pourcentage lisible).
- **Raisons en clair**, générées à partir des facteurs qui ont joué. Exemples de formulation : « 24 °C : au cœur de sa plage idéale (3 à 34 °C) », « Vent fort : ses bois y résistent », « Humidité élevée : son sucre risque de monter, 1 spray ».
- Dosage du bon contexte : `exterieur_chaud` si T ≥ 28 °C dehors, `froid` si T < 12 °C, sinon `doux_ou_climatise`.
- Zones, `conseil_climat`, et mon retour peau s'il concerne ce contexte.
- **Option layering** : le meilleur combo `valide` ou `a_tester` dont le partenaire est lui aussi adapté au contexte.

### Tests attendus (avec la base livrée et un journal vide)

| Scénario | Attendu |
|---|---|
| Dubaï, 40 °C, 60 %, vent 12, jour, quotidien, dehors | Afternoon Swim et Pacific Chill dans les trois ; aucun parfum de puissance 4 dans les cinq premiers. |
| Dubaï, 24 °C, 50 %, vent 28, jour, bureau, dehors | Bois Impérial premier ; D'Or Trésor absent des dix premiers (ajustement « vent »). |
| Dubaï, 24 °C, 50 %, vent 8, jour, bureau, dehors | D'Or Trésor dans les trois. |
| Dubaï, 41 °C, soir, soirée, dedans | Des parfums chauds redeviennent proposés (Safari Extreme, Oud Voyager dans les trois) ; Afternoon Swim dans le dernier tiers. |
| Rouen, 3 °C, 85 %, vent 20, soir, soirée, dehors | Les trois parmi Safari Extreme, Oud Royal, Grand Soir, Ambre Supermassive, Encens Cuivre, Babycat ; Afternoon Swim dernier ou presque. |
| N'importe quel scénario | Aucune huile proposée seule ; Arab Abaya jamais proposé (en pause). |

---

## 7. Moteur de layering

C'est l'écran sur lequel je veux que tu fasses preuve d'imagination.

### Parcours

1. Je touche un parfum (depuis l'onglet Layering, une fiche, ou une proposition du jour).
2. Il se place au centre. Autour, ses partenaires apparaissent, regroupés : **Validés par moi**, **À tester**, **Suggestions de l'app**, puis **À éviter**.
3. Je touche un partenaire : les deux flacons se rejoignent et une carte s'ouvre avec :
   - **l'accord obtenu** (`accord_resultant`), en gros ;
   - **pourquoi ça marche** (`pourquoi`), avec les notes qui font le pont mises en évidence dans les deux pyramides affichées côte à côte ;
   - **comment l'appliquer** (`comment`) en étapes numérotées : quoi en premier, combien, où, combien de temps attendre ;
   - **quand le porter** (`quand`) ;
   - trois boutons : « Je l'ai testé et j'aime », « Testé, bof », « Le porter aujourd'hui ».
4. Mon verdict est enregistré dans mes données personnelles. « J'aime » fait passer le combo en **validé** dans l'app. Je dois pouvoir exporter ces verdicts pour que tu mettes à jour la base (section 9).

### Suggestions de l'app

En plus des combos de la base, propose des paires calculées, clairement étiquetées « Suggestion automatique, à tester » :

- **Pont** : les deux parfums partagent une note ou un accord secondaire, mais n'ont pas la même famille.
- **Contraste utile** : un parfum sec ou boisé pour assécher un parfum sucré ; un « propre » pour alléger un fruité puissant.
- **Socle** : une huile d'oud ou d'ambre sous un parfum boisé, ambré, cuiré ou oud ; l'huile de musc blanc sous un parfum frais ou propre.

Les combos écrits dans la base priment toujours. Pour tes suggestions automatiques et pour le mode libre, applique `layerings.regles` et ces garde-fous :

- l'huile en premier, puis le plus dense, puis le plus léger ;
- **une seule huile** par layering ;
- demi-dose de chaque ; un seul spray pour un parfum de puissance 4 ;
- ne suggère pas de toi-même deux parfums de puissance 4 ensemble ;
- pas plus de deux parfums du groupe `saturation_ambroxan` ;
- ne suggère pas de toi-même une huile d'oud sous un parfum dont le premier accord est « frais » ou « agrumes » ;
- une paire marquée `a_eviter` n'est jamais suggérée, et sa raison s'affiche si je la compose moi-même.

### Mode libre

Je choisis moi-même deux parfums (trois au maximum, dont une huile) : l'app me dit si la base connaît ce combo, sinon elle applique les règles ci-dessus et me donne un avis argumenté, l'ordre d'application et le dosage.

### Tests attendus

- Huile d'oud Merauke + Bois Impérial s'affiche en « Validé ».
- Kirkè + Erba Pura s'affiche en « À éviter », avec sa raison.
- Deux huiles sélectionnées en mode libre : refus expliqué.
- Imagination + MYSLF + Bois Impérial en mode libre : alerte de saturation.

---

## 8. Direction visuelle

- Ambiance : **parfumerie de niche, le soir**. Fond très sombre et chaud, texte ivoire, un accent cuivre ou ambre. Thème clair en option.
- Les noms de parfums dans une belle serif ; le reste dans une sans-serif très lisible.
- Les flacons sont les héros : grandes photos, fonds en dégradé doux dans la couleur de la famille.
- Une couleur par grande famille (frais, boisé, floral, fruité, ambré, gourmand, oud), utilisée partout de la même façon : pastilles, barres d'accords, fonds.
- Animations courtes et utiles : la fusion des deux flacons dans le layering, le remplissage des jauges. Rien qui ralentisse.
- Soigne les états vides, les chargements et le mode hors ligne.

Propose-moi la palette et deux écrans (Aujourd'hui, Fiche parfum) avant de généraliser.

---

## 9. Ajouter ou modifier un parfum en te le demandant

Je ne veux pas de formulaire de saisie dans l'app : j'ajoute un parfum **en te le demandant ici, dans Claude Code**. Mets en place ce qu'il faut pour que ce soit fiable et toujours fait de la même manière :

- un fichier `CLAUDE.md` à la racine, qui résume ce projet, les règles d'or de la section 2, le schéma et les procédures ci-dessous ;
- des commandes personnalisées (ou des skills de projet, selon ce que ta version prend en charge) : `ajouter-parfum`, `retour-peau`, `remplacer-dupe`, `retirer-parfum`, `importer-verdicts`, `verifier-base`.

### Procédure `ajouter-parfum <nom, marque> [original | dupe] [ce que j'en dis]`

1. Vérifie qu'il n'est pas déjà dans la base (nom, `alias`, marque, variantes d'orthographe).
2. **Recherche en ligne, à partir de zéro.** Au minimum deux sources indépendantes : le site de la marque ou un revendeur agréé, et une base communautaire (Parfumo, Fragrantica). Relève le nom exact, la marque, la ligne, la concentration, l'année, le ou les parfumeurs, les notes, les accords, les notes de tenue et de sillage avec leur nombre de votes.
3. **Méfie-toi des homonymes et des versions** (eau de parfum, extrait, réédition). Vérifie que chaque page parle bien du même produit : année, concentration et notes doivent se recouper.
4. En cas de désaccord entre sources, retiens la version officielle ou majoritaire, et consigne l'autre dans `variantes`, `annee_note` ou `parfumeur_note`.
5. Ce qui reste introuvable vaut `null` et s'ajoute à `fiabilite.a_verifier`. **Aucune supposition.**
6. `puissance` : applique la règle de `echelles.puissance.regle`. Sans note de sillage, renseigne `niveau_preuve` honnêtement.
7. Rédige `description` en français, avec tes propres mots, et traduis toutes les notes en français.
8. Déduis le bloc `usage` du profil olfactif, en restant cohérent avec les parfums proches déjà dans la base.
9. `perso` : uniquement ce que je t'ai dit. Rien d'inventé sur mon ressenti.
10. Propose deux à quatre combos de layering `a_tester` avec ma collection, et les `a_eviter` évidents. Jamais `valide` sans mon retour.
11. Récupère la photo (section 4).
12. Lance `npm run valider` et les tests, mets à jour `meta` (nombre, date, version), puis **montre-moi un résumé** (fiche, sources, points à vérifier, combos proposés) **avant de valider le changement**.

### Autres procédures

- `retour-peau <parfum> <mon texte>` : ajoute ma phrase à `perso.retour_peau`, et ajuste `usage` ou `perso.reco` seulement si ce que je dis le justifie, en me montrant la différence.
- `remplacer-dupe <parfum>` : passe `perso.statut` à `original`, vide le bloc `dupe`, garde l'historique dans `perso.note`.
- `retirer-parfum <parfum>` : retire la fiche et ses combos, ajoute le nom à `meta.historique_retires`.
- `importer-verdicts <fichier exporté par l'app>` : reporte mes verdicts de layering et mes retours du journal dans la base, après m'avoir montré la liste.
- `verifier-base` : reprend les fiches dont `fiabilite.a_verifier` n'est pas vide ou dont `niveau_preuve` vaut `estimation`, refait la recherche, et me propose les corrections avec leurs sources.

---

## 10. Idées en plus

À proposer dans ton plan, pas à imposer. Dis-moi lesquelles tu retiens et pourquoi.

- **Humeurs**, en complément de l'occasion : « propre et discret », « frais et énergique », « chaleureux et cocon », « sombre et habillé », « solaire et fruité », déduites des accords et de la puissance.
- **Parfum du jour** dès l'ouverture, d'après la météo de ma dernière ville, sans rien saisir.
- **Comparateur** : deux parfums côte à côte (notes communes, différences, performance, usage).
- **Niveau des flacons** : une réglette par parfum, et une alerte quand un original que j'aime arrive à la fin.
- **Carte de ma collection** : où se situent mes parfums entre frais et chaud, discret et puissant ; les zones vides se voient tout de suite.
- **Carte à partager** : une image propre de mon parfum du jour ou d'un combo.
- **Mode boutique** : quand je sens un parfum en magasin, je note mon impression en dix secondes et il rejoint la wishlist.

---

## 11. Ce que je ne veux pas

- Pas de base mondiale, pas de recherche hors de ma collection, pas de comptes, pas de réseau social.
- Pas de statistiques d'usage envoyées où que ce soit.
- Pas de données inventées, pas de note « par défaut » présentée comme une vraie.
- Pas d'anglais dans l'interface.
- Pas de formulaire d'ajout de parfum dans l'app.
- Pas d'application native : une web app que j'installe depuis Safari.

---

## 12. Critères d'acceptation

- [ ] `npm run valider` passe sur la base livrée, et échoue sur une base volontairement cassée.
- [ ] Les 38 parfums s'affichent, chacun avec une photo vérifiée ou un visuel de remplacement, et la liste des photos manquantes existe.
- [ ] Chaque fiche montre pyramide ou notes clés, accords, performance avec votes et source, usage, mes retours, layerings, sources.
- [ ] Les tests des sections 6 et 7 passent.
- [ ] « Que porter ? » fonctionne en saisie manuelle hors ligne, et avec la météo automatique en ligne.
- [ ] Le layering fonctionne en parcours guidé et en mode libre, et mes verdicts sont enregistrés puis exportables.
- [ ] Le journal alimente la rotation et le moteur.
- [ ] Export puis import de mes données : rien n'est perdu.
- [ ] L'app s'installe sur l'écran d'accueil de l'iPhone, se lance en plein écran et fonctionne hors ligne.
- [ ] `ajouter-parfum` est documenté et tu l'as essayé une fois « à blanc » sur un parfum d'exemple, sans l'enregistrer.

---

## 13. Comment je veux qu'on travaille

1. **D'abord un plan, pas de code.** Après avoir lu ce brief et la base : ce que tu as compris, l'architecture, le modèle des données personnelles, la liste des écrans, les idées de la section 10 que tu retiens, et cinq questions au maximum si quelque chose bloque vraiment.
2. Ensuite, par étapes, en me montrant le résultat à chaque fois :
   1. socle : schéma, validation, types, navigation, thème ;
   2. Vestiaire et Fiche parfum, avec les photos ;
   3. « Que porter ? » et ses tests ;
   4. Layering et ses tests ;
   5. Journal, rotation, export et import ;
   6. onglet Plus ;
   7. `CLAUDE.md`, commandes, mise en ligne, installation sur l'iPhone.
3. À chaque étape : lance la validation et les tests, puis dis-moi en trois lignes ce qui marche, ce qui reste à faire, et ce que tu as dû décider seul.
4. Si une donnée de la base te paraît fausse, **ne la corrige pas en silence** : signale-la avec la source qui te fait douter.

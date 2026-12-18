# Olfactothèque

Web app installable sur iPhone (PWA) qui gère la collection de parfums de Simon : « Que porter ? »
selon la météo et le moment, layering, journal de port. Usage strictement personnel.

- Cahier des charges : [`docs/brief.md`](docs/brief.md). Mises à jour : [`docs/maj-1.2.md`](docs/maj-1.2.md)
  (notes, règles peau, goûts), [`docs/maj-1.3.md`](docs/maj-1.3.md) (critère « être senti »),
  [`docs/maj-1.4.md`](docs/maj-1.4.md) (juste milieu selon l'occasion, « mes flacons ici », moteur v4) et
  [`docs/maj-1.5.md`](docs/maj-1.5.md) (filtres du vestiaire : style, saison, intensité).
- Le catalogue est le fichier [`data/olfactotheque_db.json`](data/olfactotheque_db.json) : seule source des fiches.
- Tout se dit en français, dans l'interface comme dans les échanges avec Simon (tutoiement).

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Lance l'app en local |
| `npm run valider` | Vérifie la base : schéma, identifiants, échelles, cohérences |
| `npm run maj -- <fichier>` | Applique un fichier de mise à jour à la base (voir plus bas) |
| `npm test` | Tests du moteur, des règles, de la synchronisation, de la validation |
| `npm run build` | Valide la base, vérifie les types, construit le site |
| `npm run images` | Récupère et détoure les visuels des flacons |

Après tout changement de la base : `npm run valider`, puis `npm test`.

## Règles d'or sur les données

1. **Ne rien inventer.** Une information absente vaut `null` dans la base et s'affiche « non renseigné ».
   Jamais de note « par défaut » présentée comme une vraie.
2. **Ne pas modifier un champ sourcé sans nouvelle source.** Si on trouve mieux : ajouter la source et
   garder l'ancienne version dans le champ de note correspondant (`variantes`, `annee_note`, `parfumeur_note`).
3. **Afficher d'où vient chaque chiffre** : une note de site avec ses votes, une note globale avec son
   nombre d'avis et sa confiance, une note de Simon avec « sur ma peau ».
4. **Trois natures d'information, trois traitements visuels** : faits sourcés, recommandations
   (usage, layering), retours peau de Simon.
5. Pour un **dupe**, la fiche décrit l'original, avec le badge « Dupe » et `perso.dupe.avertissement`.
6. Une donnée de la base qui paraît fausse **ne se corrige pas en silence** : la signaler à Simon avec
   la source qui fait douter.
7. **Ne jamais écraser une donnée que Simon a saisie dans l'app.**

Ce que Simon ne veut pas : base mondiale, comptes multiples, réseau social, statistiques d'usage envoyées
où que ce soit, anglais dans l'interface, formulaire d'ajout de parfum dans l'app, application native.

## Deux endroits pour les données

| Où | Quoi | Qui écrit |
| --- | --- | --- |
| `data/olfactotheque_db.json` (dépôt) | Le catalogue : fiches, layerings, barème, goûts de départ | Claude Code, à la demande de Simon, par les procédures ci-dessous |
| Le téléphone (`localStorage`, clés `olfacto.*`), recopié dans Firestore sous `users/{uid}/…` | Journal, appréciations, impressions sur sa peau, règles acceptées, grille de goûts, priorité « être senti », ressenti du climat de chaque ville, où est chaque flacon et où il est lui-même, villes, thème | Simon, dans l'app |

L'app ne modifie jamais la base. Partout, ce que Simon a saisi dans l'app passe devant la valeur de la
base : son appréciation, ses notes, ses règles (elles s'ajoutent à celles de la base), sa grille de goûts, sa
priorité « être senti ».
Les photos prises dans l'app restent sur le téléphone (IndexedDB). Les filtres du vestiaire aussi
(`olfacto.vestiaire.filtres`) : c'est un réglage d'écran, ni synchronisé, ni exporté.

## Organisation du code

- `src/domaine/` : schéma (`schema.ts`, `listes.ts`), contrôles croisés (`controles.ts`), moteur
  (`reco.ts`), priorité des notes (`notes.ts`), règles peau en clair (`regles.ts`), détail des points
  (`explication.ts`), flacons disponibles (`flacons.ts`), filtres du vestiaire (`filtres.ts`). Sans
  interface ni réseau.
- `src/etat/` : données d'usage. `perso.ts` (appréciations, impressions, règles, goûts et « être senti », ressenti du climat, flacons), `journal.ts`,
  `reglages.ts` (villes, météo, vent choisi), `vestiaire.ts` (les filtres gardés sur le téléphone),
  `sauvegarde.ts` (export et import).
- `src/nuage/` : connexion et synchronisation Firestore (`fusion.ts` : la version la plus récente l'emporte).
- `src/ecrans/`, `src/ui/` : l'interface.
- `scripts/` : `valider.ts`, `maj.ts` + `maj-format.ts`, photos, icônes.
- `tests/` : un fichier par sujet. Les résultats attendus sont lus dans
  `data/maj/olfactotheque_maj_v1.5.json` :
  - `tests_moteur` (les mêmes qu'en 1.4, le moteur n'a pas changé) : vingt-huit scénarios (classement
    complet et scores, écartés trop puissants, `a_afficher`, `aucun_parfum_prevu`), les points « être
    senti » par puissance, le cas de Rouen aux trois niveaux de priorité, et `flacons_disponibles` (dix
    flacons d'exemple) ;
  - `tests_filtres` (`tests/filtres.test.ts`) : douze scénarios de filtres du vestiaire et les compteurs
    des puces dans deux états.

Les types TypeScript sont déduits du schéma zod : ne jamais les écrire à la main. Les objets sont
stricts : une clé inconnue dans la base fait échouer `npm run valider`.

## Schéma de la base (version 1.5.0)

Blocs de premier niveau : `meta`, `echelles`, `preferences`, `parfums[]`, `layerings`, `regles_reco`, `wishlist`.

| Bloc | Contenu |
| --- | --- |
| `meta` | `titre`, `version`, `date`, `langue`, `nombre_de_parfums`, `methode[]`, `hors_base[]`, `historique_retires[]`, et un journal par version (`changements_v1_2`…). |
| `echelles` | Définition des valeurs fermées : `puissance`, `niveau_preuve`, `fiabilite`, `climat`, `reco`, `saisons`, `moments`, `occasions`, depuis la 1.2 `note_globale`, `appreciation`, `regles_peau`, `impression_peau`, depuis la 1.3 `etre_senti`, et depuis la 1.5 `filtres_vestiaire` (`principe`, `ordre_des_lignes`, `lignes` : `style`, `saison`, `intensite` avec leurs libellés, `compteurs`, `memorisation`). |
| `preferences` | Les goûts de Simon : `familles_de_gout` (8 familles, chacune avec ses accords), `accords_ignores`, `bandes` (5 bandes de température), `grille` (famille × bande, de −2 à +2), `modificateurs[]` (ajustements de contexte : `si`, `deltas`, `origine`, `actif`), `calcul`, et depuis la 1.3 `etre_senti` (`niveau` : `peu_important`, `important` ou `essentiel` ; `coefficients` : 0, 0,5 et 1 ; `origine`). |
| `layerings` | `regles` (ordre, dosage, une huile, saturation Ambroxan) et `combos[]` (`base`, `dessus`, `accord_resultant`, `pourquoi`, `comment`, `quand`, `statut` : `valide`, `a_tester`, `a_eviter`). |
| `regles_reco` | Moteur v4 : `version_moteur: 4`, `bandes_temperature_c`, `seuils` (dont `vent` et, depuis la 1.4, `temperature_ressentie_min_sport_c`), `principes`, `score` (le barème ; `score.etre_senti` remplace `score.puissance` et porte depuis la 1.4 `par_occasion`, `exclusion_raison`, `dosage_par_occasion` ; `score.occasion.strictes` et `ne_correspond_pas_par_occasion` ; `score.moment.ignore_pour_occasions`), `garde_fous`, `dosage`, `application`. |
| `wishlist` | Priorités, envies, en suspens, écartés. |

Chaque fiche de `parfums[]` :

- **Identité** : `id` (stable, ne jamais le renommer), `nom`, `alias[]`, `marque`, `ligne`, `concentration`,
  `format` (`spray` ou `huile`), `contenance`, `annee` + `annee_note`, `parfumeurs[]` + `parfumeur_note`,
  `genre`, `pays_marque`, `famille`.
- **Olfaction** : `accords[]` (du plus dominant au moins dominant) + `accords_source`, `pyramide`
  (`structure`, `tete`, `coeur`, `fond`, `notes_cles`, `source`, `variantes`), `description`, `proches[]`, `alerte_muscs`.
- **Performance** : `tenue` et `sillage` (note d'un site : `note_sur_10`, `votes`, `source`, ou `null`),
  `tenue_heures`, `projection`, `puissance` (1 à 4), `niveau_preuve`, `commentaire`, et
  **`note_globale`** : `null`, ou `tenue_sur_10`, `sillage_sur_10` (par demi-point), `confiance`
  (`moyenne` ou `faible`), `avis_pris_en_compte`, `resume`, `sources[]`, `calculee_le`.
  Une fiche avec une note globale porte `niveau_preuve: "synthese_avis"`, et inversement.
- **Usage** (recommandations) : `saisons`, `moments`, `occasions`, `temperature_ideale_c`, `climat`
  (`chaleur`, `humidite`, `vent`, `froid`), `conseil_climat`, `dosage_sprays` (trois contextes), `zones`.
- **Perso** : `statut` (`original` ou `dupe`), `dupe`, `ajoute`, `lieu_achat`, `retour_peau[]` (les phrases
  de Simon, mot pour mot), `note`, `reco` (`normal`, `en_pause`, `base_layering`), et depuis la 1.2 :
  - `appreciation` : sa note de 1 à 5, ou `null`, avec `appreciation_source` ;
  - `regles_peau[]` : voir ci-dessous ;
  - `impression_peau` : `null`, ou `tenue_sur_10`, `sillage_sur_10`, `projection_sur_10` (chacune peut
    rester `null`), `commentaire`, `notee_le`, `ville`, `temperature_c`.
  - `favori`, `ajustements` et la valeur `rare` de `reco` n'existent plus.
- **Image** : `fichier`, `type`, `page_reference`, `requete`.
- **Traçabilité** : `fiabilite` (`niveau`, `commentaire`, `a_verifier[]`), `sources[]`, `verifie_le`.

### Règle peau (`perso.regles_peau[]`)

```json
{ "si": { "vent_min": "sensible", "temperature_max_c": 26 },
  "effet": "ecarter",
  "raison": "Retour peau : paraît trop « froid » par 24 °C avec du vent." }
```

(La règle de D'Or Trésor, telle qu'elle est dans la base.)

- `si` : conditions, toutes facultatives et cumulées : `dehors` (vrai ou faux), `vent_min` (`sensible`
  ou `fort`), `temperature_min_c`, `temperature_max_c` (température **extérieure**, pas la ressentie),
  `humidite_min_pct`, `moment[]`, `occasion[]`. Un `si` vide s'applique partout.
- `effet` : `ecarter` (le parfum sort des propositions et s'affiche dans « À éviter aujourd'hui » avec
  la raison), `malus` (avec `points`, entier négatif), `dosage` (avec `dosage`, le texte qui remplace le
  dosage conseillé).
- `raison` : la phrase affichée. Elle dit d'où vient la règle.

### Priorité des notes de tenue et de sillage

Critère par critère, partout dans l'app : 1. l'impression de Simon (« sur ma peau ») ; 2. la note d'un
site, avec ses votes ; 3. la note globale (« ≈ », « synthèse de N avis », confiance) ; 4. rien
(« Aucun avis trouvé »). Une note globale ne doit jamais ressembler à la note officielle d'un site.
La puissance utilisée par le moteur est recalculée d'après la moyenne de son sillage et de sa projection.

## Moteur « Que porter ? » (v4)

Déterministe, sans appel à un modèle. Le barème est dans `regles_reco.score`, le code dans
`src/domaine/reco.ts`, la référence dans `docs/maj-1.4.md` (§5, le moteur complet), `docs/maj-1.2.md` (§5)
et, pour « être senti », `docs/maj-1.3.md` (§3). Seuls les flacons que Simon a là où il est sont évalués
(paramètre `disponibles` de `recommander`). Dans l'ordre : trop puissant pour l'occasion (le parfum sort),
règles peau (une règle `ecarter` qui s'applique sort le parfum), température, climat (dehors seulement ;
le vent a trois niveaux, `calme`, `sensible`, `fort`, d'après le vent moyen et les rafales), occasion,
moment, être senti, goûts (jusqu'à ±15), appréciation (de −12 à +12), layering, journal. Chaque
proposition détaille ses points derrière « Pourquoi ? ». Toute modification du barème passe par la base,
et les vingt-huit scénarios de `tests/reco.test.ts` doivent rester verts.

### Être senti (depuis la 1.3)

Simon : « Ce que je veux dans un parfum : sentir bon, le sentir moi-même, et être senti. Dehors comme à
l'intérieur. » Le terme `etre_senti` remplace l'ancien terme « puissance » (`pointsEtreSenti` dans `reco.ts`).

- **Deux choses à ne pas confondre** : `usage.climat.froid` dit si l'*odeur* s'accorde avec le froid ;
  « être senti » dit si le parfum *se sent* dans le froid (sa projection).
- **Points** : la table `regles_reco.score.etre_senti` du lieu (`dehors` ou `dedans`) pour la puissance
  utilisée ; dehors, × 0,5 à partir de `seuils.chaleur_c` (la chaleur fait déjà diffuser), sinon × 1,5 sous
  `seuils.froid_c` ou par vent fort ; puis × le coefficient de la priorité ; arrondi au plus proche, demis
  vers le haut. C'est le vrai thermomètre qui joue, pas le ressenti du climat de la ville.
- **Priorité** : `peu_important` (0), `important` (0,5) ou `essentiel` (1). Celle de la base
  (`preferences.etre_senti.niveau`) vaut tant que Simon n'a pas réglé la sienne dans Plus → Mes goûts
  (`etreSenti` sur sa fiche de goûts, donnée personnelle synchronisée et exportée).
- **Puissance utilisée** : son impression (moyenne de son sillage et de sa projection) si elle existe,
  sinon `performance.puissance`. Chaque proposition la dit : « Se fait sentir » (3 ou 4) ou « Près de la
  peau » (1 ou 2), en couleur d'accent quand elle vient de sa peau.
- **Pour le sport, le bureau et le voyage**, ce calcul général est remplacé par le juste milieu (ci-dessous).
- **Dans le Journal**, « On ne me sentait pas » propose une règle `malus` de 15 points dans les conditions
  du jour (le lieu ; dehors, cette température ou moins, et le vent s'il était fort), ou d'écarter le
  parfum, puis ouvre « Mon impression » pour noter la projection.

### Le juste milieu selon l'occasion (depuis la 1.4)

Simon : « L'app me propose Musc Nurāsana ou Liquid Brun pour aller au sport. Ils projettent, d'accord,
mais en salle de sport il y a une limite : il faut un juste milieu. »

- **Trois tables** dans `regles_reco.score.etre_senti.par_occasion`, par puissance utilisée (1 à 4) :
  sport +6, +6, −8, écarté ; bureau −6, +2, +4, −8 ; voyage −4, +2, +4, −8. Pour ces occasions la table
  remplace le calcul général : ni facteur météo, ni priorité « être senti » (`justeMilieu`,
  `pointsEtreSenti` dans `reco.ts`). Pour toute autre occasion, ou sans occasion, rien ne change.
- **`null` dans une table écarte le parfum** avant même les règles peau : il n'est pas proposé et
  s'affiche dans « À éviter aujourd'hui » avec `exclusion_raison` (« Trop puissant pour le sport. »).
  `Ecarte.type` vaut `trop_puissant` (ou `regle_peau`). C'est la puissance utilisée qui décide : une
  impression de Simon peut faire rentrer ou sortir un parfum.
- **Au sport** (`sport-plage`) : la température ressentie retenue est d'au moins
  `seuils.temperature_ressentie_min_sport_c` (28 °C, le corps chauffe) pour la plage idéale et la bande
  de goûts, après le décalage de la ville ; les facteurs climat gardent le vrai thermomètre. Le moment
  ne compte pas (`score.moment.ignore_pour_occasions`). Un parfum pas prévu pour le sport perd 20 points
  au lieu de 10 (`score.occasion.ne_correspond_pas_par_occasion`).
- **Occasion stricte** (`score.occasion.strictes` : le sport) : l'écran ne montre que les parfums prévus
  pour elle (`usage.occasions`). S'il n'y en a aucun parmi les flacons disponibles, il montre le meilleur
  seul avec « Aucun parfum prévu pour le sport avec toi : voici le moins gênant » (`Resultat.aucunPrevu`).
  `Resultat.troisPremiers` garde le top 3 de la référence, `Resultat.propositions` ce qui s'affiche.
- **Dosage** (`dosageSelonOccasion`) : au sport, 1 spray (2 pour une puissance 1) ; au bureau et en
  voyage, 1 à 2 sprays pour une puissance 4. Une règle de dosage de Simon passe devant.

### Mes flacons ici (depuis la 1.4)

Simon : « L'app me propose des parfums restés à Dubaï alors que je suis à Rouen. » Rien de ceci n'est
dans la base : ce sont des données personnelles (fiches `flacon-<parfum>` et `endroit-<ville>` de
`olfacto.perso`), synchronisées et exportées comme les autres, jamais reportées par `importer-verdicts`.

- **Où est ce flacon ?** Sur chaque fiche (`OuEstCeFlacon`, `src/ui/Flacons.tsx`) : le bouton rapide
  « Je l'ai avec moi » (`avec_moi` : il le suit, proposé partout), ou « Resté à Dubaï » (`dubai`),
  « Resté en France » (`france`). Toucher le choix en cours l'efface.
- **Où je suis** : déduit de la ville choisie (`endroitDeLaVille` : France → `france`, Émirats →
  `dubai`, autre pays → `ailleurs`, où seuls les flacons « avec moi » sont là). Simon peut le changer,
  ville par ville, dans « Mes flacons ici » (Aujourd'hui, ou Plus).
- **Disponible** (`estDisponible`, `flaconsDisponibles` dans `src/domaine/flacons.ts`) : le flacon est
  resté là où il est, ou il est « avec moi », ou Simon n'a rien dit de lui. Tant qu'aucun flacon n'est
  situé, `disponibles` vaut `null` et toute la collection reste proposable.
- **La liste à cocher** (`FeuilleFlacons`) : « Quels flacons as-tu avec toi en France ? », posée d'elle-même
  au premier lancement après la 1.4 (une fois par appareil, `olfacto.flacons.question`, et jamais si un
  flacon est déjà situé). En France ou ailleurs, un flacon coché devient « avec moi » et un flacon non
  coché « à Dubaï » ; à Dubaï, coché « à Dubaï » et non coché « en France ». Rien de coché : rien n'est
  enregistré. Seuls les flacons dont l'état change sont réécrits (`changementsDeLaListe`).
- Un flacon qui n'est pas là n'est ni proposé ni « à éviter », et n'est pas offert comme partenaire de
  layering. Il reste dans le Vestiaire (« Resté à Dubaï », filtre « Mes flacons ») et dans « Je porte
  autre chose », pour que le journal puisse dire la vérité.

### Ce que l'écran « Aujourd'hui » montre

1. **Mes trois parfums** : les mieux classés, sur au moins deux familles. Pour le sport, seulement ceux
   qui sont prévus pour le sport (il peut donc y en avoir moins de trois, ou « le moins gênant » seul).
2. **Aussi compatibles** : *tous* les autres parfums dont la fiche coche le moment, la plage de
   température (avec le ressenti du lieu) et, si Simon en a choisi une, l'occasion. C'est un oui ou un
   non lu sur la fiche (`Proposition.compatible`), pas un seuil de points. Chacun a son bouton
   « Je le porte ».
3. **Je porte autre chose** : le reste de la collection (moins adaptés, écartés par une règle, huiles,
   en pause, bases de layering), pour que le journal retienne ce qu'il porte vraiment.
4. **À éviter aujourd'hui** : les écartés par une règle d'abord, puis les trop puissants pour l'occasion,
   puis les deux plus mal classés.

Les quatre listes ne portent que sur les flacons disponibles là où est Simon.

### Le journal : ce que Simon porte, à quel moment, pour quelle occasion

Chaque port (`EntreeJournal`, `src/etat/journal.ts`) garde le parfum, la date, la ville, la météo, le
moment, dehors ou dedans, l'occasion, et `proposition` : ce que le moteur en disait à cet instant
(`rang`, `sur`, `adequation`, `liste` : `trois`, `compatibles` ou `reste` ; `null` s'il était hors
classement ; absent sur les entrées plus anciennes). Si aucune occasion n'est choisie en haut de page,
l'app la demande d'un geste après « Je le porte » (facultatif) ; elle se précise ou se change dans le
Journal. Rien de tout cela ne modifie le classement : c'est de l'observation.

### Mon ressenti du climat, ville par ville

25 °C à Dubaï ne se vivent pas comme 25 °C en France (Simon : « ici à Dubaï, il fait frais avec 25
degrés », « Afternoon Swim, je le porte que quand il fait plus de 32 ici »). Chaque ville porte donc un
**décalage** en degrés, réglé par Simon dans l'app (Aujourd'hui → « Régler mon ressenti », ou Plus →
Mes goûts → « Selon la ville »). Dubaï part de 8 (ses deux phrases donnent ce chiffre), toute autre
ville de 0 : `DECALAGES_DE_DEPART` dans `src/etat/perso.ts`.

- Le moteur retire le décalage à la température **du dehors** avant de la comparer à
  `usage.temperature_ideale_c` et de choisir la bande de goûts (`temperatureDeReference` dans `reco.ts`).
  Dedans, c'est la température de la pièce qui compte : elle ne bouge presque pas.
- Ce qui tient au parfum lui-même lit toujours le vrai thermomètre : les facteurs « chaleur » et
  « froid », le dosage, les conditions `si` des règles peau et des ajustements de goûts.
- L'interface parle en degrés du lieu : « 24 °C : 8° sous sa plage (à partir de 32 °C ici) ».
- Les plages de la base ne changent pas : elles restent écrites pour un climat tempéré. Avec un
  décalage de 0, le moteur est exactement celui de la référence (c'est l'hypothèse des vingt-huit scénarios).
- Le décalage est une donnée personnelle (fiche `climat-<ville>`), synchronisée et exportée comme les autres.

## Le vestiaire : trois lignes de filtres (depuis la 1.5)

Simon : « Je veux en dessous une deuxième ligne pour les saisons, une troisième pour l'intensité, et
pouvoir additionner tous ces filtres. Exemple : Coup de cœur + Hiver + Très fort. » La règle est dans
`src/domaine/filtres.ts` (portage de la référence de `docs/maj-1.5.md`, §4), l'écran dans
`src/ecrans/Vestiaire.tsx`, les libellés dans `echelles.filtres_vestiaire`.

- **Trois lignes** : Style (« Tous », « Coup de cœur », puis les sept grandes familles de `familles.ts`),
  Saison (`usage.saisons`), Intensité (« Léger », « Modéré », « Fort », « Très fort »). Le nom de la ligne
  reste à gauche, les puces défilent sur une seule ligne.
- **Entre les lignes « et », dans une ligne « ou ».** Une ligne sans choix ne filtre rien. Coup de cœur
  (appréciation de 5, celle de l'app devant celle de la base) s'ajoute aux familles en « et ».
- **La règle des familles** (`styleOk`) est celle d'avant la 1.5 : chaque parfum est rangé dans une seule
  grande famille (`GROUPE_PAR_PARFUM`). Elle acceptait un seul choix ; elle en accepte plusieurs.
- **Intensité** : la puissance utilisée par le moteur (`projectionUtilisee` dans `notes.ts`, la fonction
  même que `reco.ts` appelle). Quand Simon note un parfum sur sa peau, il change de case tout seul ; la
  carte dit alors « Très fort · ma peau ».
- **« Tous » / « Toutes »** est allumé quand rien n'est choisi dans sa ligne, et ne vide que sa ligne.
  Toucher une puce allumée l'éteint.
- **Compteurs** (`compteur`) : chaque puce éteinte affiche le nombre de parfums que l'écran montrerait si
  Simon la touchait, recherche et feuille « Filtres et tri » comprises. À 0, elle est grisée et ne se
  touche pas.
- **Sous les lignes** : le nombre de parfums affichés et, dès qu'un filtre est actif, « Effacer les
  filtres » (les trois lignes et la feuille ; la recherche a sa croix, le tri ne bouge pas). Aucun
  résultat : « Aucun parfum ne coche tous ces filtres ».
- **Mémoire** (`src/etat/vestiaire.ts`) : les trois lignes sont gardées sur le téléphone
  (`olfacto.vestiaire.filtres`) et retrouvées à la prochaine ouverture. `lireFiltres` ignore une valeur
  qui n'existe plus. La recherche, le tri et la feuille ne durent que le temps de la session.
- La feuille « Filtres et tri » garde le tri et les autres filtres (mes flacons, moment, occasion,
  statut, appréciation, mes notes, format, fiabilité). Son « Coup de cœur » et la puce de la ligne Style
  sont un seul et même choix.
- L'ordre des parfums et la présence des huiles ne changent pas.

## Mettre à jour la base : `npm run maj -- <fichier>`

Un fichier de mise à jour (`data/maj/*.json`) dit la version attendue et la version produite, puis des
opérations : par parfum `definir` (chemins pointés), `ajouter_a_la_liste`, `supprimer` ; des blocs
entiers (`preferences`, `regles_reco`) ; des opérations sur `echelles` et `meta`. Les clés
`tests_moteur` et `tests_filtres` sont lues par les tests et jamais écrites dans la base.

- Le script vérifie la version de départ ; si la base est déjà à la version d'arrivée, il ne fait rien.
- Identifiant inconnu ou chemin absent : il s'arrête sans rien écrire. Le dire à Simon.
- `--essai` montre ce qui changerait sans écrire ; `--detail` liste les valeurs avant et après.
- La base n'est écrite que si le résultat passe la validation.
- Avant d'appliquer : si un champ visé a été modifié depuis la livraison de la base, montrer les deux
  valeurs à Simon et le laisser choisir.

## Procédures

Simon ajoute et corrige ses parfums en le demandant ici. Chaque procédure se termine par
`npm run valider`, `npm test`, la mise à jour de `meta` (`date`, `version`, `nombre_de_parfums` si
besoin) et **un résumé montré à Simon avant d'enregistrer le changement**.

### `ajouter-parfum <nom, marque> [original | dupe] [ce que j'en dis]`

1. Vérifier qu'il n'est pas déjà dans la base (nom, `alias`, marque, variantes d'orthographe).
2. **Recherche en ligne, à partir de zéro.** Au moins deux sources indépendantes : site de la marque ou
   revendeur agréé, et une base communautaire (Parfumo, Fragrantica). Relever nom exact, marque, ligne,
   concentration, année, parfumeurs, notes, accords, notes de tenue et de sillage avec leurs votes.
3. Se méfier des homonymes et des versions (eau de parfum, extrait, réédition) : année, concentration
   et notes doivent se recouper.
4. En cas de désaccord, retenir la version officielle ou majoritaire et consigner l'autre dans
   `variantes`, `annee_note` ou `parfumeur_note`.
5. Ce qui reste introuvable vaut `null` et s'ajoute à `fiabilite.a_verifier`. Aucune supposition.
6. Performance : note d'un site si elle existe. Sinon, une `note_globale` seulement s'il y a assez
   d'avis pour appliquer la méthode de `echelles.note_globale` (avec `niveau_preuve: "synthese_avis"`,
   la confiance et les sources) ; sinon `null`. `puissance` suit `echelles.puissance.regle`.
7. Rédiger `description` en français, avec ses propres mots ; traduire toutes les notes en français.
8. Déduire le bloc `usage` du profil olfactif, en cohérence avec les parfums proches de la base.
9. `perso` : uniquement ce que Simon a dit. `appreciation` et `impression_peau` valent `null` et
   `regles_peau` vaut `[]` tant qu'il n'a rien dit : l'app les lui demandera.
10. Proposer deux à quatre combos `a_tester` et les `a_eviter` évidents. Jamais `valide` sans son retour.
11. Récupérer la photo (`npm run images -- <id>`).
12. Vérifier que chaque accord de la fiche est rangé dans une famille de `preferences.familles_de_gout`
    ou dans `accords_ignores`. Un accord rangé nulle part ne compte pas dans « Mes goûts » : proposer
    à Simon où le ranger, sans le décider à sa place.

### `retour-peau <parfum> <mon texte>`

1. Ajouter la phrase de Simon, mot pour mot, à `perso.retour_peau`. Elle n'est jamais convertie en chiffres.
2. Si ce qu'il dit le justifie, proposer une règle dans **`perso.regles_peau`** (ce champ remplace
   l'ancien `ajustements`) :
   - le parfum ne va pas du tout dans certaines conditions → `ecarter` ;
   - il va moins bien → `malus` avec des `points` négatifs (15 est la valeur habituelle) ;
   - il faut en mettre moins → `dosage` avec le texte du dosage.
   Les conditions `si` ne reprennent que ce que Simon a dit (lieu, température, vent, humidité, moment,
   occasion). La `raison` cite son retour et sa date.
3. Ne toucher à `usage`, à `perso.reco` ou à `perso.appreciation` que s'il le dit clairement.
4. Ne jamais écrire dans `perso.impression_peau` à partir d'une phrase : ces notes sont celles qu'il
   donne lui-même, dans l'app ou en chiffres.
5. Lui montrer la différence (phrase ajoutée, règle proposée avec ses conditions en clair) et attendre
   son accord. **Aucune règle n'est créée sans son accord.**
6. Le test général de `tests/reco.test.ts` vérifie ensuite qu'aucune proposition ne contredit la règle.

### `remplacer-dupe <parfum>`

Passer `perso.statut` à `original`, vider le bloc `dupe`, garder l'historique dans `perso.note`.

### `retirer-parfum <parfum>`

Retirer la fiche et ses combos, ajouter le nom à `meta.historique_retires`, mettre à jour
`meta.nombre_de_parfums`.

### `importer-verdicts <fichier exporté par l'app>`

Le fichier vient de Plus → « Exporter mes données » (format `olfactotheque-donnees`). Son bloc
`pour_la_base` redit, avec les noms de champs de la base :

- `regles_peau[]` → à ajouter à `perso.regles_peau` du parfum (`parfum` est l'identifiant) ;
- `appreciations[]` → `perso.appreciation`, avec `appreciation_source` « Notée par Simon dans l'app » et la date ;
- `impressions_peau[]` → la plus récente de chaque parfum va dans `perso.impression_peau` ;
- `preferences` → `preferences.grille`, `actif: false` sur les modificateurs coupés, et
  `preferences.etre_senti.niveau` (son réglage « Être senti », sinon celui de la base).

Montrer la liste complète à Simon avant d'écrire. Ne rien retirer de la base qui ne soit pas dans le
fichier. L'endroit où sont ses flacons (fiches `flacon` et `endroit`) ne va jamais dans la base. Les réponses du journal (« C'était comment ? ») servent de preuve pour une règle, pas de règle
en elles-mêmes.

### `bilan-des-ports <fichier exporté par l'app>`

Pour voir ce que Simon porte le plus, après quelques semaines de journal. Le fichier exporté contient
`journal[]` (chaque port, voir plus haut) et `bilan_des_ports` : le même journal compté parfum par
parfum (`ports`, `par_moment`, `par_occasion` dont `non_precisee`, `dehors`, `dedans`, `ressentis`,
`dans_les_trois`, `parmi_les_compatibles`, `ailleurs`, `dernier_port`).

1. Lui montrer ce qu'il porte le plus, par moment et par occasion, et les parfums jamais portés.
2. Relever les écarts avec la base : un parfum porté souvent pour une occasion ou à un moment que sa
   fiche ne coche pas (`usage.occasions`, `usage.moments`), ou porté souvent alors qu'il était classé loin.
3. Proposer les corrections une par une (étiquette d'usage, appréciation, règle peau), avec les ports
   qui les justifient. **Ne rien changer sans son accord** : un port est un fait, pas une consigne.
4. Peu de ports ne prouvent rien : le dire plutôt que conclure.

### `verifier-base`

Reprendre les fiches dont `fiabilite.a_verifier` n'est pas vide, ou dont `niveau_preuve` vaut
`estimation` ou `synthese_avis` avec une confiance `faible` ; refaire la recherche ; proposer les
corrections avec leurs sources.

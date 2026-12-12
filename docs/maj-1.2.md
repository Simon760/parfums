# Olfactothèque — mise à jour 1.2

Notes globales, mon impression sur ma peau, mes goûts, moteur « Que porter ? » corrigé.

Tu as construit mon app de parfums à partir de `olfactotheque_db.json` (version 1.1.0) et de mon premier prompt. Voici quatre changements à faire, dans cet ordre :

1. **Notes globales.** Beaucoup de fiches affichent « pas de note communautaire ». Pour ces parfums, une note de tenue et de sillage a été construite à partir des avis publiés sur plusieurs sites. Elle doit s'afficher à la place.
2. **Mon impression.** Sur chaque fiche, je veux noter moi-même, dans l'app, ce que le parfum donne sur ma peau : tenue, sillage, projection.
3. **Correction du moteur.** Le 12 décembre 2026 à Dubaï, par 25 °C avec du vent, l'app m'a proposé D'Or Trésor en premier. Or sa fiche porte mon propre retour : « trop froid par 24 °C avec du vent ». Une proposition ne doit plus jamais contredire un de mes retours, pour aucun parfum.
4. **Mes goûts.** Le moteur doit tenir compte de mes préférences par famille de notes selon la température, et de mon appréciation de chaque parfum.

Avec ce document, tu reçois `olfactotheque_maj_v1.2.json`. Il contient les modifications de la base, les nouveaux blocs de règles et les résultats attendus des tests.

## 0. Avant de toucher au code

- Lis ce document en entier.
- Regarde ensuite comment l'app fait aujourd'hui : où est la base, comment le moteur calcule, et où sont rangées mes données (journal, favoris, notes, photos).
- Envoie-moi un plan court, puis applique-le.
- Règle absolue : ne jamais écraser une donnée que j'ai saisie dans l'app.

## 1. Appliquer la mise à jour de la base

`olfactotheque_maj_v1.2.json` ne remplace pas la base. Il décrit des modifications :

| Clé | Contenu |
|---|---|
| `meta` | Versions de départ et d'arrivée, mode d'emploi, résumé. |
| `parfums` | Une entrée par identifiant de parfum, avec jusqu'à trois opérations. |
| `blocs` | `preferences` (nouveau bloc), `regles_reco` (remplace l'ancien), `echelles` et `meta` (opérations). |
| `tests_moteur` | Résultats attendus du moteur v2. |

Les trois opérations :

- `definir` : des chemins séparés par des points (`performance.note_globale`) et leur nouvelle valeur. Une liste donnée ici remplace la liste entière.
- `ajouter_a_la_liste` : des éléments à ajouter à une liste s'ils n'y sont pas déjà (utilisé pour `sources`).
- `supprimer` : des chemins à retirer.

Ce que je te demande :

- Écris un script `npm run maj -- <fichier>` qui applique ce format. Il servira pour les prochaines mises à jour.
- Le script vérifie que la base est en version `1.1.0`. Si elle est déjà en `1.2.0`, il ne fait rien.
- Si un identifiant de parfum est inconnu, ou si un chemin à modifier n'existe pas, le script s'arrête et tu me le dis. Ne devine pas.
- Si tu as toi-même modifié un champ visé par la mise à jour depuis la livraison de la base, montre-moi les deux valeurs avant de choisir.
- Mets à jour le schéma de validation, puis lance `npm run valider`.

## 2. Ce qui change dans le schéma

| Champ | Changement |
|---|---|
| `performance.note_globale` | Nouveau. `null`, ou un objet : `tenue_sur_10`, `sillage_sur_10`, `confiance` (`moyenne` ou `faible`), `avis_pris_en_compte`, `resume`, `sources[]`, `calculee_le`. |
| `performance.niveau_preuve` | Nouvelle valeur : `synthese_avis`. |
| `perso.appreciation` | Nouveau. Ma note de 1 à 5, ou `null`. Avec `perso.appreciation_source`. |
| `perso.regles_peau[]` | Nouveau. Règles tirées de mes retours : `si` (conditions), `effet` (`ecarter`, `malus`, `dosage`), `raison`, et selon l'effet `points` ou `dosage`. |
| `perso.impression_peau` | Nouveau. `null`, ou ce que le parfum donne sur ma peau : `tenue_sur_10`, `sillage_sur_10`, `projection_sur_10`, `commentaire`, `notee_le`, `ville`, `temperature_c`. Chaque note peut rester `null`. |
| `perso.favori` | Supprimé, remplacé par `perso.appreciation`. |
| `perso.ajustements` | Supprimé, remplacé par `perso.regles_peau`. |
| `perso.reco` | La valeur `rare` disparaît. Restent `normal`, `en_pause`, `base_layering`. |
| `preferences` | Nouveau bloc de premier niveau : mes goûts. |
| `regles_reco` | Remplacé en entier : moteur v2. |
| `echelles` | Ajouts : `note_globale`, `appreciation`, `regles_peau`, `impression_peau`, `niveau_preuve.synthese_avis`. |

Mets aussi à jour le `CLAUDE.md` du dépôt : nouveau schéma, et procédure `retour-peau` qui écrit désormais dans `perso.regles_peau`.

## 3. Notes de tenue et de sillage

### Ce qui a été fait

Pour chaque parfum sans note agrégée par un site, tous les avis trouvés ont été lus : avis chiffrés de Parfumo, textes d'avis de Fragrantica, avis d'acheteurs et de réseaux, revendeurs qui publient une performance, tests de blogs. La méthode de conversion est dans `echelles.note_globale`. Chaque note porte un niveau de confiance, un résumé en français et ses sources.

| Parfum | Tenue | Sillage | Confiance | Avis | Puissance |
|---|---|---|---|---|---|
| D'Or Trésor | 7,0 | 6,5 | faible | 6 | 2 → 2 |
| Attrape-Rêves | 7,5 | 7,0 | moyenne | 6 | 2 → 2 |
| Purple Accento | 8,5 | 8,0 | moyenne | 5 | 3 → 3 |
| Musc Nurāsana | 9,0 | 8,5 | moyenne | 5 | 4 → 4 |
| Oud Voyager | 8,0 | 7,5 | moyenne | 5 | 3 → 3 |
| Kayan | 8,0 | 7,5 | faible | 2 | 3 → 3 |
| Safari Extreme | 8,5 | 8,0 | moyenne | 5 | 3 → 3 |
| Encens Cuivre | 8,5 | 7,0 | moyenne | 5 | 3 → 2 (modifiée) |
| Ambre Supermassive | 9,0 | 8,0 | moyenne | 6 | 4 → 3 (modifiée) |
| Élixir de Bronze | 8,0 | 7,5 | faible | 3 | 3 → 3 |
| Maleali | 8,0 | 7,5 | moyenne | 7 | 2 → 3 (modifiée) |
| Solaris | 7,0 | 6,0 | moyenne | 4 | 2 → 1 (modifiée) |
| Rae Nira | 6,5 | 6,5 | faible | 1 | 2 → 2 |
| Ostara | 7,5 | 7,5 | moyenne | 7 | 3 → 3 |

La puissance (1 à 4) est recalculée à partir du sillage, avec la règle de `echelles.puissance`.

Deux parfums avaient en réalité une note Parfumo, sur peu de votes. Elle remplace l'estimation de la base :

| Parfum | Tenue | Sillage | Puissance |
|---|---|---|---|
| Qurashi Blend Blue | 8,5 (12 votes) | 8,4 (12 votes) | 2 → 4 (modifiée) |
| Silk Stone | 7,2 (33 votes) | 6,5 (31 votes) | 1 → 2 (modifiée) |

Qurashi Blend Blue est donc bien plus puissant que ce que la base indiquait : son dosage conseillé baisse aussi.

Aucun avis indépendant n'a été trouvé pour : Fleurs de Néroli, Al Badr, Huile d'oud Merauke, Huile Oud Al-Haramain, Huile Amber Oud, Huile White Musk. Ces fiches restent sans note. N'en invente pas.

La mise à jour corrige aussi quelques fiches à partir de ce que la recherche a montré : Silk Stone (année 2026, édition limitée, classé féminin par les bases), Kayan (marque « Le Bonheur Perfumes », Eau de Parfum, 2024, ambre gris en fond), Maleali, Solaris et Ostara (année, parfumeuse), D'Or Trésor et Élixir de Bronze (année confirmée). Elle intègre aussi deux précisions de ma part : mes quatre SAFF & Co. sont des flacons de 8 ml, et l'huile White Musk n'a pas de marque.

### Ce que l'app doit afficher

Une seule règle de priorité, critère par critère, partout où une tenue ou un sillage s'affiche ou sert à un calcul :

1. Mon impression sur ma peau (`perso.impression_peau`, section 4), quand je l'ai donnée.
2. La note agrégée d'un site (`performance.tenue`, `performance.sillage`), avec son nombre de votes.
3. La note globale (`performance.note_globale`).
4. Rien.

Sur la fiche :

- Note d'un site : « Parfumo · 164 votes », comme aujourd'hui.
- Note globale : le libellé « Note globale · synthèse de 6 avis » et le niveau de confiance. Un appui ouvre le résumé et les liens des sources.
- Une note globale ne doit jamais ressembler à la note officielle d'un site. Donne-lui un style distinct.
- Confiance faible : ajoute la mention « à confirmer sur ta peau ».
- Supprime partout « pas de note communautaire ». Pour les fiches sans aucune note : « Aucun avis trouvé », avec une invitation à donner mon impression.

Dans le Vestiaire, les tris et filtres par tenue ou sillage suivent la même priorité.

## 4. Mon impression sur ma peau

Je veux noter, directement dans l'app et sur chaque parfum, ce qu'il donne sur moi. Mon impression passe devant tous les avis.

### Le bloc « Mon impression »

Sur chaque fiche, en haut, avant les notes des sites :

- Trois réglages de 0 à 10, par demi-point. Chacun peut rester vide.

| Critère | Ce que je note | Aide à afficher |
|---|---|---|
| Tenue | Combien de temps je le sens. | 6 = 4 à 5 h ; 7 = 6 à 8 h ; 8,5 = 8 à 10 h ; 9 et plus = 12 h et plus. |
| Projection | À quelle distance on le sent autour de moi, les premières heures. | 5 = collé à la peau ; 6,5 = à un bras ; 8 = dans la pièce. |
| Sillage | La trace que je laisse en passant. | 5 = aucune ; 6,5 = légère ; 8 = nette ; 9,5 = énorme. |

- Un champ libre : « Ce que ça donne sur moi ».
- Enregistrement en un appui. Je peux modifier quand je veux.
- La saisie est aussi proposée depuis le Journal, juste après un parfum porté.
- Chaque enregistrement garde sa date, et la ville et la température du jour quand la météo est connue. Un parfum ne se comporte pas pareil à Dubaï et en France.
- Les impressions précédentes restent consultables sur la fiche, avec leur date et leur météo.

### Ce qui existe déjà

Mes retours écrits sont dans `perso.retour_peau` (une liste de phrases). Affiche-les dans ce bloc, au-dessus du champ libre. Ne les convertis pas en chiffres : c'est moi qui note.

### Où ça va

- Dans mes données personnelles, avec l'export et l'import.
- `perso.impression_peau` dans la base sert de valeur de départ. Il vaut `null` pour tous les parfums aujourd'hui.
- Une impression saisie dans l'app passe devant celle de la base.

### Ce que ça change

- Affichage : pour la tenue et le sillage, ma note s'affiche en premier avec la mention « sur ma peau ». La note du site ou la note globale reste visible à côté, en plus discret, pour comparer.
- La projection n'a pas de note de site : ma note s'affiche à côté du texte `performance.projection`.
- Écart : quand ma note s'écarte de 2 points ou plus de celle des avis, dis-le sur la fiche (« bien moins puissant sur toi que dans les avis »).
- Moteur : la puissance utilisée est recalculée à partir de la moyenne de mon sillage et de ma projection, ou de celui que j'ai noté, avec la règle de `echelles.puissance`. Ma tenue sert au départage.
- Vestiaire : filtres « Notés par moi » et « À noter », tri par mes notes.

## 5. Le moteur « Que porter ? », version 2

### Ce qui n'allait pas

- Le vent n'était pris en compte qu'à partir de 25 km/h de vent moyen, et la règle sur D'Or Trésor à partir de 20 km/h. Ce jour-là, les rafales montaient à 18 km/h : rien ne s'est déclenché.
- La plage idéale de D'Or Trésor (20 à 30 °C) est centrée sur 25 °C : il a reçu le score de température maximal.
- Mon retour peau n'était qu'un malus parmi d'autres, et il ne valait que dehors.

### Les trois principes

1. Mes retours peau passent avant tout. Une règle `ecarter` sort le parfum des propositions.
2. Viennent ensuite mon appréciation et mes goûts.
3. Le profil technique du parfum (plage de température, climat, occasion, moment) fait le reste.

### Le vent

- Récupère le vent moyen et les rafales. Avec Open-Meteo, par exemple, ce sont deux variables distinctes : vérifie leur nom dans la documentation de l'API que tu utilises.
- Trois niveaux : `calme`, `sensible`, `fort`. « Sensible » dès 10 km/h de vent moyen ou 15 km/h en rafales. « Fort » dès 25 km/h de vent moyen ou 35 km/h en rafales. Les seuils sont dans `regles_reco.seuils.vent`.
- Le niveau est calculé même quand je suis surtout à l'intérieur.
- Sur l'écran Aujourd'hui, affiche le niveau détecté avec trois boutons pour le corriger : « Pas de vent », « Un peu de vent », « Beaucoup de vent ». Mon choix prime sur la météo.
- En saisie manuelle, ces trois boutons remplacent le champ en km/h.

### Les règles peau

Chaque règle a des conditions `si`, toutes facultatives et cumulées : `dehors`, `vent_min`, `temperature_min_c`, `temperature_max_c` (température extérieure, pas la ressentie), `humidite_min_pct`, `moment`, `occasion`. Trois effets :

- `ecarter` : le parfum sort des propositions et apparaît dans « À éviter aujourd'hui » avec sa raison.
- `malus` : des points en moins, avec la raison affichée.
- `dosage` : le dosage affiché est remplacé, avec la raison affichée.

Deux règles sont livrées : D'Or Trésor écarté dès qu'il y a du vent par 26 °C ou moins, et Musc Nurāsana limité à un spray dehors à partir de 28 °C.

### Implémentation de référence

Ce code Python a produit les résultats attendus de `tests_moteur`. Porte-le à l'identique. Le barème chiffré est dans `regles_reco.score`, les goûts dans `preferences`.

```python
# Moteur de recommandation v2 — implémentation de référence.
# Elle a produit les résultats attendus de « tests_moteur ». À porter à l'identique.
import math

NIVEAUX_VENT = {"calme": 0, "sensible": 1, "fort": 2}


def arrondi(x):                      # = Math.round de JavaScript (demis vers le haut)
    return math.floor(x + 0.5)


def niveau_vent(db, vent_moyen_kmh, rafales_kmh):
    v = db["regles_reco"]["seuils"]["vent"]
    if vent_moyen_kmh >= v["fort"]["vent_moyen_kmh"] or rafales_kmh >= v["fort"]["rafales_kmh"]:
        return "fort"
    if vent_moyen_kmh >= v["sensible"]["vent_moyen_kmh"] or rafales_kmh >= v["sensible"]["rafales_kmh"]:
        return "sensible"
    return "calme"


def temperature_ressentie(db, c):
    t_int = db["regles_reco"]["seuils"]["temperature_interieur_c"]
    return 0.85 * t_int + 0.15 * c["temperature_c"] if c["lieu"] == "dedans" else c["temperature_c"]


def bande(db, te):
    for b in db["regles_reco"]["bandes_temperature_c"]:
        if b.get("min", -999) <= te < b.get("max", 999):
            return b["id"]


def conditions_reunies(si, c):
    """c = contexte : temperature_c (extérieure), humidite_pct, vent (niveau), moment, occasion, lieu."""
    if "dehors" in si and si["dehors"] != (c["lieu"] == "dehors"): return False
    if "vent_min" in si and NIVEAUX_VENT[c["vent"]] < NIVEAUX_VENT[si["vent_min"]]: return False
    if "temperature_max_c" in si and c["temperature_c"] > si["temperature_max_c"]: return False
    if "temperature_min_c" in si and c["temperature_c"] < si["temperature_min_c"]: return False
    if "humidite_min_pct" in si and c["humidite_pct"] < si["humidite_min_pct"]: return False
    if "moment" in si and c["moment"] not in si["moment"]: return False
    if "occasion" in si and c["occasion"] not in si["occasion"]: return False
    return True


def points_gouts(db, parfum, c, te, grille):
    pr = db["preferences"]
    famille_de = {a: f for f, v in pr["familles_de_gout"].items() for a in v["accords"]}
    b = bande(db, te)
    valeur = {f: grille[f][b] for f in grille}
    for m in pr["modificateurs"]:                       # un modificateur désactivé par Simon est ignoré
        if m.get("actif", True) and conditions_reunies(m["si"], c):
            for f, delta in m["deltas"].items():
                valeur[f] += delta
    valeur = {f: max(-2, min(2, v)) for f, v in valeur.items()}
    accords = [a for a in parfum["accords"] if a not in pr["accords_ignores"] and a in famille_de][:5]
    if not accords:
        return 0
    poids = [5, 4, 3, 2, 1][:len(accords)]             # entiers : le calcul reste exact d'un langage à l'autre
    somme = sum(w * valeur[famille_de[a]] for w, a in zip(poids, accords))
    return arrondi(15 * somme / (2 * sum(poids)))       # = 7,5 × moyenne pondérée, de -15 à +15


def puissance_utilisee(parfum):
    peau = parfum["perso"].get("impression_peau") or {}    # l'impression saisie dans l'app passe devant celle de la base
    notes = [peau.get(k) for k in ("sillage_sur_10", "projection_sur_10") if peau.get(k) is not None]
    if not notes:
        return parfum["performance"]["puissance"]
    s = sum(notes) / len(notes)                          # moyenne du sillage et de la projection de Simon
    return 1 if s <= 6.4 else 2 if s <= 7.4 else 3 if s <= 8.2 else 4


def evaluer(db, parfum, c, grille, combos_valides, portes_recemment=()):
    """Renvoie None (jamais proposé), {"ecarte": raison} ou {"score": n, "detail": {...}, "dosage": ...}."""
    S = db["regles_reco"]["score"]; SE = db["regles_reco"]["seuils"]
    perso, usage = parfum["perso"], parfum["usage"]
    if perso["reco"] in ("en_pause", "base_layering"):
        return None
    d, dosage_force, raisons = {}, None, []
    for regle in perso["regles_peau"]:                  # 1. les retours de Simon d'abord
        if conditions_reunies(regle["si"], c):
            if regle["effet"] == "ecarter":
                return {"ecarte": regle["raison"]}
            if regle["effet"] == "malus":
                d["regle_peau"] = d.get("regle_peau", 0) + regle["points"]
            if regle["effet"] == "dosage":
                dosage_force = regle["dosage"]
            raisons.append(regle["raison"])
    T = c["temperature_c"]; te = temperature_ressentie(db, c); dehors = c["lieu"] == "dehors"
    plage = usage["temperature_ideale_c"]               # 2. température
    if plage["min"] <= te <= plage["max"]:
        centre = (plage["min"] + plage["max"]) / 2; demi = (plage["max"] - plage["min"]) / 2
        d["temperature"] = S["temperature"]["dans_plage"] + arrondi(10 * (1 - abs(te - centre) / demi))
    else:
        ecart = min(abs(te - plage["min"]), abs(te - plage["max"]))
        d["temperature"] = -arrondi(min(S["temperature"]["malus_max"], ecart * S["temperature"]["malus_par_degre_hors_plage"]))
    cl, val, k = usage["climat"], S["climat"], 0        # 3. climat, seulement dehors
    if dehors:
        if T >= SE["chaleur_c"]: k += val[cl["chaleur"]]
        if c["humidite_pct"] >= SE["humidite_elevee_pct"]: k += val[cl["humidite"]]
        if T < SE["froid_c"]: k += val[cl["froid"]]
        if c["vent"] == "fort": k += val[cl["vent"]]
        if c["vent"] == "sensible": k += val[cl["vent"]] // 2
    d["climat"] = k
    if c["occasion"]:                                   # 4. occasion
        d["occasion"] = S["occasion"]["correspond"] if c["occasion"] in usage["occasions"] else S["occasion"]["ne_correspond_pas"]
    moments, mo = usage["moments"], c["moment"]         # 5. moment
    if mo in moments:
        d["moment"] = S["moment"]["correspond"]
        if (mo in ("soir", "nuit") and "jour" not in moments) or (mo == "jour" and not {"soir", "nuit"} & set(moments)):
            d["moment"] += S["moment"]["specialiste"]
    else:
        d["moment"] = S["moment"]["ne_correspond_pas"]
    pw, q = puissance_utilisee(parfum), 0               # 6. puissance
    if (not dehors or c["occasion"] == "bureau") and pw == 4:
        q += S["puissance"]["interieur_ou_bureau_avec_puissance_4"]
    if dehors and pw == 1 and c["vent"] == "fort": q += S["puissance"]["exterieur_vent_fort_avec_puissance_1"]
    if dehors and pw == 1 and c["vent"] == "sensible": q += S["puissance"]["exterieur_vent_sensible_avec_puissance_1"]
    d["puissance"] = q
    d["gouts"] = points_gouts(db, parfum, c, te, grille)  # 7. goûts de Simon
    a = perso["appreciation"]                           # 8. appréciation de Simon
    d["appreciation"] = (a - 3) * 6 if a else 0
    d["layering"] = S["layering"]["combo_valide_disponible"] if parfum["id"] in combos_valides else 0
    d["journal"] = S["journal"]["porte_dans_les_2_derniers_jours"] if parfum["id"] in portes_recemment else 0
    score = S["base"] + sum(d.values())                 # tous les termes sont des entiers
    return {"score": score, "detail": d, "dosage_force": dosage_force, "raisons_peau": raisons}


def note_tenue(parfum):
    pf, peau = parfum["performance"], parfum["perso"].get("impression_peau") or {}
    if peau.get("tenue_sur_10") is not None: return peau["tenue_sur_10"]
    if pf["tenue"]: return pf["tenue"]["note_sur_10"]
    if pf["note_globale"]: return pf["note_globale"]["tenue_sur_10"]
    return 0


def recommander(db, c, grille=None, portes_recemment=()):
    """Renvoie (top3, classement, ecartes). Le départage par « moins récemment porté » demande le journal : ignoré ici."""
    grille = grille or db["preferences"]["grille"]
    valides = {x[k] for x in db["layerings"]["combos"] if x["statut"] == "valide" for k in ("base", "dessus")}
    classement, ecartes = [], []
    for p in db["parfums"]:
        r = evaluer(db, p, c, grille, valides, portes_recemment)
        if r is None: continue
        if "ecarte" in r: ecartes.append({"id": p["id"], "raison": r["ecarte"]}); continue
        classement.append({"id": p["id"], "nom": p["nom"], "famille": p["famille"], "tenue": note_tenue(p),
                           "appreciation": p["perso"]["appreciation"] or 0, **r})
    classement.sort(key=lambda x: (-x["score"], -x["appreciation"], -x["tenue"], x["id"]))
    top3 = classement[:2]
    for x in classement[2:]:                            # diversité : au moins 2 familles dans le top 3
        if len({y["famille"] for y in top3 + [x]}) >= 2:
            top3 = top3 + [x]; break
    return top3, classement, ecartes
```

Précisions :

- Tous les arrondis se font au plus proche, les demis vers le haut (`Math.round`). Chaque terme du score est un entier : le total est exact, sans surprise de virgule flottante.
- `grille` est ma grille de goûts : celle que j'ai modifiée dans l'app si elle existe, sinon `preferences.grille`.
- `portes_recemment` vient du Journal : les parfums portés dans les 2 derniers jours.
- Les règles peau évaluées sont celles de la base plus celles que j'ai créées dans l'app (section 8).
- Départage à score égal : appréciation, puis parfum le moins récemment porté, puis tenue la plus haute, puis identifiant du parfum.

### Ce que chaque proposition affiche

- Le détail du score en clair, derrière « Pourquoi ? » : température, vent, occasion, moment, mes goûts, mon appréciation.
- Mon retour peau quand la fiche en a un. Toute contradiction doit se voir.
- Le dosage, remplacé par celui d'une règle peau si elle s'applique.

« À éviter aujourd'hui » liste d'abord les parfums écartés par une règle peau, avec la raison (« D'Or Trésor : tu l'as trouvé trop froid par 24 °C avec du vent »), puis les plus mal classés.

## 6. Mes goûts

Nouvel écran « Mes goûts », accessible depuis Plus.

### La grille

Huit familles de goût, cinq bandes de température, une valeur de -2 (« je n'en veux pas ») à +2 (« j'adore ») par case. Les familles regroupent les accords des fiches : voir `preferences.familles_de_gout`. Le calcul regarde les cinq premiers accords de chaque parfum et donne de -15 à +15 points.

Valeurs de départ, déduites de ce que j'ai déjà dit. Elles sont à valider par moi :

| Famille de goût | Froid (moins de 10 °C) | Frais (10 à 18 °C) | Doux (18 à 26 °C) | Chaud (26 à 34 °C) | Très chaud (34 °C et plus) |
|---|---|---|---|---|---|
| Frais, agrumes, vert | -1 | 0 | +1 | +2 | +2 |
| Propre, musqué, poudré | 0 | 0 | +1 | +1 | +1 |
| Floral | -1 | 0 | +1 | +1 | 0 |
| Fruité, sucré | 0 | 0 | 0 | -1 | -2 |
| Boisé, terreux | +1 | +1 | +1 | 0 | 0 |
| Ambré, vanillé, gourmand | +2 | +2 | +1 | -1 | -2 |
| Oud, encens, résines | +2 | +2 | +1 | -1 | -2 |
| Épicé, cuir, tabac | +2 | +1 | 0 | -1 | -2 |

Trois ajustements s'ajoutent selon le contexte, chacun avec un interrupteur :

- **Le soir et la nuit** : ambré, vanillé, gourmand +1 ; oud, encens, résines +1 ; propre, musqué, poudré +1 ; frais, agrumes, vert -1.
- **Du vent par temps doux ou frais** : frais, agrumes, vert -1 ; floral -1 ; boisé, terreux +1 ; ambré, vanillé, gourmand +1 ; oud, encens, résines +1.
- **Chaleur humide** : fruité, sucré -1 ; ambré, vanillé, gourmand -1.

### L'écran

- Sur téléphone : une bande de température à la fois (cinq onglets), huit lignes, un sélecteur à cinq positions par ligne.
- Sous chaque famille, affiche deux ou trois de mes parfums qui en relèvent, pour que ce soit concret.
- Les trois ajustements : un interrupteur chacun, avec leur description. Un ajustement coupé porte `actif: false`.
- Un bouton « Revenir aux valeurs de départ ».
- Mes réglages vont dans mes données personnelles, pas dans la base. Ils font partie de l'export et de l'import.

### Au premier lancement après la mise à jour

Un parcours court, en deux étapes que je peux passer :

1. « Valide tes goûts » : la grille de départ, bande par bande.
2. « Note tes parfums » : une carte par parfum, une note de 1 à 5 en un appui.

Tant que je n'ai pas validé la grille, un rappel discret reste sur l'écran Aujourd'hui.

## 7. Mon appréciation

- Une note de 1 à 5 sur chaque fiche. Libellés dans `echelles.appreciation`.
- Elle remplace le favori. Si j'ai marqué des favoris dans l'app, convertis-les en 5.
- Les valeurs livrées dans la base ne s'appliquent que là où je n'ai rien saisi.
- Dans le Vestiaire : tri et filtre par appréciation. « Coups de cœur » regroupe les 5.
- Dans le moteur : (appréciation - 3) × 6 points. Rien si elle n'est pas renseignée.

## 8. L'app apprend de mes retours

Quand j'enregistre un parfum porté dans le Journal, demande « C'était comment ? », avec des réponses en un appui :

| Réponse | Ce que l'app propose |
|---|---|
| Parfait | Rien. |
| Trop frais, trop froid | Une règle peau avec les conditions du jour : « Ne plus proposer ce parfum quand il fait 26 °C ou moins avec du vent ? » |
| Trop lourd, trop chaud | Une règle peau avec les conditions du jour, dans l'autre sens. |
| Trop fort | Une règle de dosage : un spray de moins dans ces conditions. |
| Pas assez de tenue | Ouvrir « Mon impression » pour noter la tenue. |

- Pour une règle, trois choix : « Oui, l'écarter », « Seulement le pénaliser » (malus de 15 points), « Non ».
- Les conditions sont préremplies avec la météo du jour et je peux les modifier avant de valider.
- Aucune règle n'est créée sans mon accord.
- Mes règles s'affichent sur la fiche, dans « Mes règles ». Je peux les modifier ou les supprimer.
- Elles font partie de l'export, pour que je puisse te demander de les intégrer à la base.

## 9. Tests

Porte ces vérifications en tests automatiques. Ils remplacent ceux de la section 6 du premier prompt. Les tests de layering ne changent pas.

- `tests_moteur.niveau_de_vent` : le niveau attendu pour neuf couples vent moyen et rafales.
- `tests_moteur.puissance_avec_impression` : la puissance utilisée selon mon sillage et ma projection.
- `tests_moteur.scenarios` : quinze situations. Pour chacune : niveau de vent, bande, les trois propositions avec leur score, les parfums écartés, et le classement complet avec les scores.
- Le scénario `cas-signale-12-dec` donne en plus le détail des points de chaque parfum.
- Un test général : pour chaque règle `ecarter` de la base, construis un contexte qui réunit ses conditions et vérifie que le parfum n'apparaît nulle part dans les propositions.

Hypothèses des résultats attendus : base 1.2.0, grille de goûts par défaut, journal vide, aucune impression sur ma peau.

| Situation | Vent | Les 3 propositions (score) | Écartés par une règle peau |
|---|---|---|---|
| Dubaï, 40 °C, plein jour, dehors | sensible | Silk Stone (123), Afternoon Swim (122), Pacific Chill (121) | aucun |
| Dubaï, 34 °C humide, soirée dehors | calme | Qurashi Blend Blue (97), Imagination (97), Bois Impérial (93) | aucun |
| Dubaï, 24 °C, vent fort, bureau | fort | Bois Impérial (129), Musc Nurāsana (125), Maleali (124) | D'Or Trésor |
| Mon cas du 12 décembre : Dubaï, 25 °C, rafales à 18 km/h, sans occasion | sensible | Musc Nurāsana (115), Bois Impérial (110), Encens Cuivre (110) | D'Or Trésor |
| Même météo, occasion quotidien | sensible | Musc Nurāsana (130), Bois Impérial (125), Rae Nira (123) | D'Or Trésor |
| Même météo, surtout à l'intérieur | sensible | Silk Stone (124), Bois Impérial (123), Fleurs de Néroli (122) | D'Or Trésor |
| Dubaï, 25 °C, pas de vent : D'Or Trésor redevient proposable | calme | Musc Nurāsana (127), Silk Stone (126), D'Or Trésor (125) | aucun |
| Dubaï, 24 °C, un peu de vent, rendez-vous le soir | sensible | Safari Extreme (138), Musc Nurāsana (132), Encens Cuivre (126) | D'Or Trésor |
| Dubaï, 21 °C, rendez-vous le soir, sans vent | calme | Grand Soir (135), Safari Extreme (135), Musc Nurāsana (134) | aucun |
| Dubaï, 41 °C dehors, soirée à l'intérieur | calme | Safari Extreme (132), Encens Cuivre (121), Oud Voyager (119) | aucun |
| Rouen, 3 °C, soirée dehors | sensible | Safari Extreme (147), Grand Soir (140), Oud Royal (140) | D'Or Trésor |
| Rouen, 5 °C, bureau | sensible | Bois Impérial (125), Musc Nurāsana (122), Silk Stone (122) | D'Or Trésor |
| Rouen, 17 °C, journée dehors | sensible | Musc Nurāsana (131), Rae Nira (129), Maleali (128) | D'Or Trésor |
| 22 °C, événement le soir, sans vent | calme | Grand Soir (134), Safari Extreme (134), Musc Nurāsana (133) | aucun |
| Dubaï, 30 °C, un peu de vent | sensible | Silk Stone (134), Imagination (133), Pacific Chill (132) | aucun |

## 10. Critères d'acceptation

- [ ] La base est en version 1.2.0 et passe la validation.
- [ ] Plus aucune fiche n'affiche « pas de note communautaire ».
- [ ] Les 14 notes globales s'affichent avec leur libellé, leur confiance, leur résumé et leurs sources.
- [ ] Les 6 fiches sans note affichent « Aucun avis trouvé » et m'invitent à donner mon impression.
- [ ] Sur chaque fiche, je peux noter tenue, sillage et projection et écrire mon impression. Mes notes passent devant celles des avis.
- [ ] Une fois mon sillage ou ma projection notés, la puissance utilisée par le moteur change en conséquence.
- [ ] À Dubaï, par 25 °C avec des rafales à 18 km/h, D'Or Trésor n'est pas proposé et figure dans « À éviter aujourd'hui » avec sa raison.
- [ ] Par 25 °C sans vent, D'Or Trésor est de nouveau proposable.
- [ ] Les quinze scénarios donnent exactement les propositions et les scores attendus.
- [ ] Aucune huile et aucun parfum en pause n'est jamais proposé.
- [ ] Je peux corriger le niveau de vent en un appui.
- [ ] L'écran « Mes goûts » modifie le classement dès que je change une valeur.
- [ ] Mes données d'avant la mise à jour sont intactes : journal, notes, photos, favoris convertis en 5.

## 11. Ce que je ne veux pas

- Une note inventée là où il n'y a pas d'avis.
- Une note globale présentée comme la note officielle d'un site.
- Une règle créée sans mon accord.
- Mes données écrasées par la mise à jour.
- Des changements ailleurs que nécessaire : le layering, les photos et la direction visuelle ne bougent pas.

## 12. Ton compte rendu

Quand c'est fait, dis-moi :

- ce que le script de mise à jour a modifié, et les conflits rencontrés ;
- le résultat des tests ;
- ce que tu as dû interpréter, et comment ;
- où regarder dans l'app : une fiche avec note globale et le bloc « Mon impression », l'écran « Mes goûts », l'écran Aujourd'hui avec un parfum écarté.

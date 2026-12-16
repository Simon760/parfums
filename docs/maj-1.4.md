# Olfactothèque — mise à jour 1.4

Le juste milieu selon l'occasion, et les flacons que j'ai avec moi.

Tu reçois avec ce document `olfactotheque_maj_v1.4.json`. La base doit être en version 1.3.0 : applique d'abord la 1.3 si ce n'est pas fait.

## 0. Le problème

- L'app me propose Musc Nurāsana ou Liquid Brun pour aller au sport. Ils projettent, d'accord, mais en salle de sport il y a une limite : il faut un juste milieu.
- Le critère « être senti » de la 1.3 récompense la puissance partout, sauf un peu au bureau. Il doit dépendre de l'occasion.
- L'app me propose des parfums restés à Dubaï alors que je suis à Rouen.

## 1. Appliquer la mise à jour

- Même format que les précédentes : `npm run maj -- olfactotheque_maj_v1.4.json`.
- Aucun parfum ne change. `preferences` et `regles_reco` remplacent les blocs existants en entier ; `meta` s'applique par opérations.
- Ne touche à aucune de mes données saisies dans l'app.
- Mets à jour le schéma, puis lance `npm run valider`.

## 2. Ce qui change dans les règles

| Élément | Changement |
|---|---|
| `regles_reco.score.etre_senti.par_occasion` | Nouveau : une table de points par puissance pour le sport, le bureau et le voyage. Elle remplace le calcul général pour ces occasions. Une valeur `null` écarte le parfum. |
| `regles_reco.score.etre_senti.bureau` | Supprimé, remplacé par la table du bureau. |
| `regles_reco.seuils.temperature_ressentie_min_sport_c` | Nouveau : 28 °C. Au sport, le corps chauffe. |
| `regles_reco.score.moment.ignore_pour_occasions` | Nouveau : au sport, le moment de la journée ne compte pas. |
| `regles_reco.score.occasion.ne_correspond_pas_par_occasion` | Nouveau : au sport, un parfum qui n'est pas prévu pour le sport perd 20 points au lieu de 10. |
| `regles_reco.score.occasion.strictes` | Nouveau : le sport. L'écran n'y affiche que des parfums prévus pour lui. |
| `regles_reco.version_moteur` | Passe à 4. |

## 3. Le juste milieu par occasion

| Occasion | Puissance 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| Sport | +6 | +6 | -8 | écarté |
| Bureau | -6 | +2 | +4 | -8 |
| Voyage (voiture, avion, transports) | -4 | +2 | +4 | -8 |

Pour ces trois occasions, la table remplace le calcul général : ni facteur météo, ni priorité « être senti ». Pour toutes les autres occasions, ou sans occasion, rien ne change par rapport à la 1.3 : je veux être senti.

Au sport :

- Un parfum de puissance 4 est écarté. Il apparaît dans « À éviter aujourd'hui » avec la raison « Trop puissant pour le sport ».
- La température ressentie retenue est d'au moins 28 °C, pour la plage idéale comme pour la bande de goûts. Les facteurs climat gardent la température extérieure.
- Le moment de la journée ne compte pas : une séance à 18 h appelle le même parfum léger qu'à 10 h.
- L'écran n'affiche que les parfums prévus pour le sport (`usage.occasions`). S'il n'y en a aucun parmi mes flacons disponibles, il affiche le meilleur seul, avec le message « Aucun parfum prévu pour le sport avec toi : voici le moins gênant ».
- Dosage affiché : 1 spray (2 pour une puissance 1).

Au bureau et en voyage, le dosage affiché pour une puissance 4 est de 1 à 2 sprays.

## 4. Mes flacons ici

Nouvelle fonction, dans mes données personnelles (pas dans la base) :

- Sur chaque fiche, un réglage « Où est ce flacon ? » : Dubaï, France, ou « avec moi » quand je voyage avec.
- Sur l'écran Aujourd'hui, l'app déduit où je suis à partir de la ville (Rouen → France, Dubaï → Dubaï), et je peux le changer.
- Le moteur ne propose que les flacons disponibles là où je suis (paramètre `disponibles` de `recommander`).
- Au premier lancement après la mise à jour, une liste à cocher : « Quels flacons as-tu avec toi en France ? ». Tant que je n'ai rien coché, tous les flacons restent proposables.
- Un bouton rapide sur la fiche : « Je l'ai avec moi ».

## 5. Code de référence

Le moteur v4 complet. Il a produit tous les résultats attendus de `tests_moteur`. Porte-le à l'identique.

```python
# Moteur de recommandation v4 — implémentation de référence.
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
    SE = db["regles_reco"]["seuils"]
    t_int = SE["temperature_interieur_c"]
    te = 0.85 * t_int + 0.15 * c["temperature_c"] if c["lieu"] == "dedans" else c["temperature_c"]
    if c["occasion"] == "sport-plage":                   # au sport, le corps chauffe
        te = max(te, SE["temperature_ressentie_min_sport_c"])
    return te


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


def points_etre_senti(db, parfum, c, niveau):
    """Projection voulue par Simon : être senti, mais au bon niveau pour l'occasion."""
    P = db["regles_reco"]["score"]["etre_senti"]; SE = db["regles_reco"]["seuils"]
    pw, T = puissance_utilisee(parfum), c["temperature_c"]
    juste_milieu = P["par_occasion"].get(c["occasion"] or "")
    if juste_milieu:                                    # sport, bureau, voyage : ni météo ni priorité, le bon niveau
        return juste_milieu[str(pw)]
    coef = db["preferences"]["etre_senti"]["coefficients"][niveau]
    if c["lieu"] == "dehors":
        base = P["dehors"][str(pw)]
        if T >= SE["chaleur_c"]:
            facteur = P["facteurs_dehors"]["chaleur"]       # la chaleur fait déjà diffuser
        elif T < SE["froid_c"] or c["vent"] == "fort":
            facteur = P["facteurs_dehors"]["froid_ou_vent_fort"]   # le froid et le vent étouffent
        else:
            facteur = 1
    else:
        base, facteur = P["dedans"][str(pw)], 1
    return arrondi(base * facteur * coef)


def evaluer(db, parfum, c, grille, combos_valides, portes_recemment=(), niveau_etre_senti=None):
    """Renvoie None (jamais proposé), {"ecarte": raison} ou {"score": n, "detail": {...}, "dosage": ...}."""
    S = db["regles_reco"]["score"]; SE = db["regles_reco"]["seuils"]
    perso, usage = parfum["perso"], parfum["usage"]
    if perso["reco"] in ("en_pause", "base_layering"):
        return None
    d, dosage_force, raisons = {}, None, []
    juste_milieu = S["etre_senti"]["par_occasion"].get(c["occasion"] or "")
    if juste_milieu and juste_milieu[str(puissance_utilisee(parfum))] is None:   # 0. trop puissant pour l'occasion
        return {"ecarte": S["etre_senti"]["exclusion_raison"][c["occasion"]], "type": "trop_puissant"}
    for regle in perso["regles_peau"]:                  # 1. les retours de Simon d'abord
        if conditions_reunies(regle["si"], c):
            if regle["effet"] == "ecarter":
                return {"ecarte": regle["raison"], "type": "regle_peau"}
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
        d["occasion"] = (S["occasion"]["correspond"] if c["occasion"] in usage["occasions"]
                         else S["occasion"].get("ne_correspond_pas_par_occasion", {}).get(c["occasion"], S["occasion"]["ne_correspond_pas"]))
    moments, mo = usage["moments"], c["moment"]         # 5. moment (ignoré au sport)
    if c["occasion"] in S["moment"].get("ignore_pour_occasions", []):
        d["moment"] = 0
    elif mo in moments:
        d["moment"] = S["moment"]["correspond"]
        if (mo in ("soir", "nuit") and "jour" not in moments) or (mo == "jour" and not {"soir", "nuit"} & set(moments)):
            d["moment"] += S["moment"]["specialiste"]
    else:
        d["moment"] = S["moment"]["ne_correspond_pas"]
    niveau = niveau_etre_senti or db["preferences"]["etre_senti"]["niveau"]
    d["etre_senti"] = points_etre_senti(db, parfum, c, niveau)   # 6. être senti (remplace l'ancien terme « puissance »)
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


def recommander(db, c, grille=None, portes_recemment=(), niveau_etre_senti=None, disponibles=None):
    """Renvoie (top3, classement, ecartes). Le départage par « moins récemment porté » demande le journal : ignoré ici."""
    grille = grille or db["preferences"]["grille"]
    valides = {x[k] for x in db["layerings"]["combos"] if x["statut"] == "valide" for k in ("base", "dessus")}
    classement, ecartes = [], []
    for p in db["parfums"]:
        if disponibles is not None and p["id"] not in disponibles:
            continue                                    # flacon pas avec Simon en ce moment
        r = evaluer(db, p, c, grille, valides, portes_recemment, niveau_etre_senti)
        if r is None: continue
        if "ecarte" in r: ecartes.append({"id": p["id"], "raison": r["ecarte"], "type": r["type"]}); continue
        classement.append({"id": p["id"], "nom": p["nom"], "famille": p["famille"], "tenue": note_tenue(p),
                           "appreciation": p["perso"]["appreciation"] or 0, **r})
    classement.sort(key=lambda x: (-x["score"], -x["appreciation"], -x["tenue"], x["id"]))
    top3 = classement[:2]
    for x in classement[2:]:                            # diversité : au moins 2 familles dans le top 3
        if len({y["famille"] for y in top3 + [x]}) >= 2:
            top3 = top3 + [x]; break
    return top3, classement, ecartes


def a_afficher(db, c, top3):
    """Ce que l'écran Aujourd'hui affiche. Pour une occasion stricte (le sport), seuls les parfums prévus pour elle ;
    s'il n'y en a aucun parmi les flacons disponibles, le meilleur seul, avec le message « aucun parfum prévu »."""
    occ = c["occasion"]
    if occ not in db["regles_reco"]["score"]["occasion"].get("strictes", []):
        return top3, False
    prevus = {p["id"] for p in db["parfums"] if occ in p["usage"]["occasions"]}
    garde = [x for x in top3 if x["id"] in prevus]
    return (garde, False) if garde else (top3[:1], True)
```

## 6. Tests

`tests_moteur` remplace les tests de la 1.3. Chaque scénario donne maintenant aussi :

- `ecartes_trop_puissants` : les parfums écartés par l'occasion ;
- `a_afficher` et `aucun_parfum_prevu` : ce que l'écran doit montrer.

Les nouvelles situations, avec toute la collection disponible :

| Situation | Ce que l'écran affiche | Parfums écartés car trop puissants |
|---|---|---|
| Rouen, 5 °C, salle de sport | Silk Stone, Afternoon Swim, Pacific Chill | 8 |
| Rouen, 5 °C, salle de sport à 18 h | Silk Stone, Afternoon Swim, Pacific Chill | 8 |
| Rouen, 8 °C, course dehors | Silk Stone, Afternoon Swim, Pacific Chill | 8 |
| Dubaï, 30 °C, sport dehors | Afternoon Swim, Silk Stone, Pacific Chill | 8 |
| Dubaï, 41 °C, salle de sport | Silk Stone, Afternoon Swim, Pacific Chill | 8 |
| Rouen, 8 °C, trajet en voiture | Bois Impérial, Imagination, Fleurs de Néroli | 0 |

`flacons_disponibles` : les mêmes calculs avec une liste d'exemple, proche de ce que j'ai emporté à Rouen (Oud Royal, Safari Extreme, Musc Nurāsana, Bois Impérial, Liquid Brun, Ambre Supermassive, Grand Soir, Encens Cuivre, Reef 33, Babycat). Ce n'est qu'un test : la vraie liste, c'est moi qui la coche dans l'app.

| Situation à Rouen | Ce que l'écran affiche |
|---|---|
| Salle de sport, 5 °C | Bois Impérial (avec le message « aucun parfum prévu ») |
| Journée dehors, 11 °C | Musc Nurāsana, Bois Impérial, Liquid Brun |
| Soirée dehors, 5 °C | Safari Extreme, Grand Soir, Oud Royal |

Les scénarios des autres occasions donnent exactement les mêmes résultats qu'en 1.3.

## 7. Critères d'acceptation

- [ ] La base est en version 1.4.0 et passe la validation.
- [ ] Les tests de `tests_moteur` passent, au point près.
- [ ] Pour le sport, l'app ne propose jamais Musc Nurāsana ni Liquid Brun, et les affiche dans « À éviter aujourd'hui ».
- [ ] Pour le sport, l'écran n'affiche que des parfums prévus pour le sport, ou le message « aucun parfum prévu ».
- [ ] Je peux dire où est chaque flacon, et l'app ne propose que ceux qui sont avec moi.
- [ ] Pour les autres occasions, les propositions sont les mêmes qu'en 1.3.
- [ ] Mes données d'avant la mise à jour sont intactes.

## 8. Ton compte rendu

Dis-moi ce que le script a modifié, le résultat des tests, et ce que tu as dû interpréter.

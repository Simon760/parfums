# Olfactothèque — mise à jour 1.3

Critère « être senti » : le moteur tient compte de la projection, dehors comme dedans.

Tu reçois avec ce document `olfactotheque_maj_v1.3.json`. La base doit être en version 1.2.0.

## 0. Le problème

À Rouen, par 11 °C, l'app me propose Encens Cuivre en premier pour la journée dehors. Or je l'ai porté en hiver avec beaucoup de sprays, et on le sent peu dehors. C'est un parfum qui tient longtemps mais qui projette moyennement, et le froid le garde encore plus près de la peau.

Le moteur ne fait pas la différence entre deux choses :

- un parfum dont l'odeur s'accorde avec le froid (c'est `usage.climat.froid`) ;
- un parfum qui se sent dans le froid (c'est sa projection).

Ce que je veux dans un parfum : sentir bon, le sentir moi-même, et être senti. Dehors comme à l'intérieur.

## 1. Appliquer la mise à jour

- Même format que la 1.2 : utilise `npm run maj -- olfactotheque_maj_v1.3.json`.
- `preferences` et `regles_reco` remplacent les blocs existants en entier, comme en 1.2. `echelles` et `meta` s'appliquent par opérations.
- Seuls deux parfums changent : Encens Cuivre et Reef 33.
- Ne touche à aucune de mes données saisies dans l'app.
- Mets à jour le schéma, puis lance `npm run valider`.

## 2. Ce qui change dans la base

| Élément | Changement |
|---|---|
| `preferences.etre_senti` | Nouveau : ma priorité à la projection. Niveaux `peu_important`, `important`, `essentiel`, avec un coefficient (0, 0,5, 1). Réglé sur `essentiel`. |
| `regles_reco.score.etre_senti` | Nouveau terme du moteur. Il remplace `regles_reco.score.puissance`, qui disparaît. |
| `regles_reco.version_moteur` | Passe à 3. |
| Encens Cuivre | Règle peau : malus de 15 points dehors par 15 °C ou moins. Nouveau retour peau. |
| Reef 33 | Règle peau : malus de 20 points partout (je le sens à peine sur moi). Nouveau retour peau. |
| `echelles.etre_senti` | Nouveau libellé. |

## 3. Le terme « être senti »

Points selon la puissance du parfum et le lieu :

| Puissance | Dehors | Dedans |
|---|---|---|
| 1 | -12 | -8 |
| 2 | -6 | -2 |
| 3 | +4 | +4 |
| 4 | +8 | +4 |

Puis :

- Dehors par forte chaleur (28 °C et plus) : × 0,5, parce que la chaleur fait déjà diffuser.
- Dehors par temps froid (moins de 12 °C) ou vent fort : × 1,5, parce que le froid et le vent étouffent.
- Au bureau, un parfum de puissance 4 ne prend pas de bonus (0 point) et le dosage affiché descend à 1 ou 2 sprays.
- Le tout est multiplié par le coefficient de ma priorité, puis arrondi au plus proche, demis vers le haut.
- La puissance utilisée est celle de `puissance_utilisee` : si j'ai noté mon sillage ou ma projection dans « Mon impression », c'est elle qui compte.

Les anciennes règles de puissance (-10 pour une puissance 4 à l'intérieur, -8 et -4 pour une puissance 1 dans le vent) disparaissent : ce terme les remplace.

### Code de référence

La nouvelle fonction, à porter à l'identique :

```python
def points_etre_senti(db, parfum, c, niveau):
    """Projection voulue par Simon : être senti, dehors comme dedans."""
    P = db["regles_reco"]["score"]["etre_senti"]; SE = db["regles_reco"]["seuils"]
    coef = db["preferences"]["etre_senti"]["coefficients"][niveau]
    pw, T = puissance_utilisee(parfum), c["temperature_c"]
    if c["occasion"] == "bureau" and pw == 4:
        return 0                                        # au bureau : pas de bonus, dosage réduit affiché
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
```

Dans `evaluer`, le bloc « 6. puissance » est remplacé par :

```python
    niveau = niveau_etre_senti or db["preferences"]["etre_senti"]["niveau"]
    d["etre_senti"] = points_etre_senti(db, parfum, c, niveau)
```

`evaluer` et `recommander` prennent un paramètre de plus, `niveau_etre_senti` : le réglage que j'ai choisi dans l'app, sinon celui de la base. Le reste du moteur v2 ne change pas.

## 4. Dans l'app

- **Mes goûts** : un réglage « Être senti » à trois positions (Peu important, Important, Essentiel), sur Essentiel par défaut. Le classement change dès que je le modifie. Il va dans mes données personnelles.
- **Pourquoi ?** : affiche la ligne « Être senti » avec ses points et une raison courte, par exemple « projette fort, et il fait froid dehors » ou « reste près de la peau, et il fait froid dehors ».
- **Carte de proposition** : un petit libellé « Se fait sentir » (puissance 3 ou 4) ou « Près de la peau » (puissance 1 ou 2), selon la puissance utilisée.
- **Journal** : à la question « C'était comment ? », ajoute la réponse « On ne me sentait pas ». Elle propose une règle peau avec les conditions du jour (malus de 15 points, ou l'écarter) et ouvre « Mon impression » pour noter la projection.

## 5. Tests

`tests_moteur` remplace les tests de la 1.2 :

- `points_etre_senti` : les points attendus pour chaque puissance, dans six contextes et deux niveaux.
- `niveaux_etre_senti` : le même scénario avec les trois niveaux de priorité.
- `scenarios` : les quinze situations de la 1.2, recalculées, plus sept situations à Rouen. Pour chacune, le classement complet avec les scores.
- `rouen-11-jour-dehors` et `cas-signale-12-dec` donnent aussi le détail des points de chaque parfum.

Les situations à Rouen :

| Situation | Les 3 propositions (score) | Rang d'Encens Cuivre |
|---|---|---|
| Rouen, 3 °C, soirée dehors | Safari Extreme (153), Grand Soir (152), Oud Royal (146) | 10 |
| Rouen, 5 °C, bureau | Musc Nurāsana (132), Bois Impérial (129), Imagination (122) | 14 |
| Rouen, 17 °C, journée dehors | Musc Nurāsana (139), Maleali (132), Bois Impérial (131) | 15 |
| Rouen, 11 °C, journée dehors, sans occasion (le cas signalé le 16 déc.) | Musc Nurāsana (133), Bois Impérial (122), Maleali (122) | 10 |
| Rouen, 11 °C, quotidien dehors | Musc Nurāsana (148), Bois Impérial (137), Maleali (137) | 14 |
| Rouen, 6 °C, rendez-vous en journée dehors | Musc Nurāsana (141), Liquid Brun (136), Maleali (136) | 12 |
| Rouen, 5 °C, soirée dehors | Safari Extreme (155), Grand Soir (153), Oud Royal (147) | 13 |
| Rouen, 5 °C, soirée détente à l'intérieur | Babycat (134), Ambre Supermassive (131), Élixir de Bronze (125) | 5 |
| Rouen, 7 °C, rendez-vous le soir à l'intérieur | Grand Soir (140), Safari Extreme (140), Musc Nurāsana (139) | 15 |
| Rouen, 8 °C, bureau | Musc Nurāsana (131), Bois Impérial (129), Imagination (122) | 14 |

Selon ma priorité « être senti », à Rouen par 11 °C en journée dehors :

- peu important : Encens Cuivre au rang 4.
- important : Encens Cuivre au rang 6.
- essentiel : Encens Cuivre au rang 10.

Hypothèses : base 1.3.0, grille de goûts par défaut, priorité sur Essentiel, journal vide, aucune impression saisie.

## 6. Critères d'acceptation

- [ ] La base est en version 1.3.0 et passe la validation.
- [ ] Les tests de `tests_moteur` passent, au point près.
- [ ] À Rouen, par 11 °C en journée dehors, Encens Cuivre n'est pas dans les trois propositions.
- [ ] Le soir à l'intérieur, Encens Cuivre reste proposable.
- [ ] À Dubaï par 25 °C avec des rafales à 18 km/h, D'Or Trésor est toujours écarté.
- [ ] Le réglage « Être senti » existe dans « Mes goûts » et change le classement.
- [ ] La ligne « Être senti » apparaît dans « Pourquoi ? ».
- [ ] Mes données d'avant la mise à jour sont intactes.

## 7. Ton compte rendu

Dis-moi ce que le script a modifié, le résultat des tests, et ce que tu as dû interpréter.

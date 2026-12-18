# Olfactothèque — mise à jour 1.5

Les filtres du vestiaire : saison et intensité, qui s'additionnent.

Tu reçois avec ce document `olfactotheque_maj_v1.5.json`. La base doit être en version 1.4.0 : applique d'abord la 1.4 si ce n'est pas fait.

## 0. Ce que je veux

Dans le vestiaire, j'ai une ligne de puces par accords : Tous, Coup de cœur, Frais, Boisé… Je veux en dessous une deuxième ligne pour les saisons, une troisième pour l'intensité, et pouvoir additionner tous ces filtres. Exemple : Coup de cœur + Hiver + Très fort.

## 1. Appliquer la mise à jour

- Même format que les précédentes : `npm run maj -- olfactotheque_maj_v1.5.json`.
- Aucun parfum ne change, le moteur de recommandation non plus. Seuls `echelles` (nouvelle entrée `filtres_vestiaire`) et `meta` changent, par opérations.
- `tests_moteur` est identique à celui de la 1.4. Nouvelle clé `tests_filtres` : si le script ou la validation refuse une clé inconnue, adapte-les pour la ranger à côté de `tests_moteur`.
- Mets à jour le schéma pour `echelles.filtres_vestiaire`, puis lance `npm run valider`.
- Ne touche à aucune de mes données saisies dans l'app.

## 2. L'écran

```
Style      [Tous] [Coup de cœur] [Frais] [Boisé] …
Saison     [Toutes] [Printemps 26] [Été 9] [Automne 34] [Hiver 30]
Intensité  [Toutes] [Léger 6] [Modéré 10] [Fort 14] [Très fort 8]
38 parfums
```

- La ligne Style est celle d'aujourd'hui : garde son look et sa règle pour les familles. Si elle n'accepte qu'un choix à la fois, rends-la multi-choix comme les deux autres.
- Saison et Intensité se placent juste en dessous, avec les mêmes puces. Les libellés viennent de `echelles.filtres_vestiaire`.
- Sur téléphone, chaque ligne tient sur une seule ligne qui défile à l'horizontale. Le nom de la ligne reste visible à gauche.
- Sous les lignes : le nombre de parfums affichés et, dès qu'un filtre est actif, un lien « Effacer les filtres ».
- Sur chaque carte du vestiaire, si ce n'est pas déjà le cas, affiche l'intensité (« Très fort »), suivie de « · ma peau » quand elle vient de mon impression.

## 3. Les règles

- **Entre les lignes : « et ».** Un parfum s'affiche s'il passe chaque ligne où j'ai choisi quelque chose.
- **Dans une même ligne : « ou ».** Automne + Hiver = les parfums d'automne ou d'hiver. Fort + Très fort = puissance 3 ou 4.
- **Coup de cœur** = `perso.appreciation` égale à 5. Il s'ajoute aux familles en « et » : Coup de cœur + Boisé = mes coups de cœur boisés.
- « Tous » / « Toutes » est actif quand rien n'est choisi dans sa ligne. Le toucher vide cette ligne seulement. Toucher une puce active la désélectionne.
- **Saison** : `usage.saisons` du parfum.
- **Intensité** : la puissance utilisée par le moteur, `puissance_utilisee`. Réutilise la fonction du moteur, ne la recopie pas. Quand je note un parfum sur ma peau dans l'app, il change de case tout seul.
- **Compteurs** : chaque puce inactive affiche le nombre de parfums que j'obtiendrais en la touchant. Une puce à 0 est grisée et ne se touche pas.
- **Aucun résultat** : message « Aucun parfum ne coche tous ces filtres », avec un bouton « Effacer les filtres ».
- **Mémoire** : garde mes filtres dans mes données personnelles (stockage local, pas dans la base) et retrouve-les à la prochaine ouverture du vestiaire. Ignore une valeur qui n'existe plus.
- L'ordre des parfums et la présence des huiles ne changent pas.

## 4. Code de référence

Le code de l'app doit donner exactement les mêmes résultats. `style_ok` est la règle que la ligne Style utilise déjà pour les familles.

```python
# -*- coding: utf-8 -*-
# Filtres du vestiaire (mise à jour 1.5). Référence : le code de l'app doit donner exactement les mêmes résultats.

def puissance_utilisee(parfum):                          # inchangée depuis le moteur v4
    peau = parfum["perso"].get("impression_peau") or {}  # l'impression saisie dans l'app passe devant celle de la base
    notes = [peau.get(k) for k in ("sillage_sur_10", "projection_sur_10") if peau.get(k) is not None]
    if not notes:
        return parfum["performance"]["puissance"]
    s = sum(notes) / len(notes)
    return 1 if s <= 6.4 else 2 if s <= 7.4 else 3 if s <= 8.2 else 4


def passe(parfum, filtres, style_ok=None):
    """filtres = {"coup_de_coeur": bool, "styles": [...], "saisons": [...], "intensites": [...]}.
    Lignes en « et » ; choix d'une même ligne en « ou » ; ligne vide = pas de filtre.
    style_ok(parfum, styles) : la règle que l'app utilise déjà pour la ligne Style (familles d'accords)."""
    if filtres.get("coup_de_coeur") and parfum["perso"].get("appreciation") != 5:
        return False
    if filtres.get("styles") and not (style_ok and style_ok(parfum, filtres["styles"])):
        return False
    if filtres.get("saisons") and not set(filtres["saisons"]) & set(parfum["usage"]["saisons"]):
        return False
    if filtres.get("intensites") and puissance_utilisee(parfum) not in filtres["intensites"]:
        return False
    return True


def filtrer(db, filtres, style_ok=None):
    return [p for p in db["parfums"] if passe(p, filtres, style_ok)]   # ordre : celui de l'écran, inchangé


def avec_puce(filtres, ligne, valeur):
    f = {k: (list(v) if isinstance(v, list) else v) for k, v in filtres.items()}
    if ligne == "coup_de_coeur":
        f["coup_de_coeur"] = True
    else:
        f[ligne] = sorted(set(f.get(ligne, [])) | {valeur}, key=str)
    return f


def compteur(db, filtres, ligne, valeur, style_ok=None):
    """Nombre affiché sur une puce inactive : le nombre de parfums si je la touchais."""
    return len(filtrer(db, avec_puce(filtres, ligne, valeur), style_ok))
```

## 5. Tests

`tests_filtres` donne les résultats attendus, sur la base 1.5.0 sans aucune de mes saisies dans l'app (sauf les impressions indiquées dans le scénario). L'ordre attendu est celui de la base : si le vestiaire trie autrement, compare les ensembles.

| Filtres | Nombre | Parfums affichés |
|---|---|---|
| Aucun filtre | 38 | tous les parfums |
| Hiver | 30 | 30 parfums (liste dans le JSON) |
| Hiver + Très fort | 8 | Qurashi Blend Blue, Erba Pura, Kirkè, Musc Nurāsana, Reef 33, Grand Soir, Liquid Brun, Mexican Tobacco |
| Coup de cœur + Hiver + Fort ou Très fort | 5 | Musc Nurāsana, Safari Extreme, Grand Soir, Ambre Supermassive, Babycat |
| Automne ou Hiver | 34 | 34 parfums (liste dans le JSON) |
| Été + Léger | 2 | Afternoon Swim, Huile White Musk |
| Été + Très fort | 1 | Qurashi Blend Blue |
| Printemps + Très fort | 5 | Qurashi Blend Blue, Erba Pura, Kirkè, Musc Nurāsana, Reef 33 |
| Coup de cœur seul | 5 | Musc Nurāsana, Safari Extreme, Grand Soir, Ambre Supermassive, Babycat |
| Coup de cœur + Été (aucun résultat) | 0 | aucun : message « Aucun parfum ne coche tous ces filtres » |
| Hiver + Très fort, après avoir noté Reef 33 sur ma peau (sillage 3, projection 2) | 7 | Qurashi Blend Blue, Erba Pura, Kirkè, Musc Nurāsana, Grand Soir, Liquid Brun, Mexican Tobacco |
| Hiver + Léger, même impression sur Reef 33 | 5 | Reef 33, Huile d'oud Merauke, Huile Oud Al-Haramain, Huile Amber Oud, Huile White Musk |

Compteurs attendus sur les puces :

| État | Nombre affiché sur chaque puce |
|---|---|
| aucun filtre | Printemps 26 · Été 9 · Automne 34 · Hiver 30 · Léger 6 · Modéré 10 · Fort 14 · Très fort 8 · Coup de cœur 5 |
| Hiver choisi | Printemps 38 · Été 35 · Automne 34 · Léger 4 · Modéré 5 · Fort 13 · Très fort 8 · Coup de cœur 5 |

Avec Hiver choisi, la puce Printemps affiche 38 : la toucher ajoute les parfums de printemps aux parfums d'hiver (« ou » dans une même ligne).

## 6. Critères d'acceptation

- [ ] La base est en version 1.5.0 et passe la validation.
- [ ] Les tests de `tests_moteur` passent toujours, et ceux de `tests_filtres` passent, compteurs compris.
- [ ] Je peux combiner les trois lignes, et plusieurs choix dans une même ligne.
- [ ] Quand je note un parfum sur ma peau, il change de case d'intensité sans autre action.
- [ ] Mes filtres sont toujours là quand je rouvre le vestiaire.
- [ ] Mes données d'avant la mise à jour sont intactes.

## 7. Ton compte rendu

Dis-moi ce que le script a modifié, le résultat des tests, comment fonctionnait la ligne Style avant, et ce que tu as dû interpréter.

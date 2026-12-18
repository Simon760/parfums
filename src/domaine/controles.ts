/**
 * Validation du catalogue : le schéma, puis les contrôles de cohérence qu'un schéma
 * ne sait pas exprimer (identifiants croisés, règle de puissance, plages…).
 * Utilisé par `npm run valider` et par les tests.
 */
import { GROUPE_PAR_PARFUM } from "./familles";
import { puissanceAttendue } from "./notes";
import { LIGNES_FILTRES, MOMENTS, OCCASIONS, SAISONS, catalogueSchema, type Catalogue } from "./schema";

export { puissanceAttendue };

export interface RapportValidation {
  ok: boolean;
  erreurs: string[];
  catalogue: Catalogue | null;
}

function memesValeurs(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v) => b.includes(v));
}

export function validerCatalogue(brut: unknown): RapportValidation {
  const lecture = catalogueSchema.safeParse(brut);
  if (!lecture.success) {
    const erreurs = lecture.error.issues.map((i) => {
      const chemin = i.path.length ? i.path.join(".") : "(racine)";
      return `${chemin} : ${i.message}`;
    });
    return { ok: false, erreurs, catalogue: null };
  }

  const db = lecture.data;
  const erreurs: string[] = [];
  const ids = new Set<string>();
  const fichiers = new Set<string>();

  if (db.meta.nombre_de_parfums !== db.parfums.length) {
    erreurs.push(
      `meta.nombre_de_parfums vaut ${db.meta.nombre_de_parfums}, mais la base contient ${db.parfums.length} parfums`,
    );
  }
  if (!memesValeurs(db.echelles.saisons, SAISONS)) erreurs.push("echelles.saisons ne correspond pas aux saisons du schéma");
  if (!memesValeurs(db.echelles.moments, MOMENTS)) erreurs.push("echelles.moments ne correspond pas aux moments du schéma");
  if (!memesValeurs(db.echelles.occasions, OCCASIONS)) {
    erreurs.push("echelles.occasions ne correspond pas aux occasions du schéma");
  }
  // Vestiaire : chaque ligne de filtres s'affiche une fois, et une seule.
  const lignesDeFiltres = db.echelles.filtres_vestiaire.ordre_des_lignes;
  if (new Set(lignesDeFiltres).size !== lignesDeFiltres.length || !memesValeurs(lignesDeFiltres, LIGNES_FILTRES)) {
    erreurs.push("echelles.filtres_vestiaire.ordre_des_lignes doit citer chaque ligne (style, saison, intensite) une seule fois");
  }

  for (const p of db.parfums) {
    const ou = `parfum « ${p.id} »`;
    if (ids.has(p.id)) erreurs.push(`${ou} : id en double`);
    ids.add(p.id);

    if (fichiers.has(p.image.fichier)) erreurs.push(`${ou} : fichier image en double (${p.image.fichier})`);
    fichiers.add(p.image.fichier);
    if (p.image.fichier !== `images/${p.id}.webp`) {
      erreurs.push(`${ou} : image.fichier devrait valoir images/${p.id}.webp`);
    }
    if (p.image.type === "packshot" && !p.image.page_reference) {
      erreurs.push(`${ou} : un packshot doit avoir une page_reference`);
    }

    const t = p.usage.temperature_ideale_c;
    if (t.min >= t.max) erreurs.push(`${ou} : plage de température inversée (${t.min} à ${t.max})`);

    const perf = p.performance;
    if (perf.sillage) {
      const attendue = puissanceAttendue(perf.sillage.note_sur_10);
      if (attendue !== perf.puissance) {
        erreurs.push(
          `${ou} : puissance ${perf.puissance} incohérente avec le sillage ${perf.sillage.note_sur_10} (la règle donne ${attendue})`,
        );
      }
      const preuve = perf.sillage.votes >= 100 ? "communaute" : "communaute_faible";
      if (perf.niveau_preuve !== preuve) {
        erreurs.push(`${ou} : niveau_preuve « ${perf.niveau_preuve} » alors que le sillage compte ${perf.sillage.votes} votes`);
      }
    } else if (perf.niveau_preuve === "communaute" || perf.niveau_preuve === "communaute_faible") {
      erreurs.push(`${ou} : niveau_preuve « ${perf.niveau_preuve} » sans note de sillage`);
    } else if (perf.note_globale) {
      // Sans note de site, la puissance se déduit du sillage de la note globale.
      const attendue = puissanceAttendue(perf.note_globale.sillage_sur_10);
      if (attendue !== perf.puissance) {
        erreurs.push(
          `${ou} : puissance ${perf.puissance} incohérente avec le sillage ${perf.note_globale.sillage_sur_10} de la note globale (la règle donne ${attendue})`,
        );
      }
      if (perf.niveau_preuve !== "synthese_avis") {
        erreurs.push(`${ou} : niveau_preuve « ${perf.niveau_preuve} » alors que la fiche porte une note globale (attendu : synthese_avis)`);
      }
    }
    if (perf.niveau_preuve === "synthese_avis" && !perf.note_globale) {
      erreurs.push(`${ou} : niveau_preuve « synthese_avis » sans note globale`);
    }
    for (const r of p.perso.regles_peau) {
      const si = r.si;
      if (si.temperature_min_c !== undefined && si.temperature_max_c !== undefined && si.temperature_min_c > si.temperature_max_c) {
        erreurs.push(`${ou} : règle peau aux températures inversées (${si.temperature_min_c} à ${si.temperature_max_c})`);
      }
    }
    if (p.perso.appreciation === null && p.perso.appreciation_source !== null) {
      erreurs.push(`${ou} : appreciation_source renseignée sans appréciation`);
    }
    if (perf.tenue_heures && perf.tenue_heures.min > perf.tenue_heures.max) {
      erreurs.push(`${ou} : tenue_heures inversée`);
    }

    const py = p.pyramide;
    if (py.structure === "pyramide" && !(py.tete.length && py.coeur.length && py.fond.length)) {
      erreurs.push(`${ou} : structure « pyramide » mais un étage est vide`);
    }
    if (py.structure === "notes_cles" && !py.notes_cles.length) {
      erreurs.push(`${ou} : structure « notes_cles » sans notes clés`);
    }
    if (py.structure === "notes_cles" && (py.tete.length || py.coeur.length || py.fond.length)) {
      erreurs.push(`${ou} : structure « notes_cles » mais des étages sont remplis`);
    }

    if ((p.perso.statut === "dupe") !== (p.perso.dupe !== null)) {
      erreurs.push(`${ou} : perso.statut et le bloc perso.dupe ne concordent pas`);
    }
    if (p.format === "huile" && p.perso.reco !== "base_layering") {
      erreurs.push(`${ou} : une huile doit avoir perso.reco = « base_layering »`);
    }
    if (!GROUPE_PAR_PARFUM[p.id]) {
      erreurs.push(`${ou} : aucune grande famille dans src/domaine/familles.ts`);
    }
  }

  for (const idGroupe of Object.keys(GROUPE_PAR_PARFUM)) {
    if (!ids.has(idGroupe)) erreurs.push(`familles.ts : « ${idGroupe} » n'existe pas dans le catalogue`);
  }

  const paires = new Set<string>();
  const idsCombo = new Set<string>();
  for (const c of db.layerings.combos) {
    const ou = `layering « ${c.id} »`;
    if (idsCombo.has(c.id)) erreurs.push(`${ou} : id en double`);
    idsCombo.add(c.id);
    if (!ids.has(c.base)) erreurs.push(`${ou} : base inconnue « ${c.base} »`);
    if (!ids.has(c.dessus)) erreurs.push(`${ou} : dessus inconnu « ${c.dessus} »`);
    if (c.base === c.dessus) erreurs.push(`${ou} : un parfum ne se superpose pas à lui-même`);
    if (c.id !== `${c.base}__${c.dessus}`) erreurs.push(`${ou} : l'id devrait valoir ${c.base}__${c.dessus}`);
    const paire = [c.base, c.dessus].sort().join(" + ");
    if (paires.has(paire)) erreurs.push(`${ou} : la paire ${paire} existe déjà`);
    paires.add(paire);
    if (c.statut !== "a_eviter" && !(c.accord_resultant && c.comment && c.quand)) {
      erreurs.push(`${ou} : accord_resultant, comment et quand sont requis hors « a_eviter »`);
    }
  }

  // Moteur : bandes de température jointives, seuils de vent croissants.
  const bandes = db.regles_reco.bandes_temperature_c;
  bandes.forEach((b, i) => {
    const suivante = bandes[i + 1];
    if (i === 0 && b.min !== undefined) erreurs.push(`regles_reco : la première bande (« ${b.id} ») ne doit pas avoir de minimum`);
    if (!suivante && b.max !== undefined) erreurs.push(`regles_reco : la dernière bande (« ${b.id} ») ne doit pas avoir de maximum`);
    if (suivante && b.max !== suivante.min) erreurs.push(`regles_reco : les bandes « ${b.id} » et « ${suivante.id} » ne se touchent pas`);
  });
  // Le juste milieu par occasion : un parfum écarté doit l'être avec sa raison.
  const senti = db.regles_reco.score.etre_senti;
  for (const [occasion, table] of Object.entries(senti.par_occasion)) {
    const ecarte = Object.values(table).some((points) => points === null);
    if (ecarte && !senti.exclusion_raison[occasion as keyof typeof senti.exclusion_raison]) {
      erreurs.push(`regles_reco.score.etre_senti : « ${occasion} » écarte une puissance sans raison dans exclusion_raison`);
    }
  }
  const vent = db.regles_reco.seuils.vent;
  if (vent.sensible.vent_moyen_kmh >= vent.fort.vent_moyen_kmh || vent.sensible.rafales_kmh >= vent.fort.rafales_kmh) {
    erreurs.push("regles_reco.seuils.vent : le seuil « sensible » doit être sous le seuil « fort »");
  }

  // Goûts : la grille couvre chaque famille dans chaque bande, et rien d'autre.
  const pr = db.preferences;
  const familles = Object.keys(pr.familles_de_gout);
  if (!memesValeurs(pr.bandes, bandes.map((b) => b.id))) erreurs.push("preferences.bandes ne correspond pas aux bandes de regles_reco");
  if (!memesValeurs(Object.keys(pr.grille), familles)) erreurs.push("preferences.grille ne couvre pas exactement les familles de goût");
  for (const [famille, ligne] of Object.entries(pr.grille)) {
    if (!memesValeurs(Object.keys(ligne), pr.bandes)) erreurs.push(`preferences.grille.${famille} ne couvre pas exactement les bandes`);
  }
  const familleDe = new Map<string, string>();
  for (const [famille, f] of Object.entries(pr.familles_de_gout)) {
    for (const accord of f.accords) {
      if (familleDe.has(accord)) erreurs.push(`preferences : l'accord « ${accord} » est rangé dans deux familles (${familleDe.get(accord)} et ${famille})`);
      if (pr.accords_ignores.includes(accord)) erreurs.push(`preferences : l'accord « ${accord} » est à la fois rangé et ignoré`);
      familleDe.set(accord, famille);
    }
  }
  const idsModificateurs = new Set<string>();
  for (const m of pr.modificateurs) {
    if (idsModificateurs.has(m.id)) erreurs.push(`preferences.modificateurs : id en double « ${m.id} »`);
    idsModificateurs.add(m.id);
    for (const famille of Object.keys(m.deltas)) {
      if (!familles.includes(famille)) erreurs.push(`preferences.modificateurs « ${m.id} » : famille inconnue « ${famille} »`);
    }
  }

  const sat = db.layerings.regles.saturation_ambroxan;
  for (const idSat of sat.ids) {
    if (!ids.has(idSat)) erreurs.push(`saturation_ambroxan : id inconnu « ${idSat} »`);
  }

  return { ok: erreurs.length === 0, erreurs, catalogue: db };
}

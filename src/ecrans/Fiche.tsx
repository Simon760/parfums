import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { catalogue, combosDe, parfumParId, parfumParLibelle } from "../domaine/catalogue";
import { groupeDe } from "../domaine/familles";
import { CONTEXTES_DOSAGE, FACTEURS_CLIMAT, MOMENTS, OCCASIONS, SAISONS } from "../domaine/listes";
import { ecartAvecLesAvis, noteDesAvis, noteRetenue, notesPeauDe, puissanceUtilisee, type Critere, type NotesPeau } from "../domaine/notes";
import { plageDuLieu } from "../domaine/reco";
import { conditionsEnClair, effetEnClair } from "../domaine/regles";
import type { Appreciation, Combo, EffetClimat, FacteurClimat, Parfum, ReglePeau } from "../domaine/schema";
import {
  demiPoint,
  LIBELLE_DOSAGE,
  LIBELLE_EFFET,
  LIBELLE_FACTEUR,
  LIBELLE_MOMENT,
  LIBELLE_OCCASION,
  LIBELLE_SAISON,
  nombre,
  plage,
} from "../domaine/texte";
import { ajouterRegle, decalageDe, modifierRegle, noterAppreciation, retirerImpression, retirerRegle, usePerso, type FicheImpression, type FicheRegle } from "../etat/perso";
import { changerPhoto, photosPerso, retirerPhoto } from "../etat/photos";
import { dateLocale, releves, villeCourante, villes } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Lien, retour } from "../routeur";
import { Badge, BoutonRond, EtiquetteNature, NonRenseigne, PastilleFamille, Section, Source } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { aUnePhoto, Flacon } from "../ui/Flacon";
import { OuEstCeFlacon } from "../ui/Flacons";
import { IcAppareil, IcDroite, IcExterne, IcFlocon, IcGauche, IcGoutte, IcInfo, IcPlus, IcSoleil, IcVent } from "../ui/Icones";
import { dateEnClair, dosageEnClair, milliers } from "../ui/outils";
import { ChoixAppreciation, FeuilleImpression, FeuilleRegle, libelleAppreciation, type JourImpression } from "../ui/Perso";

/** La ville du moment, et sa température si elle a été relevée aujourd'hui : le contexte d'une impression notée depuis la fiche. */
function useJourCourant(): JourImpression {
  const idVille = useStock(villeCourante);
  const ville = useStock(villes).find((v) => v.id === idVille);
  const releve = useStock(releves)[idVille];
  const duJour = releve && dateLocale(new Date(releve.le)) === dateLocale();
  return { ville: ville?.nom ?? null, temperature: duJour ? releve.temperature : null };
}

export function Fiche({ id }: { id: string }) {
  const p = parfumParId(id);
  const maPhoto = useStock(photosPerso)[id];
  const [feuillePhoto, setFeuillePhoto] = useState(false);
  const [feuilleImpression, setFeuilleImpression] = useState(false);
  const [feuilleGlobale, setFeuilleGlobale] = useState(false);
  const [defile, setDefile] = useState(false);
  const vue = usePerso();
  const jour = useJourCourant();

  // La barre du haut se voile et porte le nom une fois le flacon passé.
  useEffect(() => {
    const suivre = () => setDefile(window.scrollY > Math.min(window.innerWidth * 0.9, 400));
    suivre();
    window.addEventListener("scroll", suivre, { passive: true });
    return () => window.removeEventListener("scroll", suivre);
  }, []);

  if (!p) {
    return (
      <div className="px-7 pt-[calc(env(safe-area-inset-top)+5rem)] text-center">
        <p className="nom text-[26px]">Parfum introuvable</p>
        <p className="mt-3 text-[14.5px] text-texte-2">Ce parfum n'est pas, ou n'est plus, dans la collection.</p>
        <Lien vers="/vestiaire" className="presse mt-7 inline-flex min-h-[52px] items-center rounded-full bg-encre px-7 text-[15px] font-bold text-sur-encre">
          Retour au vestiaire
        </Lien>
      </div>
    );
  }
  const groupe = groupeDe(p.id);
  const e = catalogue.echelles;
  const perf = p.performance;
  // Mes notes passent devant celles des avis, critère par critère.
  const peau = notesPeauDe(p, vue.notes[p.id]);
  const puissance = puissanceUtilisee(p, peau);
  const mienne = vue.appreciation[p.id] ?? null;
  const appreciation = mienne ?? p.perso.appreciation;
  const noter = () => setFeuilleImpression(true);

  return (
    <article className="pb-8">
      {/* Barre du haut : retour, nom (une fois le flacon passé), photo. */}
      <div className="fixed inset-x-0 top-0 z-30">
        <div className={`barre-haut absolute inset-0 transition-opacity duration-300 ${defile ? "opacity-100" : "opacity-0"}`} aria-hidden />
        <div className="relative mx-auto flex max-w-xl items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.6rem)] pb-2.5">
          <BoutonRond libelle="Retour" surImage={!defile} onClick={() => retour("/vestiaire")}>
            <IcGauche taille={20} />
          </BoutonRond>
          <p className={`nom min-w-0 flex-1 truncate text-center text-[17px] transition-opacity duration-300 ${defile ? "opacity-100" : "opacity-0"}`} aria-hidden={!defile}>
            {p.nom}
          </p>
          <BoutonRond libelle="Changer la photo" surImage={!defile} onClick={() => setFeuillePhoto(true)}>
            <IcAppareil taille={19} />
          </BoutonRond>
        </div>
      </div>

      {/* 1. Photo et identité */}
      <div className="relative">
        <Flacon parfum={p} prioritaire nue flotte className="h-[min(118vw,62dvh)] [--marge:22%_22%_21%] [--scene-halo:60%]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-24 bg-linear-to-t from-fond to-transparent" />
        {!maPhoto && !aUnePhoto(p) && (
          <p className="absolute inset-x-0 bottom-14 z-[3] px-8 text-center text-[11px] font-medium text-sourdine">
            Visuel de remplacement, en attendant la photo du flacon
          </p>
        )}
      </div>

      <div className="relative z-[3] -mt-7 px-5">
        <header>
          <p className="surtitre">{p.marque}</p>
          <h1 className="nom mt-2 text-[38px]">{p.nom}</h1>
          {p.ligne && <p className="mt-3 text-[14px] text-texte-2">{p.ligne}</p>}
          <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] font-medium text-texte-2">
            <span>{p.concentration}</span>
            <span className="text-sourdine">·</span>
            <span>{p.annee ?? <NonRenseigne>année non renseignée</NonRenseigne>}</span>
            <span className="text-sourdine">·</span>
            <PastilleFamille idParfum={p.id} />
          </p>
          <p className="mt-1.5 text-[13.5px] text-texte-2">
            {p.parfumeurs.length ? p.parfumeurs.join(", ") : <NonRenseigne>parfumeur non renseigné</NonRenseigne>}
          </p>
          <p className="mt-1 text-[12.5px] text-sourdine first-letter:uppercase">{p.famille}</p>

          <div className="mt-5 flex flex-wrap gap-1.5">
            {p.perso.statut === "dupe" && <Badge ton="plein">Dupe</Badge>}
            {appreciation === 5 && <Badge ton="accent">Coup de cœur</Badge>}
            {p.format === "huile" && <Badge ton="accent">Huile, base de layering</Badge>}
            {p.perso.reco === "en_pause" && <Badge ton="mauvais">En pause</Badge>}
            <Badge ton={p.fiabilite.niveau === "haute" ? "bon" : p.fiabilite.niveau === "faible" ? "mauvais" : "neutre"}>
              Fiabilité {p.fiabilite.niveau}
            </Badge>
          </div>
        </header>

        {/* Mon appréciation, de 1 à 5 : elle remplace l'ancien « favori ». */}
        <section className="mt-7" aria-label="Mon appréciation">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="surtitre">Mon appréciation</h2>
            <p className={`text-[13.5px] font-bold ${appreciation ? "text-accent-fort" : "font-medium text-sourdine italic"}`}>
              {appreciation ? libelleAppreciation(appreciation) : "pas encore donnée"}
            </p>
          </div>
          <ChoixAppreciation valeur={appreciation} onChange={(n: Appreciation) => noterAppreciation(p.id, n === mienne ? null : n)} />
          {mienne === null && p.perso.appreciation !== null && (
            <p className="mt-2.5 text-[12px] leading-snug text-sourdine">
              Valeur de la base{p.perso.appreciation_source ? `, d'après : ${p.perso.appreciation_source.replace(/\.$/, "")}` : ""}. Touche une note pour donner la tienne.
            </p>
          )}
        </section>

        {/* Mes flacons ici : où est celui-ci, et le bouton rapide « Je l'ai avec moi ». */}
        <OuEstCeFlacon parfum={p} />

        {/* Mon impression sur ma peau : avant les notes des sites. */}
        <MonImpression p={p} peau={peau} impressions={vue.impressions[p.id] ?? []} onNoter={noter} />

        {/* L'essentiel en un coup d'œil : les mêmes chiffres que la rubrique Performance, plus bas. */}
        <dl className="mt-3 grid grid-cols-4 divide-x divide-trait rounded-[26px] bg-surface py-4 text-center">
          <ChiffreNote terme="Tenue" p={p} critere="tenue" peau={peau} />
          <ChiffreNote terme="Sillage" p={p} critere="sillage" peau={peau} />
          <Chiffre terme="Puissance" valeur={String(puissance)} unite={puissance !== perf.puissance ? "sur ma peau" : "/ 4"} />
          <Chiffre
            terme="Durée"
            valeur={
              perf.tenue_heures
                ? perf.tenue_heures.min === perf.tenue_heures.max
                  ? String(perf.tenue_heures.min)
                  : `${perf.tenue_heures.min}–${perf.tenue_heures.max}`
                : null
            }
            unite="heures"
          />
        </dl>

        {p.perso.dupe && (
          <Note>
            <strong className="font-bold text-texte">Dupe de {p.perso.dupe.de}.</strong> {p.perso.dupe.avertissement}
          </Note>
        )}
        {p.alerte_muscs && (
          <Note>
            Parfum porté par les muscs : certaines personnes les perçoivent mal. À juger sur peau, et demander l'avis
            de quelqu'un.
          </Note>
        )}

        {/* 2. Pyramide */}
        <Section titre={p.pyramide.structure === "pyramide" ? "Pyramide" : "Notes clés"} nature="source">
          {p.pyramide.structure === "pyramide" ? (
            <div className="grid justify-items-center gap-1.5">
              <Etage nom="Tête" notes={p.pyramide.tete} largeur="74%" couleur={groupe.couleur} force={14} />
              <Etage nom="Cœur" notes={p.pyramide.coeur} largeur="87%" couleur={groupe.couleur} force={22} />
              <Etage nom="Fond" notes={p.pyramide.fond} largeur="100%" couleur={groupe.couleur} force={32} />
            </div>
          ) : (
            <Etage nom="Notes clés" notes={p.pyramide.notes_cles} largeur="100%" couleur={groupe.couleur} force={22} />
          )}
          {p.pyramide.structure === "pyramide" && p.pyramide.notes_cles.length > 0 && (
            <p className="mt-4 text-[13px] leading-snug text-texte-2">
              <span className="text-sourdine">Notes clés selon la marque : </span>
              {p.pyramide.notes_cles.join(", ")}.
            </p>
          )}
          {p.pyramide.variantes && <p className="mt-3 text-[13px] leading-snug text-texte-2">{p.pyramide.variantes}</p>}
          <Source>Source : {p.pyramide.source}</Source>
        </Section>

        {/* 3. Accords */}
        <Section titre="Accords" nature="source">
          <ol className="grid grid-cols-1 gap-1.5">
            {p.accords.map((a, i) => (
              <li
                key={a}
                className="remplit flex h-10 items-center rounded-full px-4 text-[13.5px] font-semibold first-letter:uppercase"
                style={{
                  width: `${Math.max(46, 100 - i * (54 / Math.max(1, p.accords.length - 1)))}%`,
                  background: `linear-gradient(90deg, color-mix(in oklab, ${groupe.couleur} ${Math.max(18, 58 - i * 8)}%, transparent), color-mix(in oklab, ${groupe.couleur} ${Math.max(6, 22 - i * 3)}%, transparent))`,
                  animationDelay: `${i * 55}ms`,
                }}
              >
                {a}
              </li>
            ))}
          </ol>
          <Source>Du plus au moins dominant ; la longueur indique le rang, pas un pourcentage. {p.accords_source}.</Source>
        </Section>

        {/* 4. Description */}
        <Section titre="Description" sansPanneau>
          <p className="text-[16px] leading-[1.6] text-texte-2">{p.description}</p>
        </Section>

        {/* 5. Performance */}
        <Section titre="Performance" nature="source">
          <div className="grid grid-cols-2 gap-3">
            <Cadran titre="Tenue" p={p} critere="tenue" peau={peau} />
            <Cadran titre="Sillage" p={p} critere="sillage" peau={peau} />
          </div>
          {perf.note_globale && (
            <button
              type="button"
              onClick={() => setFeuilleGlobale(true)}
              className="presse mt-3 flex w-full items-center gap-3 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] leading-snug font-bold">
                  Note globale · synthèse de {perf.note_globale.avis_pris_en_compte} avis
                </span>
                <span className="mt-1 block text-[12.5px] leading-snug text-texte-2">
                  Confiance {perf.note_globale.confiance}
                  {perf.note_globale.confiance === "faible" && " · à confirmer sur ta peau"}
                </span>
                <span className="mt-1 block text-[12px] leading-snug text-sourdine">Ce n'est pas la note d'un site. Touche pour lire le résumé et les sources.</span>
              </span>
              <IcDroite taille={16} className="shrink-0 text-sourdine" />
            </button>
          )}
          {!noteDesAvis(p, "tenue") && !noteDesAvis(p, "sillage") && (
            <div className="mt-3 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5">
              <p className="text-[14px] font-bold">Aucun avis trouvé</p>
              <p className="mt-1 text-[12.5px] leading-snug text-texte-2">
                Aucune note n'est inventée. Donne ton impression : c'est elle qui comptera, à l'écran comme dans les propositions.
              </p>
              <button type="button" onClick={noter} className="presse mt-3 min-h-11 rounded-full bg-encre px-5 text-[13.5px] font-bold text-sur-encre">
                Donner mon impression
              </button>
            </div>
          )}
          <dl className="mt-5 grid grid-cols-1 divide-y divide-trait border-t border-trait text-[14px]">
            <Ligne terme="Durée">
              {perf.tenue_heures ? (
                <>
                  {perf.tenue_heures.min === perf.tenue_heures.max
                    ? `${perf.tenue_heures.min} h`
                    : `${perf.tenue_heures.min} à ${perf.tenue_heures.max} h`}
                  <span className="text-sourdine"> ({perf.tenue_heures.source})</span>
                </>
              ) : (
                <NonRenseigne />
              )}
            </Ligne>
            <Ligne terme="Projection">
              {perf.projection}
              {peau?.projection != null && (
                <span className="mt-1 block font-bold text-accent-fort">
                  {demiPoint(peau.projection)} / 10 <span className="font-medium">sur ma peau</span>
                </span>
              )}
            </Ligne>
            <Ligne terme="Puissance">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="flex gap-1" role="img" aria-label={`Puissance ${puissance} sur 4`}>
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={`size-2.5 rounded-full ${n <= puissance ? "bg-accent-fort" : "bg-surface-2"}`} />
                  ))}
                </span>
                <span>{e.puissance[String(puissance) as "1" | "2" | "3" | "4"]}</span>
                {perf.niveau_preuve === "estimation" && puissance === perf.puissance && <Badge ton="pointille">À confirmer sur peau</Badge>}
              </span>
              {puissance !== perf.puissance && (
                <span className="mt-1.5 block text-[12.5px] leading-snug text-accent-fort">
                  Recalculée d'après mon sillage et ma projection. Sur la fiche : {perf.puissance} sur 4.
                </span>
              )}
            </Ligne>
          </dl>
          {perf.commentaire && <p className="mt-3 text-[13px] leading-snug text-texte-2">{perf.commentaire}</p>}
          <Source>Niveau de preuve : {e.niveau_preuve[perf.niveau_preuve]}</Source>
        </Section>

        {/* 6. Quand le porter */}
        <Section titre="Quand le porter" nature="reco">
          <Groupe titre="Saisons">
            {SAISONS.map((s) => (
              <Etat key={s} actif={p.usage.saisons.includes(s)}>
                {LIBELLE_SAISON[s]}
              </Etat>
            ))}
          </Groupe>
          <Groupe titre="Moments">
            {MOMENTS.map((m) => (
              <Etat key={m} actif={p.usage.moments.includes(m)}>
                {LIBELLE_MOMENT[m]}
              </Etat>
            ))}
          </Groupe>
          <Groupe titre="Occasions">
            {OCCASIONS.filter((o) => p.usage.occasions.includes(o)).map((o) => (
              <Etat key={o} actif>
                {LIBELLE_OCCASION[o]}
              </Etat>
            ))}
          </Groupe>

          <p className="surtitre mt-7">Température idéale</p>
          <Reglette min={p.usage.temperature_ideale_c.min} max={p.usage.temperature_ideale_c.max} />

          <p className="surtitre mt-7">Face au climat</p>
          <ul className="mt-3 grid grid-cols-4 gap-1.5">
            {FACTEURS_CLIMAT.map((f) => (
              <Picto key={f} facteur={f} effet={p.usage.climat[f]} />
            ))}
          </ul>
          <p className="mt-4 text-[14px] leading-snug text-texte-2">{p.usage.conseil_climat}</p>

          <p className="surtitre mt-7">Dosage</p>
          <dl className="mt-1.5 grid grid-cols-1 divide-y divide-trait text-[14px]">
            {CONTEXTES_DOSAGE.map((c) => (
              <div key={c} className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-texte-2">{LIBELLE_DOSAGE[c]}</dt>
                <dd className="shrink-0 text-right font-bold">{dosageEnClair(p.usage.dosage_sprays[c])}</dd>
              </div>
            ))}
          </dl>
          <p className="surtitre mt-5">Zones</p>
          <p className="mt-2 text-[14px] text-texte-2 first-letter:uppercase">{p.usage.zones}</p>
        </Section>

        {/* 7. Mes règles */}
        <MesRegles p={p} regles={vue.regles[p.id] ?? []} temperatureDuJour={jour.temperature} />

        {/* 8. Layering */}
        <Layerings parfum={p} />

        {/* 9. Proches et original */}
        {(p.proches.length > 0 || p.perso.dupe) && (
          <Section titre="Proches" nature="source">
            {p.proches.length > 0 && (
              <ul className="grid grid-cols-1 divide-y divide-trait">
                {p.proches.map((x) => {
                  const dansLaCollection = parfumParLibelle(x.nom);
                  const lie = dansLaCollection && dansLaCollection.id !== p.id ? dansLaCollection : null;
                  return (
                    <li key={x.nom} className="py-3 text-[14.5px] leading-snug first:pt-0 last:pb-0">
                      {lie ? (
                        <Lien vers={`/parfum/${lie.id}`} className="presse inline-flex items-center gap-1 font-bold text-accent-fort">
                          {x.nom} <IcDroite taille={14} />
                        </Lien>
                      ) : (
                        <span className="font-bold">{x.nom}</span>
                      )}
                      <span className="mt-0.5 block text-[12px] text-sourdine">Selon : {x.source}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {p.perso.dupe && (
              <div className={p.proches.length ? "mt-4 border-t border-trait pt-4" : ""}>
                <p className="surtitre">Original à acheter</p>
                <p className="nom mt-2 text-[18px]">{p.perso.dupe.de}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-texte-2">
                  Remplacement : {p.perso.dupe.remplacement_par_original}
                  {p.perso.dupe.fournisseur_ref && ` · référence du dupe : ${p.perso.dupe.fournisseur_ref}`}
                </p>
              </div>
            )}
          </Section>
        )}

        {/* 10. Sources et points à vérifier */}
        <Section titre="Sources" nature="source">
          {p.sources.length ? (
            <ul className="grid grid-cols-1 divide-y divide-trait">
              {p.sources.map((s, i) => (
                <li key={s + i}>
                  <a
                    href={s}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="presse flex min-h-12 items-center justify-between gap-3 text-[14.5px] font-semibold"
                  >
                    <span className="truncate">{new URL(s).hostname.replace(/^www\d?\./, "")}</span>
                    <IcExterne taille={16} className="shrink-0 text-sourdine" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-texte-2">Aucune source publique : les informations viennent de mes indications.</p>
          )}
          <p className="mt-3.5 text-[13px] leading-snug text-texte-2">{p.fiabilite.commentaire}</p>
          {p.fiabilite.a_verifier.length > 0 && (
            <div className="mt-4 border-t border-trait pt-4">
              <p className="surtitre">À vérifier</p>
              <ul className="mt-2.5 grid grid-cols-1 gap-2 text-[14px] leading-snug text-texte-2">
                {p.fiabilite.a_verifier.map((x) => (
                  <li key={x} className="flex gap-2.5">
                    <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Source>Fiche vérifiée le {dateEnClair(p.verifie_le)}.</Source>
        </Section>
      </div>

      {feuillePhoto && <FeuillePhoto parfum={p} onFermer={() => setFeuillePhoto(false)} />}
      {feuilleImpression && <FeuilleImpression parfum={p} jour={jour} onFermer={() => setFeuilleImpression(false)} />}
      {feuilleGlobale && <FeuilleNoteGlobale parfum={p} onFermer={() => setFeuilleGlobale(false)} />}
    </article>
  );
}

/** « Changer la photo » : ma photo est rangée sur le téléphone et remplace le visuel officiel. */
function FeuillePhoto({ parfum, onFermer }: { parfum: Parfum; onFermer: () => void }) {
  const maPhoto = useStock(photosPerso)[parfum.id];
  const champ = useRef<HTMLInputElement>(null);
  const [etat, setEtat] = useState<"repos" | "charge" | "erreur">("repos");

  const choisir = async (fichier: File | undefined) => {
    if (!fichier) return;
    setEtat("charge");
    try {
      await changerPhoto(parfum.id, fichier);
      onFermer();
    } catch {
      setEtat("erreur");
    }
  };

  return (
    <Feuille titre="Photo du flacon" onFermer={onFermer}>
      <div className="flex items-center gap-4">
        <Flacon parfum={parfum} vignette className="size-[92px] shrink-0 rounded-[24px]" />
        <p className="text-[13.5px] leading-snug text-texte-2">
          {maPhoto
            ? "C'est ta photo qui s'affiche pour ce parfum."
            : aUnePhoto(parfum)
              ? "C'est le visuel officiel qui s'affiche. Ta photo peut le remplacer."
              : "Pas encore de photo : c'est un flacon dessiné qui s'affiche en attendant."}{" "}
          Ta photo reste sur ce téléphone.
        </p>
      </div>
      <input ref={champ} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(ev) => void choisir(ev.target.files?.[0])} />
      {etat === "erreur" && <p className="mt-4 text-[13.5px] text-mauvais">Cette image n'a pas pu être lue. Essaie avec une autre.</p>}
      <div className="mt-6 grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={() => champ.current?.click()}
          disabled={etat === "charge"}
          className="presse inline-flex min-h-14 items-center justify-center gap-2.5 rounded-full bg-encre text-[15px] font-bold text-sur-encre disabled:opacity-50"
        >
          <IcAppareil taille={19} />
          {etat === "charge" ? "Enregistrement…" : maPhoto ? "Changer la photo" : "Prendre ou choisir une photo"}
        </button>
        {maPhoto && (
          <button
            type="button"
            onClick={() => void retirerPhoto(parfum.id).then(onFermer)}
            className="presse min-h-14 rounded-full bg-surface-2 text-[15px] font-bold"
          >
            {aUnePhoto(parfum) ? "Revenir au visuel officiel" : "Retirer ma photo"}
          </button>
        )}
      </div>
    </Feuille>
  );
}

function Chiffre({ terme, valeur, unite, vide = "non renseigné" }: { terme: string; valeur: string | null; unite: string; vide?: string }) {
  return (
    <div className="min-w-0 px-1">
      <dt className="surtitre text-[9.5px]!">{terme}</dt>
      <dd className="mt-2">
        <span className={`nom block text-[20px] tabular-nums ${valeur === null ? "text-sourdine" : ""}`}>{valeur ?? "–"}</span>
        <span className="mt-1 block text-[10.5px] font-medium text-sourdine">{valeur === null ? vide : unite}</span>
      </dd>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="mt-3 flex gap-3 rounded-[22px] bg-surface p-4 text-[13.5px] leading-snug text-texte-2">
      <IcInfo taille={18} className="mt-px shrink-0 text-accent-fort" />
      <span>{children}</span>
    </p>
  );
}

function Etage({ nom, notes, largeur, couleur, force }: { nom: string; notes: string[]; largeur: string; couleur: string; force: number }) {
  return (
    <div
      className="rounded-[22px] px-3 py-3.5 text-center"
      style={{ width: largeur, background: `color-mix(in oklab, ${couleur} ${force}%, transparent)` }}
    >
      <p className="surtitre text-texte-2!">{nom}</p>
      <ul className="mt-2.5 flex flex-wrap justify-center gap-1.5">
        {notes.map((n) => (
          <li key={n} className="rounded-full bg-fond/40 px-3 py-1.5 text-[13px] leading-tight font-medium first-letter:uppercase">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Un chiffre de la bande du haut, pour la tenue ou le sillage : la note retenue et d'où elle vient. */
function ChiffreNote({ terme, p, critere, peau }: { terme: string; p: Parfum; critere: Critere; peau: NotesPeau | null }) {
  const note = noteRetenue(p, critere, peau);
  if (!note) return <Chiffre terme={terme} valeur={null} unite="" vide="aucun avis" />;
  if (note.origine === "peau") return <Chiffre terme={terme} valeur={demiPoint(note.valeur)} unite="sur ma peau" />;
  if (note.origine === "globale") return <Chiffre terme={terme} valeur={`≈ ${demiPoint(note.valeur)}`} unite="note globale" />;
  return <Chiffre terme={terme} valeur={nombre(note.valeur, 1)} unite="/ 10" />;
}

/** Ce que disent les avis, en une ligne : « 7,4 · Parfumo · 164 votes », « ≈ 7 · note globale », ou rien. */
function avisEnClair(p: Parfum, critere: Critere): string {
  const avis = noteDesAvis(p, critere);
  if (!avis) return "Aucun avis trouvé";
  if (avis.origine === "globale") return `Note globale : ≈ ${demiPoint(avis.valeur)}`;
  return `Avis : ${nombre(avis.valeur, 1)} · ${avis.source} · ${milliers(avis.votes ?? 0)} votes`;
}

const LONGUEUR_ARC = Math.PI * 46;
/** Vingt et un points le long du demi-cercle, un par demi-point : le tracé d'une note globale. */
const POINTS_ARC = Array.from({ length: 21 }, (_, i) => {
  const angle = Math.PI * (1 - i / 20);
  return { valeur: i / 2, x: 60 + 46 * Math.cos(angle), y: 60 - 46 * Math.sin(angle) };
});

/**
 * Cadran en demi-cercle d'une note de tenue ou de sillage. Trois tracés, pour ne jamais les confondre :
 * ma note sur ma peau (arc plein, ambre), la note d'un site (arc plein, clair) et la note globale,
 * synthèse d'avis (arc en pointillé, précédée de « ≈ »).
 */
function Cadran({ titre, p, critere, peau }: { titre: string; p: Parfum; critere: Critere; peau: NotesPeau | null }) {
  const note = noteRetenue(p, critere, peau);
  const origine = note?.origine;
  return (
    <div className="rounded-[22px] bg-fond/35 px-3 pt-4 pb-3.5 text-center">
      <div className="relative mx-auto w-full max-w-[150px]">
        <svg viewBox="0 0 120 66" className="block w-full" aria-hidden>
          {origine === "globale" ? (
            POINTS_ARC.map((pt) => (
              <circle key={pt.valeur} cx={pt.x} cy={pt.y} r={pt.valeur <= note!.valeur ? 2.6 : 1.6} fill={pt.valeur <= note!.valeur ? "var(--texte-2)" : "var(--verre-2)"} />
            ))
          ) : (
            <>
              <path d="M14 60a46 46 0 0 1 92 0" fill="none" stroke="var(--verre-2)" strokeWidth="6" strokeLinecap="round" />
              {note && (
                <path
                  d="M14 60a46 46 0 0 1 92 0"
                  fill="none"
                  stroke={origine === "peau" ? "var(--accent)" : "var(--accent-fort)"}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${(note.valeur / 10) * LONGUEUR_ARC} ${LONGUEUR_ARC}`}
                  className="trace"
                  style={{ "--longueur": LONGUEUR_ARC } as CSSProperties}
                />
              )}
            </>
          )}
        </svg>
        <p className={`nom absolute inset-x-0 bottom-0 text-[26px] tabular-nums ${note ? "" : "text-sourdine"}`}>
          {!note ? "–" : origine === "site" ? nombre(note.valeur, 1) : origine === "globale" ? `≈ ${demiPoint(note.valeur)}` : demiPoint(note.valeur)}
        </p>
      </div>
      <p className="surtitre mt-2.5">{titre}</p>
      <p className="mt-1.5 text-[11.5px] leading-snug text-sourdine">
        {!note ? (
          "Aucun avis trouvé"
        ) : origine === "peau" ? (
          <>
            <span className="font-bold text-accent-fort">sur ma peau</span>
            <span className="mt-1 block">{avisEnClair(p, critere)}</span>
          </>
        ) : origine === "globale" ? (
          <>
            sur 10 · note globale
            <span className="block">synthèse d'avis, pas la note d'un site</span>
          </>
        ) : (
          <>
            sur 10 · {milliers(note.votes ?? 0)} votes
            <span className="block">{note.source}</span>
          </>
        )}
      </p>
    </div>
  );
}

/** Le résumé et les sources d'une note globale : une synthèse d'avis, jamais la note d'un site. */
function FeuilleNoteGlobale({ parfum, onFermer }: { parfum: Parfum; onFermer: () => void }) {
  const g = parfum.performance.note_globale;
  const echelle = catalogue.echelles.note_globale;
  if (!g) return null;
  return (
    <Feuille titre="Note globale" onFermer={onFermer}>
      <p className="text-[13.5px] leading-snug text-texte-2">
        <span className="font-bold text-texte">{parfum.nom}.</span> Aucun site ne publie de note pour ce parfum. Celle-ci est une synthèse de{" "}
        {g.avis_pris_en_compte} avis, calculée le {dateEnClair(g.calculee_le)} : ce n'est pas la note officielle d'un site.
      </p>
      <dl className="mt-5 grid grid-cols-2 gap-2.5 text-center">
        {(["tenue", "sillage"] as const).map((c) => (
          <div key={c} className="rounded-[22px] border border-dashed border-trait-fort p-4">
            <dt className="surtitre">{c === "tenue" ? "Tenue" : "Sillage"}</dt>
            <dd className="nom mt-2 text-[26px] tabular-nums">
              ≈ {demiPoint(c === "tenue" ? g.tenue_sur_10 : g.sillage_sur_10)}
              <span className="ml-1 text-[13px] font-medium text-sourdine">/ 10</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex flex-wrap items-center gap-2">
        <Badge ton={g.confiance === "faible" ? "mauvais" : "neutre"}>Confiance {g.confiance}</Badge>
        {g.confiance === "faible" && <Badge ton="pointille">À confirmer sur ta peau</Badge>}
      </p>
      <p className="mt-2.5 text-[12.5px] leading-snug text-sourdine">{echelle.confiance[g.confiance]}</p>

      <h3 className="surtitre mt-7">Ce que disent les avis</h3>
      <p className="mt-2.5 text-[15px] leading-[1.55] text-texte-2">{g.resume}</p>

      <h3 className="surtitre mt-7">Sources</h3>
      <ul className="mt-1 grid grid-cols-1 divide-y divide-trait">
        {g.sources.map((src, i) => (
          <li key={src + i}>
            <a href={src} target="_blank" rel="noreferrer noopener" className="presse flex min-h-12 items-center justify-between gap-3 text-[14.5px] font-semibold">
              <span className="truncate">{new URL(src).hostname.replace(/^www\d?\./, "")}</span>
              <IcExterne taille={16} className="shrink-0 text-sourdine" />
            </a>
          </li>
        ))}
      </ul>

      <h3 className="surtitre mt-7">Comment elle est calculée</h3>
      <ul className="mt-2.5 grid grid-cols-1 gap-2 text-[13px] leading-snug text-texte-2">
        {echelle.methode.map((m) => (
          <li key={m} className="flex gap-2.5">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-sourdine" />
            {m}
          </li>
        ))}
      </ul>
    </Feuille>
  );
}

const ECARTS: Record<Critere, { moins: string; plus: string }> = {
  sillage: { moins: "Bien moins puissant sur toi que dans les avis", plus: "Bien plus puissant sur toi que dans les avis" },
  tenue: { moins: "Tient bien moins longtemps sur toi que dans les avis", plus: "Tient bien plus longtemps sur toi que dans les avis" },
};

function contexteDe(f: FicheImpression): string {
  return [dateEnClair(f.noteeLe), f.ville, f.temperature !== null && `${nombre(Math.round(f.temperature))} °C`].filter(Boolean).join(" · ");
}

function notesEnClair(n: NotesPeau): string {
  const une = (libelle: string, v: number | null) => (v === null ? null : `${libelle} ${demiPoint(v)}`);
  return [une("Tenue", n.tenue), une("Projection", n.projection), une("Sillage", n.sillage)].filter(Boolean).join(" · ");
}

/**
 * « Mon impression » : mes trois notes, mes retours écrits, ce que ça donne sur moi, et mes impressions précédentes.
 * Rien n'est converti en chiffres à ma place : une note reste vide tant que je ne l'ai pas donnée.
 */
function MonImpression({ p, peau, impressions, onNoter }: { p: Parfum; peau: NotesPeau | null; impressions: FicheImpression[]; onNoter: () => void }) {
  const [precedentes, setPrecedentes] = useState(false);
  const derniere = impressions[0] ?? null;
  const base = impressions.length === 0 ? p.perso.impression_peau : null;
  const note = peau !== null && (peau.tenue !== null || peau.projection !== null || peau.sillage !== null);
  const ecarts = (["sillage", "tenue"] as const).flatMap((c) => {
    const e = ecartAvecLesAvis(p, c, peau);
    const avis = noteDesAvis(p, c);
    if (e === null || !avis) return [];
    return [`${e < 0 ? ECARTS[c].moins : ECARTS[c].plus} (${demiPoint(peau![c]!)} contre ${avis.origine === "site" ? nombre(avis.valeur, 1) : `≈ ${demiPoint(avis.valeur)}`}).`];
  });
  const commentaire = derniere?.commentaire || base?.commentaire || null;
  const origine = [
    p.contenance && `Flacon : ${p.contenance}`,
    p.perso.lieu_achat && `acheté à ${p.perso.lieu_achat}`,
    p.perso.ajoute && `ajouté en ${dateEnClair(p.perso.ajoute).replace(/^\d+ /, "")}`,
  ].filter(Boolean);

  return (
    <section className="mt-7" aria-label="Mon impression sur ma peau">
      <header className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="nom text-[24px]">Mon impression</h2>
        <EtiquetteNature nature="peau" />
      </header>
      <div className="rounded-[26px] bg-linear-to-br from-accent/20 to-accent/5 p-[18px] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_30%,transparent)]">
        <button type="button" onClick={onNoter} aria-label="Noter mon impression" className="presse grid w-full grid-cols-3 divide-x divide-accent/25 text-center">
          {(
            [
              ["Tenue", peau?.tenue ?? null],
              ["Projection", peau?.projection ?? null],
              ["Sillage", peau?.sillage ?? null],
            ] as const
          ).map(([libelle, v]) => (
            <span key={libelle} className="block min-w-0 px-1">
              <span className="surtitre block text-[9.5px]!">{libelle}</span>
              <span className={`nom mt-2 block text-[24px] tabular-nums ${v === null ? "text-sourdine" : ""}`}>{v === null ? "–" : demiPoint(v)}</span>
              <span className="mt-1 block text-[10.5px] font-medium text-sourdine">{v === null ? "pas noté" : "sur 10"}</span>
            </span>
          ))}
        </button>
        {note && (derniere || base) && (
          <p className="mt-3 text-center text-[12px] text-sourdine">
            {derniere ? `Notée le ${contexteDe(derniere)}` : `Valeur de la base, notée le ${dateEnClair(base!.notee_le)}`}
          </p>
        )}
        {ecarts.map((x) => (
          <p key={x} className="mt-3 rounded-2xl bg-fond/45 p-3.5 text-[13.5px] leading-snug font-semibold text-accent-fort">
            {x}
          </p>
        ))}

        {p.perso.retour_peau.length > 0 && (
          <ul className="mt-5 grid grid-cols-1 gap-3.5 border-t border-accent/25 pt-5">
            {p.perso.retour_peau.map((r) => (
              <li key={r} className="citation text-texte">
                « {r} »
              </li>
            ))}
          </ul>
        )}
        {commentaire && (
          <div className="mt-5 border-t border-accent/25 pt-5">
            <p className="surtitre">Ce que ça donne sur moi</p>
            <p className="mt-2 text-[15px] leading-snug text-texte">{commentaire}</p>
          </div>
        )}
        {p.perso.note && <p className="mt-4 text-[13.5px] leading-snug text-texte-2">{p.perso.note}</p>}

        <button type="button" onClick={onNoter} className="presse mt-5 min-h-[52px] w-full rounded-full bg-encre text-[14.5px] font-bold text-sur-encre">
          {note || commentaire ? "Modifier mon impression" : "Noter mon impression"}
        </button>

        {impressions.length > 0 && (
          <div className="mt-4">
            <button
              type="button"
              aria-expanded={precedentes}
              onClick={() => setPrecedentes((v) => !v)}
              className="min-h-11 w-full text-center text-[13px] font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4"
            >
              {precedentes ? "Masquer mes impressions" : `Voir mes impressions (${impressions.length})`}
            </button>
            {precedentes && (
              <ul className="mt-1 grid grid-cols-1 divide-y divide-accent/20">
                {impressions.map((f) => (
                  <li key={f.id} className="flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold text-texte-2">{contexteDe(f)}</p>
                      {notesEnClair(f) && <p className="mt-1 text-[14px] font-bold tabular-nums">{notesEnClair(f)}</p>}
                      {f.commentaire && <p className="mt-1 text-[13.5px] leading-snug text-texte-2">{f.commentaire}</p>}
                    </div>
                    <button type="button" onClick={() => retirerImpression(f.id)} className="-my-1 min-h-11 shrink-0 text-[12.5px] font-semibold text-sourdine underline decoration-trait-fort underline-offset-4">
                      Retirer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {origine.length > 0 && <p className="mt-4 text-[12px] text-sourdine">{origine.join(" · ")}</p>}
      </div>
    </section>
  );
}

function Regle({ regle, mention }: { regle: ReglePeau; mention: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[14.5px] leading-snug font-bold text-accent-fort">{effetEnClair(regle)}</span>
      <span className="mt-0.5 block text-[13.5px] leading-snug text-texte first-letter:uppercase">{conditionsEnClair(regle.si)}</span>
      <span className="mt-1.5 block text-[13px] leading-snug text-texte-2">{regle.raison}</span>
      <span className="mt-1.5 block text-[11.5px] text-sourdine">{mention}</span>
    </span>
  );
}

/** « Mes règles » : celles de la base, tirées de mes retours, et celles que j'ai acceptées dans l'app. */
function MesRegles({ p, regles, temperatureDuJour }: { p: Parfum; regles: FicheRegle[]; temperatureDuJour: number | null }) {
  const [ouverte, setOuverte] = useState<FicheRegle | "nouvelle" | null>(null);
  const aucune = p.perso.regles_peau.length === 0 && regles.length === 0;
  return (
    <Section titre="Mes règles" nature="peau">
      {aucune ? (
        <p className="text-[14px] leading-snug text-texte-2">
          Aucune règle pour ce parfum. Après un port, réponds à « C'était comment ? » dans le Journal : l'app t'en proposera une, que tu acceptes ou non.
        </p>
      ) : (
        <ul className="grid grid-cols-1 divide-y divide-accent/20">
          {p.perso.regles_peau.map((r, i) => (
            <li key={`base-${i}`} className="flex items-start gap-3 py-3.5 first:pt-0">
              <Regle regle={r} mention="Dans la base, tirée de mes retours" />
            </li>
          ))}
          {regles.map((f) => (
            <li key={f.id} className="py-3.5 first:pt-0">
              <button type="button" onClick={() => setOuverte(f)} aria-label="Modifier cette règle" className="presse flex w-full items-start gap-3 text-left">
                <Regle regle={f.regle} mention={`Acceptée le ${dateEnClair(f.creeLe)} · toucher pour modifier ou supprimer`} />
                <IcDroite taille={16} className="mt-1 shrink-0 text-sourdine" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={() => setOuverte("nouvelle")}
        className="presse mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-fond/45 px-4 text-[13.5px] font-bold"
      >
        <IcPlus taille={15} /> Ajouter une règle
      </button>
      {p.perso.regles_peau.length > 0 && (
        <p className="mt-3 text-[11.5px] leading-snug text-sourdine">Une règle de la base se change dans la base, avec la procédure « retour-peau ».</p>
      )}

      {ouverte === "nouvelle" && (
        <FeuilleRegle
          parfum={p}
          titre="Nouvelle règle"
          intro="Une règle passe avant tout le reste du calcul."
          depart={{ si: {}, effet: "ecarter", raison: "" }}
          mode="edition"
          temperatureDuJour={temperatureDuJour}
          onValider={(regle) => ajouterRegle(p.id, regle)}
          onFermer={() => setOuverte(null)}
        />
      )}
      {ouverte && ouverte !== "nouvelle" && (
        <FeuilleRegle
          parfum={p}
          titre="Ma règle"
          intro={`Acceptée le ${dateEnClair(ouverte.creeLe)}.`}
          depart={ouverte.regle}
          mode="edition"
          temperatureDuJour={temperatureDuJour}
          onValider={(regle) => modifierRegle(ouverte.id, regle)}
          onSupprimer={() => retirerRegle(ouverte.id)}
          onFermer={() => setOuverte(null)}
        />
      )}
    </Section>
  );
}

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-3 py-3">
      <dt className="text-sourdine">{terme}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="mt-5 first:mt-0">
      <p className="surtitre">{titre}</p>
      <div className="mt-2.5 flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Etat({ actif, children }: { actif: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-[34px] items-center rounded-full px-3.5 text-[13px] font-semibold ${
        actif ? "bg-surface-2 text-texte" : "text-sourdine/60 line-through decoration-sourdine/40"
      }`}
    >
      {children}
    </span>
  );
}

const ECHELLE = { min: -10, max: 46 };

/**
 * La plage idéale, sur une réglette, avec la température du moment.
 * Si j'ai réglé mon ressenti du climat de la ville, tout se lit en degrés de cette ville : la plage est décalée
 * d'autant, et la plage de la fiche reste indiquée dessous.
 */
function Reglette({ min, max }: { min: number; max: number }) {
  const idVille = useStock(villeCourante);
  const ville = useStock(villes).find((v) => v.id === idVille);
  const releve = useStock(releves)[idVille];
  const perso = usePerso();
  const d = ville ? decalageDe(perso, ville.id) : 0;
  const pos = (t: number) => ((Math.max(ECHELLE.min, Math.min(ECHELLE.max, t)) - ECHELLE.min) / (ECHELLE.max - ECHELLE.min)) * 100;
  const titre = d !== 0 && ville ? `${plageDuLieu(min, max, d)} à ${ville.nom}` : plage(min, max);
  return (
    <div className="mt-2" role="img" aria-label={`Plage idéale : ${titre}`}>
      <p className="nom text-[23px]">{titre}</p>
      <div className="relative mt-4 h-2 rounded-full bg-surface-2">
        <div
          className="remplit absolute inset-y-0 rounded-full bg-linear-to-r from-accent/60 to-accent-fort"
          style={{ left: `${pos(min + d)}%`, width: `${pos(max + d) - pos(min + d)}%` }}
        />
        {releve && (
          <div
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-fond bg-texte shadow-[0_2px_8px_rgb(0_0_0/0.5)]"
            style={{ left: `${pos(releve.temperature)}%` }}
          />
        )}
      </div>
      <div className="relative mt-2.5 h-4 text-[11px] font-medium text-sourdine tabular-nums">
        {[-10, 0, 10, 20, 30, 40].map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: `${pos(t)}%` }}>
            {nombre(t)}°
          </span>
        ))}
      </div>
      {releve && <p className="mt-2 text-[12px] text-sourdine">Le point : {nombre(Math.round(releve.temperature))} °C en ce moment.</p>}
      {d !== 0 && ville && (
        <p className="mt-1.5 text-[12px] leading-snug text-sourdine">
          Sur la fiche : {plage(min, max)}. Décalée de {nombre(Math.abs(d))} °C vers le {d > 0 ? "haut" : "bas"} par ton ressenti du climat de {ville.nom} (réglage dans Plus → Mes
          goûts).
        </p>
      )}
    </div>
  );
}

const ICONE_FACTEUR: Record<FacteurClimat, ReactNode> = {
  chaleur: <IcSoleil taille={21} />,
  humidite: <IcGoutte taille={21} />,
  vent: <IcVent taille={21} />,
  froid: <IcFlocon taille={21} />,
};

const COULEUR_EFFET: Record<EffetClimat, string> = {
  favorable: "bg-bon/14 text-bon",
  neutre: "bg-surface-2 text-sourdine",
  defavorable: "bg-mauvais/14 text-mauvais",
};

function Picto({ facteur, effet }: { facteur: FacteurClimat; effet: EffetClimat }) {
  return (
    <li className="text-center">
      <span className={`mx-auto flex size-12 items-center justify-center rounded-full ${COULEUR_EFFET[effet]}`}>{ICONE_FACTEUR[facteur]}</span>
      <span className="mt-2 block text-[12px] font-semibold">{LIBELLE_FACTEUR[facteur]}</span>
      <span className="block text-[11px] text-sourdine">{LIBELLE_EFFET[effet]}</span>
    </li>
  );
}

const ORDRE_STATUT: Record<Combo["statut"], number> = { valide: 0, a_tester: 1, a_eviter: 2 };

function Layerings({ parfum }: { parfum: Parfum }) {
  const combos = combosDe(parfum.id).sort((a, b) => ORDRE_STATUT[a.statut] - ORDRE_STATUT[b.statut]);
  return (
    <Section titre="Layering" nature="reco">
      {combos.length === 0 ? (
        <p className="text-[14px] text-texte-2">Aucun layering enregistré pour ce parfum.</p>
      ) : (
        <ul className="grid grid-cols-1 divide-y divide-trait">
          {combos.map((c) => {
            const autre = parfumParId(c.base === parfum.id ? c.dessus : c.base);
            if (!autre) return null;
            return (
              <li key={c.id} className="py-3.5 first:pt-0 last:pb-0">
                <Lien vers={`/parfum/${autre.id}`} className="presse flex items-start gap-3.5">
                  <Flacon parfum={autre} vignette className="size-[58px] shrink-0 rounded-[18px]" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="nom truncate text-[16px]">{autre.nom}</span>
                      <Badge ton={c.statut === "valide" ? "bon" : c.statut === "a_eviter" ? "mauvais" : "pointille"} className="ml-auto">
                        {c.statut === "valide" ? "Validé" : c.statut === "a_eviter" ? "À éviter" : "À tester"}
                      </Badge>
                    </span>
                    {c.accord_resultant && <span className="mt-1.5 block text-[13.5px] font-semibold text-accent-fort">{c.accord_resultant}</span>}
                    <span className={`mt-1 block text-[12.5px] leading-snug ${c.statut === "a_eviter" ? "text-mauvais" : "text-sourdine"}`}>
                      {c.pourquoi}
                    </span>
                  </span>
                </Lien>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

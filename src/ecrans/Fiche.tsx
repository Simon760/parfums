import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { catalogue, combosDe, parfumParId, parfumParLibelle } from "../domaine/catalogue";
import { groupeDe } from "../domaine/familles";
import { CONTEXTES_DOSAGE, FACTEURS_CLIMAT, MOMENTS, OCCASIONS, SAISONS } from "../domaine/listes";
import type { Ajustement, Combo, EffetClimat, FacteurClimat, Parfum } from "../domaine/schema";
import {
  LIBELLE_DOSAGE,
  LIBELLE_EFFET,
  LIBELLE_FACTEUR,
  LIBELLE_MOMENT,
  LIBELLE_OCCASION,
  LIBELLE_SAISON,
  nombre,
  plage,
} from "../domaine/texte";
import { changerPhoto, photosPerso, retirerPhoto } from "../etat/photos";
import { releves, villeCourante } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Lien, retour } from "../routeur";
import { Badge, BoutonRond, NonRenseigne, PastilleFamille, Section, Source } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { aUnePhoto, Flacon } from "../ui/Flacon";
import { IcAppareil, IcDroite, IcExterne, IcFlocon, IcGauche, IcGoutte, IcInfo, IcSoleil, IcVent } from "../ui/Icones";
import { dateEnClair, dosageEnClair, milliers } from "../ui/outils";

export function Fiche({ id }: { id: string }) {
  const p = parfumParId(id);
  const maPhoto = useStock(photosPerso)[id];
  const [feuillePhoto, setFeuillePhoto] = useState(false);
  const [defile, setDefile] = useState(false);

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
        <p className="nom text-[34px]">Parfum introuvable</p>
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

  return (
    <article className="pb-8">
      {/* Barre du haut : retour, nom (une fois le flacon passé), photo. */}
      <div className="fixed inset-x-0 top-0 z-30">
        <div className={`barre-haut absolute inset-0 transition-opacity duration-300 ${defile ? "opacity-100" : "opacity-0"}`} aria-hidden />
        <div className="relative mx-auto flex max-w-xl items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.6rem)] pb-2.5">
          <BoutonRond libelle="Retour" surImage={!defile} onClick={() => retour("/vestiaire")}>
            <IcGauche taille={20} />
          </BoutonRond>
          <p className={`nom min-w-0 flex-1 truncate text-center text-[22px] transition-opacity duration-300 ${defile ? "opacity-100" : "opacity-0"}`} aria-hidden={!defile}>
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
          <h1 className="nom mt-2 text-[50px]">{p.nom}</h1>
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
            {p.perso.favori && <Badge ton="accent">Favori</Badge>}
            {p.format === "huile" && <Badge ton="accent">Huile, base de layering</Badge>}
            {p.perso.reco === "en_pause" && <Badge ton="mauvais">En pause</Badge>}
            {p.perso.reco === "rare" && <Badge ton="neutre">Porté rarement</Badge>}
            <Badge ton={p.fiabilite.niveau === "haute" ? "bon" : p.fiabilite.niveau === "faible" ? "mauvais" : "neutre"}>
              Fiabilité {p.fiabilite.niveau}
            </Badge>
          </div>
        </header>

        {/* L'essentiel en un coup d'œil : les mêmes chiffres que la rubrique Performance, plus bas. */}
        <dl className="mt-7 grid grid-cols-4 divide-x divide-trait rounded-[26px] bg-surface py-4 text-center">
          <Chiffre terme="Tenue" valeur={perf.tenue ? nombre(perf.tenue.note_sur_10, 1) : null} unite="/ 10" />
          <Chiffre terme="Sillage" valeur={perf.sillage ? nombre(perf.sillage.note_sur_10, 1) : null} unite="/ 10" />
          <Chiffre terme="Puissance" valeur={String(perf.puissance)} unite="/ 4" />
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
            <Cadran titre="Tenue" note={perf.tenue} />
            <Cadran titre="Sillage" note={perf.sillage} />
          </div>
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
            <Ligne terme="Projection">{perf.projection}</Ligne>
            <Ligne terme="Puissance">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="flex gap-1" role="img" aria-label={`Puissance ${perf.puissance} sur 4`}>
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={`size-2.5 rounded-full ${n <= perf.puissance ? "bg-accent-fort" : "bg-surface-2"}`} />
                  ))}
                </span>
                <span>{e.puissance[String(perf.puissance) as "1" | "2" | "3" | "4"]}</span>
                {perf.niveau_preuve === "estimation" && <Badge ton="pointille">À confirmer sur peau</Badge>}
              </span>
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

        {/* 7. Sur ma peau */}
        <Section titre="Sur ma peau" nature="peau">
          {p.perso.retour_peau.length === 0 && !p.perso.note ? (
            <p className="text-[14px] text-texte-2">Aucun retour pour l'instant.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3.5">
              {p.perso.retour_peau.map((r) => (
                <li key={r} className="citation text-texte">
                  « {r} »
                </li>
              ))}
            </ul>
          )}
          {p.perso.note && <p className="mt-4 text-[13.5px] leading-snug text-texte-2">{p.perso.note}</p>}
          {p.perso.ajustements.map((a) => (
            <p key={a.raison} className="mt-4 rounded-2xl bg-fond/45 p-3.5 text-[13px] leading-snug text-texte-2">
              <span className="font-bold text-accent-fort">
                {a.points > 0 ? "+" : "−"}
                {Math.abs(a.points)} points
              </span>{" "}
              {conditionsEnClair(a)}. {a.raison}
            </p>
          ))}
          {(p.perso.lieu_achat || p.perso.ajoute || p.contenance) && (
            <p className="mt-4 text-[12px] text-sourdine">
              {[
                p.contenance && `Flacon : ${p.contenance}`,
                p.perso.lieu_achat && `acheté à ${p.perso.lieu_achat}`,
                p.perso.ajoute && `ajouté en ${dateEnClair(p.perso.ajoute).replace(/^\d+ /, "")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </Section>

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
                <p className="nom mt-2 text-[24px]">{p.perso.dupe.de}</p>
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

function Chiffre({ terme, valeur, unite }: { terme: string; valeur: string | null; unite: string }) {
  return (
    <div className="min-w-0 px-1">
      <dt className="surtitre text-[9.5px]!">{terme}</dt>
      <dd className="mt-2">
        <span className={`nom block text-[27px] tabular-nums ${valeur === null ? "text-sourdine" : ""}`}>{valeur ?? "–"}</span>
        <span className="mt-1 block text-[10.5px] font-medium text-sourdine">{valeur === null ? "non renseigné" : unite}</span>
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

/** Cadran en demi-cercle : la note sur 10, le nombre de votes et la source. */
function Cadran({ titre, note }: { titre: string; note: Parfum["performance"]["tenue"] }) {
  const longueur = Math.PI * 46;
  return (
    <div className="rounded-[22px] bg-fond/35 px-3 pt-4 pb-3.5 text-center">
      <div className="relative mx-auto w-full max-w-[150px]">
        <svg viewBox="0 0 120 66" className="block w-full" aria-hidden>
          <path d="M14 60a46 46 0 0 1 92 0" fill="none" stroke="var(--verre-2)" strokeWidth="6" strokeLinecap="round" />
          {note && (
            <path
              d="M14 60a46 46 0 0 1 92 0"
              fill="none"
              stroke="var(--accent-fort)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${(note.note_sur_10 / 10) * longueur} ${longueur}`}
              className="trace"
              style={{ "--longueur": longueur } as CSSProperties}
            />
          )}
        </svg>
        <p className={`nom absolute inset-x-0 bottom-0 text-[34px] tabular-nums ${note ? "" : "text-sourdine"}`}>
          {note ? nombre(note.note_sur_10, 1) : "–"}
        </p>
      </div>
      <p className="surtitre mt-2.5">{titre}</p>
      <p className="mt-1.5 text-[11.5px] leading-snug text-sourdine">
        {note ? (
          <>
            sur 10 · {milliers(note.votes)} votes
            <span className="block">{note.source}</span>
          </>
        ) : (
          "Pas de note communautaire"
        )}
      </p>
    </div>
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

function Reglette({ min, max }: { min: number; max: number }) {
  const idVille = useStock(villeCourante);
  const releve = useStock(releves)[idVille];
  const pos = (t: number) => ((Math.max(ECHELLE.min, Math.min(ECHELLE.max, t)) - ECHELLE.min) / (ECHELLE.max - ECHELLE.min)) * 100;
  return (
    <div className="mt-2" role="img" aria-label={`Plage idéale : ${plage(min, max)}`}>
      <p className="nom text-[30px]">{plage(min, max)}</p>
      <div className="relative mt-4 h-2 rounded-full bg-surface-2">
        <div
          className="remplit absolute inset-y-0 rounded-full bg-linear-to-r from-accent/60 to-accent-fort"
          style={{ left: `${pos(min)}%`, width: `${pos(max) - pos(min)}%` }}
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

function conditionsEnClair(a: Ajustement): string {
  const si = a.si;
  const c: string[] = [];
  if (si.dehors === true) c.push("dehors");
  if (si.dehors === false) c.push("dedans");
  if (si.vent_min_kmh !== undefined) c.push(`vent d'au moins ${si.vent_min_kmh} km/h`);
  if (si.vent_max_kmh !== undefined) c.push(`vent de ${si.vent_max_kmh} km/h au plus`);
  if (si.temperature_min_c !== undefined) c.push(`${nombre(si.temperature_min_c)} °C ou plus`);
  if (si.temperature_max_c !== undefined) c.push(`${nombre(si.temperature_max_c)} °C ou moins`);
  if (si.humidite_min_pct !== undefined) c.push(`humidité d'au moins ${si.humidite_min_pct} %`);
  return c.length ? `quand : ${c.join(", ")}` : "dans tous les cas";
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
                      <span className="nom truncate text-[21px]">{autre.nom}</span>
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

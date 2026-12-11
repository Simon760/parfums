import type { ReactNode } from "react";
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
import { releves, villeCourante } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Lien, retour } from "../routeur";
import { Badge, Barre, NonRenseigne, PastilleFamille, Section, Source } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { IcDroite, IcExterne, IcFlocon, IcGauche, IcGoutte, IcInfo, IcSoleil, IcVent } from "../ui/Icones";
import { dateEnClair, dosageEnClair, milliers } from "../ui/outils";

export function Fiche({ id }: { id: string }) {
  const p = parfumParId(id);
  if (!p) {
    return (
      <div className="px-5 pt-[calc(env(safe-area-inset-top)+4rem)] text-center">
        <p className="nom text-[28px]">Parfum introuvable</p>
        <p className="mt-2 text-texte-2">Ce parfum n'est pas, ou n'est plus, dans la collection.</p>
        <Lien vers="/vestiaire" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-accent px-6 font-semibold text-sur-accent">
          Retour au vestiaire
        </Lien>
      </div>
    );
  }
  const groupe = groupeDe(p.id);
  const e = catalogue.echelles;

  return (
    <article className="pb-8">
      {/* 1. Photo et identité */}
      <div className="relative">
        <Flacon parfum={p} prioritaire className="aspect-[6/5] rounded-b-[32px]" />
        <button
          type="button"
          onClick={() => retour("/vestiaire")}
          aria-label="Retour"
          className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-4 z-10 inline-flex size-11 items-center justify-center rounded-full bg-[#1b1410]/80 text-[#f3eadb] backdrop-blur"
        >
          <IcGauche taille={20} />
        </button>
      </div>

      <div className="px-5">
        <header className="mt-5">
          <p className="surtitre">{p.marque}</p>
          <h1 className="nom mt-1.5 text-[42px]">{p.nom}</h1>
          {p.ligne && <p className="mt-2 text-[14px] text-texte-2">{p.ligne}</p>}
          <p className="mt-2 text-[13.5px] text-texte-2">
            {p.concentration} · {p.annee ?? <NonRenseigne>année non renseignée</NonRenseigne>} ·{" "}
            <PastilleFamille idParfum={p.id} />
          </p>
          <p className="mt-1 text-[13.5px] text-texte-2">
            {p.parfumeurs.length ? p.parfumeurs.join(", ") : <NonRenseigne>parfumeur non renseigné</NonRenseigne>}
          </p>
          <p className="mt-1 text-[12.5px] text-sourdine">{p.famille}</p>

          <div className="mt-4 flex flex-wrap gap-2">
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

        {p.perso.dupe && (
          <Note>
            <strong className="font-semibold text-texte">Dupe de {p.perso.dupe.de}.</strong> {p.perso.dupe.avertissement}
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
            <div className="grid justify-items-center gap-2">
              <Etage nom="Tête" notes={p.pyramide.tete} largeur="72%" couleur={groupe.couleur} force={14} />
              <Etage nom="Cœur" notes={p.pyramide.coeur} largeur="86%" couleur={groupe.couleur} force={22} />
              <Etage nom="Fond" notes={p.pyramide.fond} largeur="100%" couleur={groupe.couleur} force={32} />
            </div>
          ) : (
            <Etage nom="Notes clés" notes={p.pyramide.notes_cles} largeur="100%" couleur={groupe.couleur} force={22} />
          )}
          {p.pyramide.structure === "pyramide" && p.pyramide.notes_cles.length > 0 && (
            <p className="mt-3 text-[13px] leading-snug text-texte-2">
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
                className="remplit flex h-9 items-center rounded-lg px-3 text-[13.5px] font-medium first-letter:uppercase"
                style={{
                  width: `${Math.max(46, 100 - i * (54 / Math.max(1, p.accords.length - 1)))}%`,
                  background: `color-mix(in oklab, ${groupe.couleur} ${Math.max(16, 54 - i * 7)}%, var(--surface-2))`,
                  animationDelay: `${i * 50}ms`,
                }}
              >
                {a}
              </li>
            ))}
          </ol>
          <Source>Du plus au moins dominant ; la longueur indique le rang, pas un pourcentage. {p.accords_source}.</Source>
        </Section>

        {/* 4. Description */}
        <Section titre="Description" sansCarte>
          <p className="text-[15.5px] leading-relaxed text-texte-2">{p.description}</p>
        </Section>

        {/* 5. Performance */}
        <Section titre="Performance" nature="source">
          <div className="grid grid-cols-2 gap-4">
            <Jauge titre="Tenue" note={p.performance.tenue} />
            <Jauge titre="Sillage" note={p.performance.sillage} />
          </div>
          {!p.performance.tenue && !p.performance.sillage && (
            <p className="mt-3 text-[13px] leading-snug text-texte-2">
              Pas de note communautaire. {e.niveau_preuve[p.performance.niveau_preuve]}
            </p>
          )}
          <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-trait pt-4 text-[14px]">
            <Ligne terme="Durée">
              {p.performance.tenue_heures ? (
                <>
                  {p.performance.tenue_heures.min === p.performance.tenue_heures.max
                    ? `${p.performance.tenue_heures.min} h`
                    : `${p.performance.tenue_heures.min} à ${p.performance.tenue_heures.max} h`}
                  <span className="text-sourdine"> ({p.performance.tenue_heures.source})</span>
                </>
              ) : (
                <NonRenseigne />
              )}
            </Ligne>
            <Ligne terme="Projection">{p.performance.projection}</Ligne>
            <Ligne terme="Puissance">
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <span className="flex gap-1" aria-label={`Puissance ${p.performance.puissance} sur 4`}>
                  {[1, 2, 3, 4].map((n) => (
                    <span key={n} className={`size-2.5 rounded-full ${n <= p.performance.puissance ? "bg-accent" : "bg-trait"}`} />
                  ))}
                </span>
                <span>{e.puissance[String(p.performance.puissance) as "1" | "2" | "3" | "4"]}</span>
                {p.performance.niveau_preuve === "estimation" && <Badge ton="pointille">À confirmer sur peau</Badge>}
              </span>
            </Ligne>
          </dl>
          {p.performance.commentaire && <p className="mt-3 text-[13px] leading-snug text-texte-2">{p.performance.commentaire}</p>}
          <Source>Niveau de preuve : {e.niveau_preuve[p.performance.niveau_preuve]}</Source>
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

          <p className="surtitre mt-5">Température idéale</p>
          <Reglette min={p.usage.temperature_ideale_c.min} max={p.usage.temperature_ideale_c.max} />

          <p className="surtitre mt-5">Face au climat</p>
          <ul className="mt-2 grid grid-cols-4 gap-2">
            {FACTEURS_CLIMAT.map((f) => (
              <Picto key={f} facteur={f} effet={p.usage.climat[f]} />
            ))}
          </ul>
          <p className="mt-3 text-[14px] leading-snug text-texte-2">{p.usage.conseil_climat}</p>

          <p className="surtitre mt-5">Dosage</p>
          <dl className="mt-2 grid grid-cols-1 gap-2 text-[14px]">
            {CONTEXTES_DOSAGE.map((c) => (
              <div key={c} className="flex items-baseline justify-between gap-3">
                <dt className="text-texte-2">{LIBELLE_DOSAGE[c]}</dt>
                <dd className="text-right font-semibold">{dosageEnClair(p.usage.dosage_sprays[c])}</dd>
              </div>
            ))}
          </dl>
          <p className="surtitre mt-5">Zones</p>
          <p className="mt-1.5 text-[14px] text-texte-2 first-letter:uppercase">{p.usage.zones}</p>
        </Section>

        {/* 7. Sur ma peau */}
        <Section titre="Sur ma peau" nature="peau">
          {p.perso.retour_peau.length === 0 && !p.perso.note ? (
            <p className="text-[14px] text-texte-2">Aucun retour pour l'instant.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-3">
              {p.perso.retour_peau.map((r) => (
                <li key={r} className="citation text-texte">
                  « {r} »
                </li>
              ))}
            </ul>
          )}
          {p.perso.note && <p className="mt-3 text-[13.5px] leading-snug text-texte-2">{p.perso.note}</p>}
          {p.perso.ajustements.map((a) => (
            <p key={a.raison} className="mt-3 rounded-xl bg-fond/50 p-3 text-[13px] leading-snug text-texte-2">
              <span className="font-semibold text-accent-fort">
                {a.points > 0 ? "+" : "−"}
                {Math.abs(a.points)} points
              </span>{" "}
              {conditionsEnClair(a)}. {a.raison}
            </p>
          ))}
          {(p.perso.lieu_achat || p.perso.ajoute || p.contenance) && (
            <p className="mt-3 text-[12.5px] text-sourdine">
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
              <ul className="grid grid-cols-1 gap-3">
                {p.proches.map((x) => {
                  const dansLaCollection = parfumParLibelle(x.nom);
                  const lie = dansLaCollection && dansLaCollection.id !== p.id ? dansLaCollection : null;
                  return (
                    <li key={x.nom} className="text-[14px] leading-snug">
                      {lie ? (
                        <Lien vers={`/parfum/${lie.id}`} className="inline-flex items-center gap-1 font-semibold text-accent-fort">
                          {x.nom} <IcDroite taille={14} />
                        </Lien>
                      ) : (
                        <span className="font-semibold">{x.nom}</span>
                      )}
                      <span className="block text-[12.5px] text-sourdine">Selon : {x.source}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            {p.perso.dupe && (
              <div className={p.proches.length ? "mt-4 border-t border-trait pt-4" : ""}>
                <p className="surtitre">Original à acheter</p>
                <p className="mt-1.5 text-[15px] font-semibold">{p.perso.dupe.de}</p>
                <p className="mt-1 text-[13px] text-texte-2">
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
            <ul className="grid grid-cols-1 gap-1">
              {p.sources.map((s, i) => (
                <li key={s + i}>
                  <a
                    href={s}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex min-h-11 items-center justify-between gap-3 text-[14px] text-accent-fort"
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
          <p className="mt-3 text-[13px] leading-snug text-texte-2">{p.fiabilite.commentaire}</p>
          {p.fiabilite.a_verifier.length > 0 && (
            <div className="mt-4 border-t border-trait pt-4">
              <p className="surtitre">À vérifier</p>
              <ul className="mt-2 grid grid-cols-1 gap-1.5 text-[14px] text-texte-2">
                {p.fiabilite.a_verifier.map((x) => (
                  <li key={x} className="flex gap-2">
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
    </article>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 flex gap-2.5 rounded-2xl border border-trait bg-surface p-3.5 text-[13px] leading-snug text-texte-2">
      <IcInfo taille={17} className="mt-px shrink-0 text-accent" />
      <span>{children}</span>
    </p>
  );
}

function Etage({ nom, notes, largeur, couleur, force }: { nom: string; notes: string[]; largeur: string; couleur: string; force: number }) {
  return (
    <div
      className="rounded-2xl px-3 py-3 text-center"
      style={{ width: largeur, background: `color-mix(in oklab, ${couleur} ${force}%, var(--surface-2))` }}
    >
      <p className="surtitre text-texte-2!">{nom}</p>
      <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
        {notes.map((n) => (
          <li key={n} className="rounded-full bg-fond/45 px-2.5 py-1 text-[13px] leading-tight first-letter:uppercase">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Jauge({ titre, note }: { titre: string; note: Parfum["performance"]["tenue"] }) {
  return (
    <div>
      <p className="surtitre">{titre}</p>
      {note ? (
        <>
          <p className="mt-1.5">
            <span className="nom text-[34px] tabular-nums">{nombre(note.note_sur_10, 1)}</span>
            <span className="text-[13px] text-sourdine"> / 10</span>
          </p>
          <Barre part={note.note_sur_10 / 10} className="mt-2" />
          <p className="mt-2 text-[12px] text-sourdine">
            {milliers(note.votes)} votes · {note.source}
          </p>
        </>
      ) : (
        <>
          <p className="nom mt-1.5 text-[34px] text-sourdine">–</p>
          <Barre part={0} className="mt-2" />
          <p className="mt-2 text-[12px] text-sourdine">Pas de note communautaire</p>
        </>
      )}
    </div>
  );
}

function Ligne({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-3">
      <dt className="text-sourdine">{terme}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Groupe({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <p className="surtitre">{titre}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Etat({ actif, children }: { actif: boolean; children: ReactNode }) {
  return (
    <span
      className={`inline-flex h-8 items-center rounded-full px-3 text-[13px] font-medium ${
        actif ? "bg-accent/18 text-accent-fort" : "text-sourdine/70 line-through decoration-sourdine/40"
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
      <p className="nom text-[26px]">{plage(min, max)}</p>
      <div className="relative mt-3 h-2.5 rounded-full bg-trait">
        <div
          className="remplit absolute inset-y-0 rounded-full bg-linear-to-r from-accent/70 to-accent"
          style={{ left: `${pos(min)}%`, width: `${pos(max) - pos(min)}%` }}
        />
        {releve && (
          <div className="absolute -top-1.5 h-[22px] w-0.5 rounded-full bg-texte" style={{ left: `${pos(releve.temperature)}%` }} />
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] text-sourdine tabular-nums">
        {[-10, 0, 10, 20, 30, 40].map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: `${pos(t)}%` }}>
            {nombre(t)}°
          </span>
        ))}
      </div>
      {releve && <p className="mt-1.5 text-[12px] text-sourdine">Le trait : {nombre(Math.round(releve.temperature))} °C en ce moment.</p>}
    </div>
  );
}

const ICONE_FACTEUR: Record<FacteurClimat, ReactNode> = {
  chaleur: <IcSoleil taille={20} />,
  humidite: <IcGoutte taille={20} />,
  vent: <IcVent taille={20} />,
  froid: <IcFlocon taille={20} />,
};

const COULEUR_EFFET: Record<EffetClimat, string> = {
  favorable: "bg-bon/15 text-bon",
  neutre: "bg-surface-2 text-sourdine",
  defavorable: "bg-mauvais/15 text-mauvais",
};

function Picto({ facteur, effet }: { facteur: FacteurClimat; effet: EffetClimat }) {
  return (
    <li className="text-center">
      <span className={`mx-auto flex size-11 items-center justify-center rounded-full ${COULEUR_EFFET[effet]}`}>{ICONE_FACTEUR[facteur]}</span>
      <span className="mt-1.5 block text-[12px] font-medium">{LIBELLE_FACTEUR[facteur]}</span>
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
        <ul className="grid grid-cols-1 gap-3">
          {combos.map((c) => {
            const autre = parfumParId(c.base === parfum.id ? c.dessus : c.base);
            if (!autre) return null;
            return (
              <li key={c.id}>
                <Lien vers={`/parfum/${autre.id}`} className="flex items-start gap-3">
                  <Flacon parfum={autre} className="size-14 shrink-0 rounded-xl" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[14.5px] font-semibold">{autre.nom}</span>
                      <Badge ton={c.statut === "valide" ? "bon" : c.statut === "a_eviter" ? "mauvais" : "pointille"} className="ml-auto">
                        {c.statut === "valide" ? "Validé" : c.statut === "a_eviter" ? "À éviter" : "À tester"}
                      </Badge>
                    </span>
                    {c.accord_resultant && <span className="nom mt-0.5 block text-[19px] text-accent-fort">{c.accord_resultant}</span>}
                    <span className={`mt-0.5 block text-[12.5px] leading-snug ${c.statut === "a_eviter" ? "text-mauvais" : "text-sourdine"}`}>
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

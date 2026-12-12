import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { catalogue } from "../domaine/catalogue";
import { groupeDe } from "../domaine/familles";
import { MOMENTS, OCCASIONS } from "../domaine/listes";
import { recommander, type Contexte, type Facteur, type Proposition } from "../domaine/reco";
import type { Moment } from "../domaine/schema";
import { LIBELLE_DOSAGE, LIBELLE_MOMENT, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { ajouterAuJournal, historiqueDepuis, journal, retirerDuJournal } from "../etat/journal";
import {
  choix,
  dateLocale,
  momentDeLHeure,
  releves,
  villeCourante,
  villes,
  type Releve,
  type Ville,
} from "../etat/reglages";
import { useStock } from "../etat/stock";
import { chercherVilles, meteoActuelle } from "../meteo/openMeteo";
import { Lien } from "../routeur";
import { Anneau, Badge, BoutonRond, PastilleFamille, Puce, Rubrique, Segmente } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import {
  IcActualiser,
  IcBas,
  IcCoche,
  IcCroix,
  IcCurseurs,
  IcDroite,
  IcGoutte,
  IcHorsLigne,
  IcLayering,
  IcLieu,
  IcMoins,
  IcPlus,
  IcRecherche,
  IcVent,
} from "../ui/Icones";
import { dosageEnClair, jourLong, quand, useEnLigne } from "../ui/outils";

const UNE_DEMI_HEURE = 30 * 60_000;
const TROIS_HEURES = 3 * 3_600_000;
/** Écart entre deux cartes de la bande des trois parfums (gap-3). */
const ECART = 12;

type EtatMeteo = "repos" | "charge" | "erreur";

export function Aujourdhui() {
  const listeVilles = useStock(villes);
  const idVille = useStock(villeCourante);
  const tousLesReleves = useStock(releves);
  const mesChoix = useStock(choix);
  const entrees = useStock(journal);
  const enLigne = useEnLigne();
  const [feuille, setFeuille] = useState<"ville" | "conditions" | null>(null);
  const [etatMeteo, setEtatMeteo] = useState<EtatMeteo>("repos");
  const [rang, setRang] = useState(0);
  const bande = useRef<HTMLDivElement>(null);

  const ville = listeVilles.find((v) => v.id === idVille) ?? listeVilles[0]!;
  const releve = tousLesReleves[ville.id] ?? null;
  const moment = mesChoix.moment ?? momentDeLHeure();

  const actualiser = useCallback(async () => {
    setEtatMeteo("charge");
    try {
      const r = await meteoActuelle(ville);
      releves.ecrire((avant) => ({ ...avant, [ville.id]: r }));
      setEtatMeteo("repos");
    } catch {
      setEtatMeteo("erreur");
    }
  }, [ville]);

  // À l'ouverture et au changement de ville : relevé automatique s'il manque ou s'il date.
  // Une saisie manuelle récente n'est jamais écrasée.
  useEffect(() => {
    const r = releves.lire()[ville.id];
    const age = r ? Date.now() - Date.parse(r.le) : Infinity;
    const perime = !r || age > (r.source === "auto" ? UNE_DEMI_HEURE : TROIS_HEURES);
    if (perime && navigator.onLine) void actualiser();
    else setEtatMeteo("repos");
  }, [ville.id, actualiser]);

  const saisir = (partiel: Partial<Pick<Releve, "temperature" | "humidite" | "vent">>) => {
    releves.ecrire((avant) => {
      const base: Releve = avant[ville.id] ?? { temperature: 20, humidite: null, vent: null, source: "manuel", le: "" };
      return { ...avant, [ville.id]: { ...base, ...partiel, source: "manuel", le: new Date().toISOString() } };
    });
    setEtatMeteo("repos");
  };

  const contexte: Contexte | null = useMemo(
    () =>
      releve
        ? {
            temperature: releve.temperature,
            humidite: releve.humidite,
            vent: releve.vent,
            moment,
            occasion: mesChoix.occasion,
            dedans: mesChoix.dedans,
            ville: ville.nom,
          }
        : null,
    [releve, moment, mesChoix.occasion, mesChoix.dedans, ville.nom],
  );
  const resultat = useMemo(
    () => (contexte ? recommander(catalogue, contexte, historiqueDepuis(entrees)) : null),
    [contexte, entrees],
  );

  const porter = (p: Proposition) => {
    if (!contexte) return;
    ajouterAuJournal({
      parfumId: p.parfum.id,
      comboId: null,
      ville: ville.nom,
      meteo: { temperature: contexte.temperature, humidite: contexte.humidite, vent: contexte.vent },
      moment: contexte.moment,
      occasion: contexte.occasion,
      dedans: contexte.dedans,
    });
  };
  const aujourdHui = dateLocale();
  const porteAujourdHui = (id: string) => entrees.find((e) => e.parfumId === id && e.date === aujourdHui);

  // Quand les propositions changent, la bande revient sur la première.
  const propositions = resultat?.propositions ?? [];
  const signature = propositions.map((p) => p.parfum.id).join("|");
  useEffect(() => {
    setRang(0);
    bande.current?.scrollTo({ left: 0 });
  }, [signature]);

  const pas = () => ((bande.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0) + ECART;
  const surDefilement = () => {
    const el = bande.current;
    if (!el || !pas()) return;
    setRang(Math.max(0, Math.min(propositions.length - 1, Math.round(el.scrollLeft / pas()))));
  };
  const montrer = (r: number) => bande.current?.scrollTo({ left: r * pas(), behavior: "smooth" });

  const choisie = propositions[Math.min(rang, propositions.length - 1)];
  const lueur = choisie ? groupeDe(choisie.parfum.id).couleur : "var(--accent)";
  const autresVilles = listeVilles.filter((v) => v.id !== ville.id);

  return (
    <div className="pb-6">
      {/* La lueur du haut de page prend la couleur du parfum affiché. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[26rem] transition-[background] duration-700"
        style={{ background: `radial-gradient(90% 62% at 28% 0%, color-mix(in oklab, ${lueur} 20%, transparent), transparent 72%)` }}
      />

      {/* Où suis-je, quel temps fait-il ? */}
      <header className="px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)]">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p className="surtitre flex items-center gap-2.5">
            {jourLong()}
            {!enLigne && (
              <span className="inline-flex items-center gap-1 text-mauvais">
                <IcHorsLigne taille={13} /> Hors ligne
              </span>
            )}
          </p>
          <BoutonRond libelle="Régler les conditions" onClick={() => setFeuille("conditions")}>
            <IcCurseurs taille={19} />
          </BoutonRond>
        </div>

        <div className="defile -mx-5 flex items-baseline gap-4 px-5">
          <button type="button" onClick={() => setFeuille("ville")} aria-label={`Ville : ${ville.nom}. Changer de ville`} className="presse flex shrink-0 items-center gap-1.5">
            <span className="nom text-[34px]">{ville.nom}</span>
            <IcBas taille={17} className="mt-1.5 text-sourdine" />
          </button>
          {autresVilles.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => villeCourante.ecrire(v.id)}
              className="presse nom min-h-11 shrink-0 text-[21px] text-sourdine"
            >
              {v.nom}
            </button>
          ))}
        </div>

        <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <button
            type="button"
            onClick={() => setFeuille("conditions")}
            aria-label={releve ? `${nombre(Math.round(releve.temperature))} degrés. Régler la température` : "Régler la température"}
            className="presse -ml-1 text-left"
          >
            <span className="nom block text-[clamp(80px,26vw,104px)] leading-[0.82] whitespace-nowrap tabular-nums" aria-live="polite">
              {releve ? nombre(Math.round(releve.temperature)) : "–"}
              <span className="text-accent-fort">°</span>
            </span>
          </button>
          <div className="ml-auto shrink-0 pb-1 text-right">
            <p className="flex items-center justify-end gap-3.5 text-[14px] font-semibold whitespace-nowrap text-texte-2 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <IcGoutte taille={15} className="text-sourdine" />
                {releve?.humidite != null ? `${releve.humidite} %` : "–"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <IcVent taille={15} className="text-sourdine" />
                {releve?.vent != null ? `${releve.vent} km/h` : "–"}
              </span>
            </p>
            <button
              type="button"
              onClick={() => void actualiser()}
              disabled={etatMeteo === "charge" || !enLigne}
              className="presse mt-2.5 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface px-4 text-[13px] font-bold whitespace-nowrap text-texte disabled:opacity-40"
            >
              <IcActualiser taille={15} className={etatMeteo === "charge" ? "tourne" : ""} />
              Météo actuelle
            </button>
          </div>
        </div>
        <p className={`mt-3 text-[12.5px] ${etatMeteo === "erreur" ? "text-mauvais" : "text-sourdine"}`}>
          <LegendeMeteo etat={etatMeteo} releve={releve} />
        </p>
      </header>

      {/* Dans quel contexte ? */}
      <div className="mt-5 grid grid-cols-1 gap-2 px-5 min-[360px]:grid-cols-[1.4fr_1fr]">
        <Segmente<Moment>
          libelle="Moment"
          valeur={moment}
          onChange={(m) => choix.ecrire((c) => ({ ...c, moment: m }))}
          options={MOMENTS.map((m) => ({ valeur: m, libelle: LIBELLE_MOMENT[m] }))}
        />
        <Segmente<"dehors" | "dedans">
          libelle="Surtout dehors ou surtout dedans"
          valeur={mesChoix.dedans ? "dedans" : "dehors"}
          onChange={(v) => choix.ecrire((c) => ({ ...c, dedans: v === "dedans" }))}
          options={[
            { valeur: "dehors", libelle: "Dehors" },
            { valeur: "dedans", libelle: "Dedans" },
          ]}
        />
      </div>
      <div className="defile mt-2 flex gap-2 px-5" role="group" aria-label="Occasion (facultative)">
        {OCCASIONS.map((o) => (
          <Puce
            key={o}
            actif={mesChoix.occasion === o}
            onClick={() => choix.ecrire((c) => ({ ...c, occasion: c.occasion === o ? null : o }))}
          >
            {LIBELLE_OCCASION[o]}
          </Puce>
        ))}
      </div>

      {/* Que porter ? */}
      {!resultat || !contexte || !choisie ? (
        <div className="mx-5 mt-9 rounded-[30px] bg-surface px-7 py-10 text-center">
          <p className="nom text-[32px]">Quel temps fait-il ?</p>
          <p className="mx-auto mt-3 max-w-[30ch] text-[14px] leading-relaxed text-texte-2">
            Relève la météo ou règle la température à la main : les trois parfums du moment arrivent aussitôt.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void actualiser()}
              disabled={etatMeteo === "charge" || !enLigne}
              className="presse inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-encre text-[15px] font-bold text-sur-encre disabled:opacity-40"
            >
              <IcActualiser taille={17} className={etatMeteo === "charge" ? "tourne" : ""} />
              Météo actuelle
            </button>
            <button
              type="button"
              onClick={() => setFeuille("conditions")}
              className="presse inline-flex min-h-[52px] items-center justify-center rounded-full bg-surface-2 text-[15px] font-bold"
            >
              Régler à la main
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-9">
            <Rubrique mention={`${rang + 1} / ${propositions.length}`}>Mes trois parfums</Rubrique>
          </div>

          <div ref={bande} onScroll={surDefilement} className="defile mt-4 flex snap-x snap-mandatory scroll-px-5 gap-3 px-5">
            {propositions.map((p, i) => (
              <Affiche key={p.parfum.id} p={p} rang={i + 1} courante={i === rang} />
            ))}
          </div>

          <div className="mt-4 flex justify-center gap-1" role="tablist" aria-label="Proposition affichée">
            {propositions.map((p, i) => (
              <button
                key={p.parfum.id}
                type="button"
                role="tab"
                aria-selected={i === rang}
                aria-label={`Proposition ${i + 1} : ${p.parfum.nom}`}
                onClick={() => montrer(i)}
                className="flex h-6 items-center px-1"
              >
                <span className={`block h-[5px] rounded-full transition-all duration-300 ease-souple ${i === rang ? "w-6 bg-texte" : "w-[5px] bg-trait-fort"}`} />
              </button>
            ))}
          </div>

          <Detail
            key={choisie.parfum.id}
            p={choisie}
            porte={porteAujourdHui(choisie.parfum.id)?.id ?? null}
            onPorter={() => porter(choisie)}
          />

          {resultat.autres.length > 0 && (
            <>
              <div className="mt-12">
                <Rubrique>Autres bonnes options</Rubrique>
              </div>
              <div className="defile mt-4 flex gap-3 px-5">
                {resultat.autres.map((p) => (
                  <Lien key={p.parfum.id} vers={`/parfum/${p.parfum.id}`} className="presse w-[136px] shrink-0">
                    <Flacon parfum={p.parfum} className="aspect-[4/5] rounded-[24px]" />
                    <p className="nom mt-3 text-[20px]">{p.parfum.nom}</p>
                    <p className="mt-1 text-[12px] font-medium text-sourdine tabular-nums">Adéquation {p.adequation} %</p>
                  </Lien>
                ))}
              </div>
            </>
          )}

          {resultat.aEviter.length > 0 && (
            <>
              <div className="mt-12">
                <Rubrique>À éviter aujourd'hui</Rubrique>
              </div>
              <ul className="mt-2 px-5">
                {resultat.aEviter.map((p) => (
                  <li key={p.parfum.id} className="border-b border-trait last:border-0">
                    <Lien vers={`/parfum/${p.parfum.id}`} className="presse flex items-center gap-4 py-3.5">
                      <Flacon parfum={p.parfum} vignette className="size-[60px] shrink-0 rounded-[18px] opacity-70 saturate-50" />
                      <div className="min-w-0 flex-1">
                        <p className="nom text-[21px]">{p.parfum.nom}</p>
                        <p className="mt-1 text-[12.5px] leading-snug text-mauvais">{p.raisons.map((f) => f.texte).join(" · ")}</p>
                      </div>
                      <IcDroite taille={16} className="shrink-0 text-sourdine" />
                    </Lien>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {feuille === "ville" && <FeuilleVille onFermer={() => setFeuille(null)} enLigne={enLigne} />}
      {feuille === "conditions" && (
        <FeuilleConditions
          ville={ville}
          releve={releve}
          etat={etatMeteo}
          enLigne={enLigne}
          saisir={saisir}
          actualiser={() => void actualiser()}
          onFermer={() => setFeuille(null)}
        />
      )}
    </div>
  );
}

function LegendeMeteo({ etat, releve }: { etat: EtatMeteo; releve: Releve | null }) {
  if (etat === "charge") return <>Relevé en cours…</>;
  if (etat === "erreur") return <>Météo indisponible : règle la température à la main.</>;
  if (!releve) return <>Pas encore de relevé.</>;
  return <>{releve.source === "auto" ? `Météo relevée ${quand(releve.le)}` : `Saisie à la main ${quand(releve.le)}`}</>;
}

/** L'affiche d'une proposition : le flacon en grand, son rang, son adéquation. */
function Affiche({ p, rang, courante }: { p: Proposition; rang: number; courante: boolean }) {
  const { parfum } = p;
  return (
    <article className="relative w-[calc(100%-1rem)] shrink-0 snap-start">
      <Lien vers={`/parfum/${parfum.id}`} aria-label={`Fiche de ${parfum.nom}`} className="presse relative block">
        <Flacon
          parfum={parfum}
          prioritaire={rang === 1}
          flotte={courante}
          className="aspect-[5/6] rounded-[36px] shadow-carte [--marge:11%_17%_33%]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] rounded-b-[36px] bg-linear-to-t from-[var(--scene)] via-[color-mix(in_oklab,var(--scene)_78%,transparent)] to-transparent px-5 pt-20 pb-5">
          <p className="surtitre text-texte-2!">{parfum.marque}</p>
          <h3 className="nom mt-1.5 text-[38px]">{parfum.nom}</h3>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-medium text-texte-2">
            <PastilleFamille idParfum={parfum.id} />
            <span className="text-sourdine">·</span>
            {parfum.concentration}
          </p>
        </div>
        <div className="absolute top-4 left-4 z-[2] flex items-center gap-1.5">
          <Badge ton="verre">N° {rang}</Badge>
          {parfum.perso.statut === "dupe" && <Badge ton="plein">Dupe</Badge>}
        </div>
        <div className="pastille-verre absolute top-3.5 right-3.5 z-[2] rounded-full p-1">
          <Anneau valeur={p.adequation} taille={50} />
        </div>
      </Lien>
    </article>
  );
}

function Raison({ f }: { f: Facteur }) {
  if (f.perso) {
    return (
      <li className="flex items-start gap-3 rounded-2xl bg-accent/12 px-3.5 py-3 text-[14px] leading-snug text-accent-fort">
        <span className="mt-[3px] shrink-0 text-[9.5px] font-bold tracking-[0.14em] uppercase">Ma peau</span>
        <span>{f.texte}</span>
      </li>
    );
  }
  const pour = f.points >= 0;
  return (
    <li className="flex items-start gap-3 text-[14.5px] leading-snug text-texte-2">
      <span className={`mt-px inline-flex size-[22px] shrink-0 items-center justify-center rounded-full ${pour ? "bg-bon/14 text-bon" : "bg-mauvais/14 text-mauvais"}`}>
        {pour ? <IcCoche taille={13} strokeWidth={2.4} /> : <IcMoins taille={13} strokeWidth={2.4} />}
      </span>
      <span>{f.texte}</span>
    </li>
  );
}

/** Le détail de la proposition affichée : le geste, les raisons, le dosage, le layering. */
function Detail({ p, porte, onPorter }: { p: Proposition; porte: string | null; onPorter: () => void }) {
  const { parfum } = p;
  return (
    <div className="apparait mt-3 px-5">
      {porte ? (
        <div className="flex min-h-14 items-center justify-between rounded-full bg-bon/14 pr-2 pl-5 text-[15px] font-bold text-bon">
          <span className="flex items-center gap-2.5">
            <IcCoche taille={18} strokeWidth={2.4} /> Porté aujourd'hui
          </span>
          <button type="button" onClick={() => retirerDuJournal(porte)} className="presse min-h-10 rounded-full px-4 text-[13px] font-semibold text-texte-2">
            Annuler
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPorter}
          className="presse flex min-h-14 w-full items-center justify-center rounded-full bg-encre text-[15.5px] font-bold text-sur-encre shadow-[0_14px_30px_-14px_color-mix(in_oklab,var(--encre)_60%,transparent)]"
        >
          Je porte celui-ci
        </button>
      )}

      <p className="surtitre mt-8">Pourquoi lui</p>
      <ul className="mt-3 grid grid-cols-1 gap-3">
        {p.raisons.map((f) => (
          <Raison key={f.cle + f.texte} f={f} />
        ))}
      </ul>

      <dl className="mt-7 grid grid-cols-2 gap-2.5">
        <Fait terme="Dosage">
          <span className="nom block text-[27px]">{dosageEnClair(p.dosage.sprays)}</span>
          <span className="mt-1.5 block text-[12px] leading-snug text-sourdine">{LIBELLE_DOSAGE[p.dosage.contexte]}</span>
        </Fait>
        <Fait terme="Zones">
          <span className="block text-[14px] leading-snug text-texte-2 first-letter:uppercase">{parfum.usage.zones}</span>
        </Fait>
      </dl>

      <p className="mt-2.5 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13.5px] leading-snug text-texte-2">
        {parfum.usage.conseil_climat}
      </p>

      {p.retourPeau && <p className="citation mt-6 border-l-2 border-accent pl-4 text-accent-fort">« {p.retourPeau} »</p>}

      {p.layering && (
        <div className="mt-6 rounded-[26px] bg-surface p-4">
          <div className="flex items-center gap-2">
            <IcLayering taille={18} className="shrink-0 text-accent-fort" />
            <p className="surtitre">Option layering</p>
            <Badge ton={p.layering.combo.statut === "valide" ? "bon" : "pointille"} className="ml-auto">
              {p.layering.combo.statut === "valide" ? "Validé" : "À tester"}
            </Badge>
          </div>
          <Lien vers={`/parfum/${p.layering.partenaire.id}`} className="presse mt-3.5 flex items-center gap-3.5">
            <Flacon parfum={p.layering.partenaire} vignette className="size-[58px] shrink-0 rounded-[18px]" />
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] text-sourdine">Avec</span>
              <span className="nom block text-[22px]">{p.layering.partenaire.nom}</span>
            </span>
            <IcDroite taille={16} className="shrink-0 text-sourdine" />
          </Lien>
          {p.layering.combo.accord_resultant && (
            <p className="mt-3.5 text-[14px] leading-snug text-texte-2">
              <span className="text-sourdine">Accord obtenu : </span>
              <span className="font-semibold text-accent-fort">{p.layering.combo.accord_resultant}</span>
            </p>
          )}
          {p.layering.combo.comment && <p className="mt-1.5 text-[13px] leading-snug text-sourdine">{p.layering.combo.comment}</p>}
        </div>
      )}
    </div>
  );
}

function Fait({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="rounded-[22px] bg-surface p-4">
      <dt className="surtitre">{terme}</dt>
      <dd className="mt-2.5">{children}</dd>
    </div>
  );
}

/** Un réglage au curseur ; `null` = non renseigné. */
function Reglage({
  libelle,
  icone,
  unite,
  valeur,
  min,
  max,
  onChange,
  effacable = false,
}: {
  libelle: string;
  icone?: ReactNode;
  unite: string;
  valeur: number | null;
  min: number;
  max: number;
  onChange: (v: number | null) => void;
  effacable?: boolean;
}) {
  const part = valeur === null ? 0 : ((valeur - min) / (max - min)) * 100;
  return (
    <div className="mt-7">
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-texte-2">
          {icone}
          {libelle}
        </p>
        <p className="text-[15px] font-bold tabular-nums">
          {valeur === null ? <span className="font-medium text-sourdine italic">non renseigné</span> : `${nombre(valeur)} ${unite}`}
          {effacable && valeur !== null && (
            <button type="button" onClick={() => onChange(null)} className="ml-3 text-[12.5px] font-semibold text-sourdine underline decoration-trait-fort underline-offset-4">
              Effacer
            </button>
          )}
        </p>
      </div>
      <input
        type="range"
        aria-label={libelle}
        min={min}
        max={max}
        step={1}
        value={valeur ?? min}
        onChange={(e) => onChange(Number(e.target.value))}
        className="curseur mt-2"
        style={{ "--part": `${part}%` } as CSSProperties}
      />
    </div>
  );
}

function FeuilleConditions({
  ville,
  releve,
  etat,
  enLigne,
  saisir,
  actualiser,
  onFermer,
}: {
  ville: Ville;
  releve: Releve | null;
  etat: EtatMeteo;
  enLigne: boolean;
  saisir: (partiel: Partial<Pick<Releve, "temperature" | "humidite" | "vent">>) => void;
  actualiser: () => void;
  onFermer: () => void;
}) {
  const t = releve ? Math.round(releve.temperature) : null;
  return (
    <Feuille titre="Conditions" onFermer={onFermer}>
      <p className={`text-[13px] ${etat === "erreur" ? "text-mauvais" : "text-sourdine"}`}>
        {ville.nom} · <LegendeMeteo etat={etat} releve={releve} />
      </p>

      <div className="mt-6 flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Un degré de moins"
          onClick={() => saisir({ temperature: (t ?? 20) - 1 })}
          className="presse inline-flex size-14 items-center justify-center rounded-full bg-surface-2"
        >
          <IcMoins taille={20} />
        </button>
        <p className="nom text-[84px] leading-none tabular-nums" aria-live="polite">
          {t === null ? "–" : nombre(t)}
          <span className="text-accent-fort">°</span>
        </p>
        <button
          type="button"
          aria-label="Un degré de plus"
          onClick={() => saisir({ temperature: (t ?? 20) + 1 })}
          className="presse inline-flex size-14 items-center justify-center rounded-full bg-surface-2"
        >
          <IcPlus taille={20} />
        </button>
      </div>
      <input
        type="range"
        aria-label="Température"
        min={-10}
        max={46}
        step={1}
        value={t ?? 20}
        onChange={(e) => saisir({ temperature: Number(e.target.value) })}
        className="curseur mt-4"
        style={{ "--part": `${(((t ?? 20) + 10) / 56) * 100}%` } as CSSProperties}
      />

      <Reglage
        libelle="Humidité"
        icone={<IcGoutte taille={16} className="text-sourdine" />}
        unite="%"
        valeur={releve?.humidite ?? null}
        min={0}
        max={100}
        onChange={(humidite) => saisir({ humidite })}
        effacable
      />
      <Reglage
        libelle="Vent"
        icone={<IcVent taille={16} className="text-sourdine" />}
        unite="km/h"
        valeur={releve?.vent ?? null}
        min={0}
        max={90}
        onChange={(vent) => saisir({ vent })}
        effacable
      />

      <p className="mt-6 text-[12.5px] leading-snug text-sourdine">
        Une saisie à la main est gardée trois heures ; ensuite la météo relevée reprend la main.
      </p>

      <div className="sticky bottom-0 -mx-5 mt-5 flex gap-2.5 bg-haut px-5 pt-3">
        <button
          type="button"
          onClick={actualiser}
          disabled={etat === "charge" || !enLigne}
          className="presse inline-flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-surface-2 text-[14.5px] font-bold disabled:opacity-40"
        >
          <IcActualiser taille={16} className={etat === "charge" ? "tourne" : ""} />
          Météo actuelle
        </button>
        <button type="button" onClick={onFermer} className="presse min-h-[52px] flex-1 rounded-full bg-encre text-[14.5px] font-bold text-sur-encre">
          Terminé
        </button>
      </div>
    </Feuille>
  );
}

function FeuilleVille({ onFermer, enLigne }: { onFermer: () => void; enLigne: boolean }) {
  const listeVilles = useStock(villes);
  const idVille = useStock(villeCourante);
  const [requete, setRequete] = useState("");
  const [resultats, setResultats] = useState<Ville[]>([]);
  const [etat, setEtat] = useState<"repos" | "charge" | "erreur">("repos");

  useEffect(() => {
    if (requete.trim().length < 2) {
      setResultats([]);
      setEtat("repos");
      return;
    }
    const controle = new AbortController();
    setEtat("charge");
    const minuteur = setTimeout(() => {
      chercherVilles(requete, controle.signal)
        .then((r) => {
          setResultats(r);
          setEtat("repos");
        })
        .catch((e: unknown) => {
          if ((e as Error).name !== "AbortError") setEtat("erreur");
        });
    }, 300);
    return () => {
      clearTimeout(minuteur);
      controle.abort();
    };
  }, [requete]);

  const choisir = (v: Ville) => {
    villes.ecrire((avant) => (avant.some((x) => x.id === v.id) ? avant : [...avant, v]));
    villeCourante.ecrire(v.id);
    onFermer();
  };
  const retirer = (id: string) => {
    villes.ecrire((avant) => (avant.length > 1 ? avant.filter((v) => v.id !== id) : avant));
    if (id === idVille) villeCourante.ecrire(villes.lire()[0]!.id);
  };

  return (
    <Feuille titre="Où es-tu ?" onFermer={onFermer}>
      <label className="flex min-h-[52px] items-center gap-3 rounded-full bg-surface px-4.5">
        <IcRecherche taille={18} className="shrink-0 text-sourdine" />
        <input
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          placeholder="Chercher une ville"
          aria-label="Chercher une ville"
          autoComplete="off"
          className="w-full bg-transparent text-[16px] outline-none placeholder:text-sourdine"
        />
      </label>

      {!enLigne ? (
        <p className="mt-4 text-[13.5px] text-sourdine">La recherche de ville demande du réseau. Tes villes favorites restent disponibles.</p>
      ) : etat === "erreur" ? (
        <p className="mt-4 text-[13.5px] text-mauvais">Recherche impossible pour l'instant.</p>
      ) : etat === "charge" ? (
        <p className="mt-4 text-[13.5px] text-sourdine">Recherche…</p>
      ) : requete.trim().length >= 2 && resultats.length === 0 ? (
        <p className="mt-4 text-[13.5px] text-sourdine">Aucune ville trouvée.</p>
      ) : null}

      {resultats.length > 0 && (
        <ul className="mt-2">
          {resultats.map((v) => (
            <li key={v.id} className="border-b border-trait last:border-0">
              <button type="button" onClick={() => choisir(v)} className="presse flex min-h-[60px] w-full items-center gap-3.5 text-left">
                <IcLieu taille={18} className="shrink-0 text-accent-fort" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-semibold">{v.nom}</span>
                  <span className="block truncate text-[12.5px] text-sourdine">{[v.region, v.pays].filter(Boolean).join(", ")}</span>
                </span>
                <IcPlus taille={16} className="shrink-0 text-sourdine" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3 className="surtitre mt-7">Mes villes</h3>
      <ul className="mt-1">
        {listeVilles.map((v) => (
          <li key={v.id} className="flex items-center gap-1 border-b border-trait last:border-0">
            <button type="button" onClick={() => choisir(v)} className="presse flex min-h-[60px] min-w-0 flex-1 items-center gap-3.5 text-left">
              <span className={`inline-flex size-[22px] shrink-0 items-center justify-center rounded-full ${v.id === idVille ? "bg-encre text-sur-encre" : "bg-surface-2 text-transparent"}`}>
                <IcCoche taille={13} strokeWidth={2.6} />
              </span>
              <span className="nom text-[23px]">{v.nom}</span>
              <span className="truncate text-[12.5px] text-sourdine">{v.pays}</span>
            </button>
            {listeVilles.length > 1 && (
              <button type="button" onClick={() => retirer(v.id)} aria-label={`Retirer ${v.nom}`} className="presse inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sourdine">
                <IcCroix taille={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Feuille>
  );
}

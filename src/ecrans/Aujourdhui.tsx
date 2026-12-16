import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { catalogue, parfumParId } from "../domaine/catalogue";
import { groupeDe } from "../domaine/familles";
import { MOMENTS, OCCASIONS } from "../domaine/listes";
import { detailEnClair } from "../domaine/explication";
import { OU_EST_LE_FLACON, OU_JE_SUIS, type Endroit } from "../domaine/flacons";
import { estProposable, pourLOccasion, recommander, type Contexte, type DonneesPerso, type Facteur, type Proposition, type Resultat } from "../domaine/reco";
import { conditionsEnClair, LIBELLE_VENT } from "../domaine/regles";
import type { Moment, NiveauVent, Occasion, Parfum } from "../domaine/schema";
import { LIBELLE_DOSAGE, LIBELLE_MOMENT, LIBELLE_OCCASION, nombre, libelleProjection } from "../domaine/texte";
import { ajouterAuJournal, journal, retirerDuJournal, type PlaceAuClassement } from "../etat/journal";
import { decalageDe, disponiblesPour, donneesPourMoteur, endroitDe, usePerso, type VuePerso } from "../etat/perso";
import {
  choix,
  dateLocale,
  DUREE_SAISIE,
  momentDeLHeure,
  niveauVentDe,
  releves,
  ventChoisiDe,
  ventDetecteDe,
  villeCourante,
  villes,
  type Releve,
  type Ville,
} from "../etat/reglages";
import { useStock } from "../etat/stock";
import { chercherVilles, meteoActuelle } from "../meteo/openMeteo";
import { Lien } from "../routeur";
import { Anneau, Badge, BoutonRond, PastilleFamille, Puce, Rubrique, Segmente } from "../ui/Composants";
import { FeuilleClimat, libelleDeBande } from "../ui/Climat";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import { compteDesFlacons, FeuilleFlacons } from "../ui/Flacons";
import { FeuilleOccasion } from "../ui/Occasion";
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
  const perso = usePerso();
  const [feuille, setFeuille] = useState<"ville" | "conditions" | "pourquoi" | "climat" | "autre" | "occasion" | "flacons" | null>(null);
  /** Le port que je viens d'inscrire sans occasion : la feuille « Pour quelle occasion ? » le complète. */
  const [aPreciser, setAPreciser] = useState<string | null>(null);
  const [etatMeteo, setEtatMeteo] = useState<EtatMeteo>("repos");
  const [rang, setRang] = useState(0);
  const bande = useRef<HTMLDivElement>(null);

  const ville = listeVilles.find((v) => v.id === idVille) ?? listeVilles[0]!;
  const releve = tousLesReleves[ville.id] ?? null;
  const moment = mesChoix.moment ?? momentDeLHeure();
  /** Mon ressenti du climat de cette ville : 25 °C à Dubaï ne se vivent pas comme 25 °C en France. */
  const decalage = decalageDe(perso, ville.id);
  /** Mes flacons ici : où je suis (d'après la ville, ou ma correction) et ceux que j'y ai. `null` : rien de dit, tous proposables. */
  const ici = endroitDe(perso, ville);
  const disponibles = useMemo(() => disponiblesPour(perso, ici), [perso, ici]);
  const flacons = compteDesFlacons(perso, ici);

  const actualiser = useCallback(async () => {
    setEtatMeteo("charge");
    try {
      const r = await meteoActuelle(ville);
      // Le niveau de vent que j'ai choisi à la main survit au relevé : il prime tant qu'il est récent.
      releves.ecrire((avant) => ({ ...avant, [ville.id]: { ...r, ventChoisi: avant[ville.id]?.ventChoisi ?? null } }));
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
    const perime = !r || age > (r.source === "auto" ? UNE_DEMI_HEURE : DUREE_SAISIE);
    if (perime && navigator.onLine) void actualiser();
    else setEtatMeteo("repos");
  }, [ville.id, actualiser]);

  const saisir = (partiel: Partial<Pick<Releve, "temperature" | "humidite">>) => {
    releves.ecrire((avant) => {
      const base: Releve = avant[ville.id] ?? { temperature: 20, humidite: null, vent: null, rafales: null, source: "manuel", le: "" };
      return { ...avant, [ville.id]: { ...base, ...partiel, source: "manuel", le: new Date().toISOString() } };
    });
    setEtatMeteo("repos");
  };
  /** Mon ressenti du vent prime sur la météo ; `null` revient au niveau détecté. */
  const choisirVent = (niveau: NiveauVent | null) => {
    releves.ecrire((avant) => {
      const le = new Date().toISOString();
      const base: Releve = avant[ville.id] ?? { temperature: 20, humidite: null, vent: null, rafales: null, source: "manuel", le };
      return { ...avant, [ville.id]: { ...base, ventChoisi: niveau ? { niveau, le } : null } };
    });
    setEtatMeteo("repos");
  };

  const contexte: Contexte | null = useMemo(
    () =>
      releve
        ? {
            temperature: releve.temperature,
            humidite: releve.humidite,
            vent: niveauVentDe(releve),
            moment,
            occasion: mesChoix.occasion,
            dedans: mesChoix.dedans,
            decalage,
          }
        : null,
    [releve, moment, mesChoix.occasion, mesChoix.dedans, decalage],
  );
  const donnees = useMemo(() => donneesPourMoteur(perso, entrees), [perso, entrees]);
  const resultat = useMemo(() => (contexte ? recommander(catalogue, contexte, donnees, disponibles) : null), [contexte, donnees, disponibles]);

  /** Ce que « Que porter ? » dit de ce parfum à cet instant : le journal le retient avec le port. */
  const placeDe = (id: string): PlaceAuClassement | null => {
    const rang = resultat?.classement.findIndex((x) => x.parfum.id === id) ?? -1;
    if (!resultat || rang < 0) return null;
    const liste = resultat.propositions.some((x) => x.parfum.id === id) ? "trois" : resultat.classement[rang]!.compatible ? "compatibles" : "reste";
    return { rang: rang + 1, sur: resultat.classement.length, adequation: resultat.classement[rang]!.adequation, liste };
  };
  /** Inscrit le port au journal avec tout le contexte : ville, météo, moment, dehors ou dedans, occasion. */
  const porter = (parfum: Parfum) => {
    if (!contexte || !releve) return;
    const entree = ajouterAuJournal({
      parfumId: parfum.id,
      comboId: null,
      ville: ville.nom,
      meteo: { temperature: contexte.temperature, humidite: contexte.humidite, vent: releve.vent, rafales: releve.rafales ?? null, niveauVent: contexte.vent },
      moment: contexte.moment,
      occasion: contexte.occasion,
      dedans: contexte.dedans,
      proposition: placeDe(parfum.id),
    });
    // Pas d'occasion choisie en haut de page : la demander d'un geste, pour que le journal dise quand je porte quoi.
    if (contexte.occasion) {
      setFeuille((f) => (f === "autre" ? null : f));
    } else {
      setAPreciser(entree.id);
      setFeuille("occasion");
    }
  };
  const aujourdHui = dateLocale();
  const portsDuJour = entrees.filter((e) => e.date === aujourdHui);
  const porteAujourdHui = (id: string) => portsDuJour.find((e) => e.parfumId === id);
  const entreeAPreciser = aPreciser ? entrees.find((e) => e.id === aPreciser) : undefined;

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
            <span className="nom text-[26px]">{ville.nom}</span>
            <IcBas taille={17} className="mt-1.5 text-sourdine" />
          </button>
          {autresVilles.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => villeCourante.ecrire(v.id)}
              className="presse nom min-h-11 shrink-0 text-[16px] text-sourdine"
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
            <span className="chiffre block text-[clamp(74px,24vw,96px)] whitespace-nowrap" aria-live="polite">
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
        {/* Comment je vis cette température ici : c'est elle qui situe les parfums et mes goûts. */}
        {releve && resultat && (
          <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] leading-snug text-sourdine">
            <span>
              {resultat.corpsChauffe ? (
                <>Au sport, le corps chauffe, je compte {nombre(Math.round(resultat.temperatureDeReference))} °C : </>
              ) : mesChoix.dedans ? (
                <>Dedans, ≈ {nombre(Math.round(resultat.temperatureDeReference))} °C : </>
              ) : decalage !== 0 ? (
                <>
                  À {ville.nom}, {nombre(Math.round(releve.temperature))} °C comptent pour {nombre(Math.round(resultat.temperatureDeReference))} °C :{" "}
                </>
              ) : (
                <>Pour moi, {nombre(Math.round(releve.temperature))} °C : </>
              )}
              <span className="font-bold text-texte-2">{libelleDeBande(resultat.bande).toLowerCase()}</span>.
            </span>
            <button type="button" onClick={() => setFeuille("climat")} className="-my-2 min-h-11 font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
              Régler mon ressenti
            </button>
          </p>
        )}
        {/* Mes flacons ici : je ne propose que ceux que j'ai là où je suis. */}
        <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] leading-snug text-sourdine">
          <span>
            {flacons ? (
              <>
                Tu es {OU_JE_SUIS[ici]} :{" "}
                <span className="font-bold text-texte-2">
                  {flacons.ici} flacon{flacons.ici > 1 ? "s" : ""} sur {flacons.sur}
                </span>{" "}
                avec toi.
              </>
            ) : (
              <>Tous mes flacons sont proposés.</>
            )}
          </span>
          <button type="button" onClick={() => setFeuille("flacons")} className="-my-2 min-h-11 font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
            {flacons ? "Mes flacons ici" : "Dire lesquels j'ai ici"}
          </button>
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
      {releve && (
        <div className="mt-2 px-5">
          <ChoixVent releve={releve} onChange={choisirVent} />
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-[12.5px] leading-snug text-sourdine">
            <LegendeVent releve={releve} />
            {ventChoisiDe(releve) && (
              <button type="button" onClick={() => choisirVent(null)} className="-my-2 min-h-11 font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
                Revenir à la météo
              </button>
            )}
          </p>
        </div>
      )}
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
      {!resultat || !contexte ? (
        <div className="mx-5 mt-9 rounded-[30px] bg-surface px-7 py-10 text-center">
          <p className="nom text-[24px]">Quel temps fait-il ?</p>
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
          {!choisie ? (
            <RienAProposer resultat={resultat} occasion={contexte.occasion} ici={ici} flacons={flacons} onFlacons={() => setFeuille("flacons")} />
          ) : (
            <>
              <div className="mt-9">
                <Rubrique mention={propositions.length > 1 ? `${rang + 1} / ${propositions.length}` : undefined}>{titreDesPropositions(resultat)}</Rubrique>
              </div>
              {/* Occasion stricte (le sport) : seuls les parfums prévus pour elle sont montrés. */}
              {strict(contexte.occasion) && (
                <p className={`mx-5 mt-3 text-[13px] leading-snug ${resultat.aucunPrevu ? "rounded-[20px] bg-mauvais/12 px-4 py-3 font-semibold text-mauvais" : "text-sourdine"}`}>
                  {resultat.aucunPrevu
                    ? `Aucun parfum prévu ${pourLOccasion(contexte.occasion!)} avec toi : voici le moins gênant.`
                    : `Je ne montre ici que les parfums prévus ${pourLOccasion(contexte.occasion!)}.`}
                </p>
              )}

              <div ref={bande} onScroll={surDefilement} className="defile mt-4 flex snap-x snap-mandatory scroll-px-5 gap-3 px-5">
                {propositions.map((p, i) => (
                  <Affiche key={p.parfum.id} p={p} rang={i + 1} courante={i === rang} />
                ))}
              </div>

              <div className={`mt-4 justify-center gap-1 ${propositions.length > 1 ? "flex" : "hidden"}`} role="tablist" aria-label="Proposition affichée">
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
                onPorter={() => porter(choisie.parfum)}
                onPourquoi={() => setFeuille("pourquoi")}
              />
            </>
          )}

          {!perso.gouts?.valideLe && (
            <Lien vers="/plus/gouts" className="presse mx-5 mt-6 flex items-center gap-3 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13px] leading-snug text-texte-2">
              <span className="min-w-0 flex-1">
                Ta grille de goûts attend ta validation : elle compte dans chaque classement.
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-bold text-texte">
                Mes goûts <IcDroite taille={14} />
              </span>
            </Lien>
          )}

          {/* Sous les trois : tous ceux qui conviennent aussi, chacun inscrit au journal d'un geste. */}
          {choisie && (
            <>
              <div className="mt-12">
                <Rubrique mention={resultat.compatibles.length > 0 ? `${resultat.compatibles.length} parfum${resultat.compatibles.length > 1 ? "s" : ""}` : undefined}>
                  Aussi compatibles
                </Rubrique>
              </div>
              <p className="mt-2 px-5 text-[13px] leading-snug text-sourdine">
                {resultat.compatibles.length > 0 ? (
                  <>
                    Leur fiche convient aussi {criteres(contexte, resultat)}. Du mieux classé au moins bien classé.
                  </>
                ) : (
                  <>
                    Aucun autre parfum ne convient à la fois {criteres(contexte, resultat)}.
                  </>
                )}
              </p>
              {resultat.compatibles.length > 0 && (
                <ul className="mt-1 px-5">
                  {resultat.compatibles.map((p) => (
                    <LignePort key={p.parfum.id} parfum={p.parfum} porte={porteAujourdHui(p.parfum.id)?.id ?? null} onPorter={() => porter(p.parfum)}>
                      Adéquation {p.adequation} %
                      <span className={`block ${p.projection.surMaPeau ? "text-accent-fort" : ""}`}>{libelleProjection(p.projection.puissance)}</span>
                    </LignePort>
                  ))}
                </ul>
              )}
            </>
          )}

          <div className="mt-5 px-5">
            <button
              type="button"
              onClick={() => setFeuille("autre")}
              className="presse flex min-h-[52px] w-full items-center justify-between gap-3 rounded-full bg-surface pr-4 pl-5 text-[14.5px] font-bold"
            >
              <span>Je porte autre chose</span>
              <IcDroite taille={16} className="shrink-0 text-sourdine" />
            </button>
            {portsDuJour.length > 0 && (
              <p className="mt-3 text-[12.5px] leading-snug text-sourdine">
                Au journal aujourd'hui : <span className="font-semibold text-texte-2">{portsDuJour.map((e) => parfumParId(e.parfumId)?.nom ?? "parfum retiré").join(", ")}</span>.{" "}
                <Lien vers="/journal" className="inline-flex min-h-11 items-center font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
                  Ouvrir le Journal
                </Lien>
              </p>
            )}
          </div>

          {(resultat.ecartes.length > 0 || resultat.aEviter.length > 0) && (
            <>
              <div className="mt-12">
                <Rubrique>À éviter aujourd'hui</Rubrique>
              </div>
              <ul className="mt-2 px-5">
                {/* D'abord ceux qu'une de mes règles écarte, puis les trop puissants pour l'occasion, avec la raison ; ensuite les plus mal classés. */}
                {resultat.ecartes.map((x) => (
                  <li key={x.parfum.id} className="border-b border-trait last:border-0">
                    <Lien vers={`/parfum/${x.parfum.id}`} className="presse flex items-center gap-4 py-3.5">
                      <Flacon parfum={x.parfum} vignette className="size-[60px] shrink-0 rounded-[18px] opacity-70 saturate-50" />
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="nom text-[16px]">{x.parfum.nom}</span>
                          {x.type === "regle_peau" ? <Badge ton="accent">Écarté par ma règle</Badge> : <Badge ton="mauvais">Écarté {pourLOccasion(contexte.occasion!)}</Badge>}
                        </p>
                        {x.type === "regle_peau" ? (
                          <>
                            <p className="mt-1.5 text-[12.5px] leading-snug text-accent-fort">{x.raison}</p>
                            <p className="mt-0.5 text-[12px] leading-snug text-sourdine first-letter:uppercase">{conditionsEnClair(x.regle.si)}</p>
                          </>
                        ) : (
                          <>
                            <p className="mt-1.5 text-[12.5px] leading-snug text-mauvais">{x.raison}</p>
                            <p className={`mt-0.5 text-[12px] leading-snug ${x.projection.surMaPeau ? "text-accent-fort" : "text-sourdine"}`}>
                              Puissance {x.projection.puissance} sur 4, {x.projection.surMaPeau ? "d'après mon impression sur ma peau" : "d'après sa fiche"}.
                            </p>
                          </>
                        )}
                      </div>
                      <IcDroite taille={16} className="shrink-0 text-sourdine" />
                    </Lien>
                  </li>
                ))}
                {resultat.aEviter.map((p) => (
                  <li key={p.parfum.id} className="border-b border-trait last:border-0">
                    <Lien vers={`/parfum/${p.parfum.id}`} className="presse flex items-center gap-4 py-3.5">
                      <Flacon parfum={p.parfum} vignette className="size-[60px] shrink-0 rounded-[18px] opacity-70 saturate-50" />
                      <div className="min-w-0 flex-1">
                        <p className="nom text-[16px]">{p.parfum.nom}</p>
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
      {feuille === "climat" && <FeuilleClimat ville={ville} onFermer={() => setFeuille(null)} />}
      {feuille === "flacons" && <FeuilleFlacons ville={ville} onFermer={() => setFeuille(null)} />}
      {feuille === "conditions" && (
        <FeuilleConditions
          ville={ville}
          releve={releve}
          etat={etatMeteo}
          enLigne={enLigne}
          saisir={saisir}
          choisirVent={choisirVent}
          actualiser={() => void actualiser()}
          onFermer={() => setFeuille(null)}
        />
      )}
      {feuille === "pourquoi" && choisie && contexte && (
        <FeuillePourquoi p={choisie} contexte={contexte} donnees={donnees} onFermer={() => setFeuille(null)} />
      )}
      {feuille === "autre" && resultat && (
        <FeuilleAutreChose
          resultat={resultat}
          occasion={contexte?.occasion ?? null}
          perso={perso}
          ici={ici}
          disponibles={disponibles}
          porte={(id) => porteAujourdHui(id)?.id ?? null}
          onPorter={porter}
          onFermer={() => setFeuille(null)}
        />
      )}
      {feuille === "occasion" && entreeAPreciser && (
        <FeuilleOccasion
          entree={entreeAPreciser}
          intro={`${parfumParId(entreeAPreciser.parfumId)?.nom ?? "Ce parfum"} est inscrit au journal. L'occasion est facultative. Elle servira à voir ce que tu portes, et quand.`}
          onFermer={() => setFeuille(null)}
        />
      )}
    </div>
  );
}

const LE_MOMENT: Record<Moment, string> = { jour: "le jour", soir: "le soir", nuit: "la nuit" };
const SCORE = catalogue.regles_reco.score;

/** Une occasion stricte (le sport) : l'écran ne montre que les parfums prévus pour elle. */
function strict(occasion: Occasion | null): occasion is Occasion {
  return occasion !== null && SCORE.occasion.strictes.includes(occasion);
}

function titreDesPropositions(resultat: Resultat): string {
  if (resultat.aucunPrevu) return "Le moins gênant";
  const n = resultat.propositions.length;
  return n >= 3 ? "Mes trois parfums" : n === 2 ? "Mes deux parfums" : "Mon parfum";
}

/** Ce que cochent les fiches « aussi compatibles » : le moment (sauf pour le sport), la température, l'occasion choisie. */
function criteres(contexte: Contexte, resultat: Resultat): string {
  const { occasion } = contexte;
  const temperature = resultat.corpsChauffe ? "à la chaleur de l'effort" : "à cette température";
  const debut = occasion && SCORE.moment.ignore_pour_occasions.includes(occasion) ? temperature : `${LE_MOMENT[contexte.moment]}, ${temperature}`;
  return occasion ? `${debut} et ${pourLOccasion(occasion)}` : debut;
}

/** Aucune proposition : je n'ai ici aucun flacon qui se propose seul, ou l'occasion les écarte tous. */
function RienAProposer({
  resultat,
  occasion,
  ici,
  flacons,
  onFlacons,
}: {
  resultat: Resultat;
  occasion: Occasion | null;
  ici: Endroit;
  flacons: { ici: number; sur: number } | null;
  onFlacons: () => void;
}) {
  const tousEcartes = resultat.ecartes.length > 0;
  return (
    <div className="mx-5 mt-9 rounded-[30px] bg-surface px-7 py-9 text-center">
      <p className="nom text-[23px]">{tousEcartes && occasion ? `Rien à proposer ${pourLOccasion(occasion)}` : "Aucun flacon à proposer ici"}</p>
      <p className="mx-auto mt-3 max-w-[32ch] text-[14px] leading-relaxed text-texte-2">
        {tousEcartes
          ? `Les flacons que tu as ${OU_JE_SUIS[ici]} sont tous écartés aujourd'hui : ils sont dans « À éviter aujourd'hui », plus bas.`
          : flacons
            ? flacons.ici === 0
              ? `Aucun de tes flacons n'est noté avec toi ${OU_JE_SUIS[ici]}. Dis-moi lesquels tu as.`
              : `Parmi les ${flacons.ici} flacon${flacons.ici > 1 ? "s" : ""} que tu as ${OU_JE_SUIS[ici]}, aucun ne se propose seul. Dis-moi si d'autres sont avec toi.`
            : "Aucun parfum de la collection ne se propose seul."}
      </p>
      {flacons && (
        <button type="button" onClick={onFlacons} className="presse mt-6 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-encre text-[15px] font-bold text-sur-encre">
          Mes flacons ici
        </button>
      )}
    </div>
  );
}
const LIBELLE_HORS_PROPOSITIONS = { huile: "Huile : se porte en layering", en_pause: "En pause", base_layering: "Base de layering" } as const;

/**
 * Une ligne de parfum avec son bouton « Je le porte ». Une fois porté, la ligne le dit et le bouton devient « Annuler ».
 * Le lien vers la fiche et le bouton sont côte à côte, jamais l'un dans l'autre.
 */
function LignePort({ parfum, porte, onPorter, estompe = false, children }: { parfum: Parfum; porte: string | null; onPorter: () => void; estompe?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 border-b border-trait py-3 last:border-0">
      <Lien vers={`/parfum/${parfum.id}`} className="presse flex min-w-0 flex-1 items-center gap-3.5">
        <Flacon parfum={parfum} vignette className={`size-[56px] shrink-0 rounded-[17px] ${estompe ? "opacity-70 saturate-50" : ""}`} />
        <span className="min-w-0 flex-1">
          <span className="nom block text-[16px]">{parfum.nom}</span>
          {porte ? (
            <span className="mt-1 flex items-center gap-1.5 text-[12.5px] font-bold text-bon">
              <IcCoche taille={14} strokeWidth={2.4} /> Porté aujourd'hui
            </span>
          ) : (
            <span className="mt-1 block text-[12.5px] leading-snug font-medium text-sourdine tabular-nums">{children}</span>
          )}
        </span>
      </Lien>
      {porte ? (
        <button
          type="button"
          onClick={() => retirerDuJournal(porte)}
          aria-label={`Annuler : ${parfum.nom} porté aujourd'hui`}
          className="presse min-h-11 shrink-0 rounded-full px-3 text-[13px] font-semibold text-texte-2"
        >
          Annuler
        </button>
      ) : (
        <button
          type="button"
          onClick={onPorter}
          aria-label={`Je le porte : ${parfum.nom}`}
          className="presse min-h-11 shrink-0 rounded-full bg-surface-2 px-3.5 text-[13px] font-bold"
        >
          Je le porte
        </button>
      )}
    </li>
  );
}

/** « Je porte autre chose » : le reste de la collection, pour que le journal retienne ce que je porte vraiment. */
function FeuilleAutreChose({
  resultat,
  occasion,
  perso,
  ici,
  disponibles,
  porte,
  onPorter,
  onFermer,
}: {
  resultat: Resultat;
  occasion: Occasion | null;
  perso: VuePerso;
  ici: Endroit;
  disponibles: ReadonlySet<string> | null;
  porte: (id: string) => string | null;
  onPorter: (parfum: Parfum) => void;
  onFermer: () => void;
}) {
  const estIci = (p: Parfum) => !disponibles || disponibles.has(p.id);
  const horsPropositions = catalogue.parfums.filter((p) => !estProposable(p) && estIci(p));
  /** Les flacons qui ne sont pas avec moi : jamais proposés, mais le journal doit pouvoir dire la vérité. */
  const ailleurs = catalogue.parfums.filter((p) => !estIci(p));
  const parRegle = resultat.ecartes.filter((x) => x.type === "regle_peau");
  const tropPuissants = resultat.ecartes.filter((x) => x.type === "trop_puissant");
  const etat = (p: Parfum) => (p.format === "huile" ? "huile" : p.perso.reco === "en_pause" ? "en_pause" : "base_layering");
  return (
    <Feuille titre="Je porte autre chose" onFermer={onFermer}>
      <p className="text-[14px] leading-snug text-texte-2">
        Le journal retient ce que tu portes vraiment, même quand ce n'est pas ce que je propose. C'est ce qui dira, dans quelques semaines, ce que tu
        mets le plus.
      </p>
      {resultat.moinsAdaptes.length > 0 && (
        <>
          <p className="surtitre mt-6">Moins adaptés aujourd'hui</p>
          <ul className="mt-1">
            {resultat.moinsAdaptes.map((p) => (
              <LignePort key={p.parfum.id} parfum={p.parfum} porte={porte(p.parfum.id)} onPorter={() => onPorter(p.parfum)}>
                {p.raisons[0] ? p.raisons[0].texte : `Adéquation ${p.adequation} %`}
              </LignePort>
            ))}
          </ul>
        </>
      )}
      {parRegle.length > 0 && (
        <>
          <p className="surtitre mt-6">Écartés par mes règles</p>
          <ul className="mt-1">
            {parRegle.map((x) => (
              <LignePort key={x.parfum.id} parfum={x.parfum} porte={porte(x.parfum.id)} onPorter={() => onPorter(x.parfum)} estompe>
                {x.raison}
              </LignePort>
            ))}
          </ul>
        </>
      )}
      {tropPuissants.length > 0 && (
        <>
          <p className="surtitre mt-6">Écartés {occasion ? pourLOccasion(occasion) : "pour l'occasion"}</p>
          <ul className="mt-1">
            {tropPuissants.map((x) => (
              <LignePort key={x.parfum.id} parfum={x.parfum} porte={porte(x.parfum.id)} onPorter={() => onPorter(x.parfum)} estompe>
                {x.raison}
              </LignePort>
            ))}
          </ul>
        </>
      )}
      {horsPropositions.length > 0 && (
        <>
          <p className="surtitre mt-6">Jamais proposés seuls</p>
          <ul className="mt-1">
            {horsPropositions.map((p) => (
              <LignePort key={p.id} parfum={p} porte={porte(p.id)} onPorter={() => onPorter(p)}>
                {LIBELLE_HORS_PROPOSITIONS[etat(p)]}
              </LignePort>
            ))}
          </ul>
        </>
      )}
      {ailleurs.length > 0 && (
        <>
          <p className="surtitre mt-6">Pas avec moi {OU_JE_SUIS[ici]}</p>
          <ul className="mt-1">
            {ailleurs.map((p) => (
              <LignePort key={p.id} parfum={p} porte={porte(p.id)} onPorter={() => onPorter(p)} estompe>
                Noté {OU_EST_LE_FLACON[perso.flacons[p.id]!]}
              </LignePort>
            ))}
          </ul>
        </>
      )}
    </Feuille>
  );
}

/** Les trois boutons de vent : le niveau retenu est coché ; un appui le corrige. */
function ChoixVent({ releve, onChange }: { releve: Releve | null; onChange: (niveau: NiveauVent) => void }) {
  const deuxLignes = (haut: string) => (
    <span>
      {haut}
      <br />
      de vent
    </span>
  );
  return (
    <Segmente<NiveauVent>
      libelle="Vent"
      valeur={niveauVentDe(releve)}
      onChange={onChange}
      options={[
        { valeur: "calme", libelle: deuxLignes("Pas") },
        { valeur: "sensible", libelle: deuxLignes("Un peu") },
        { valeur: "fort", libelle: deuxLignes("Beaucoup") },
      ]}
    />
  );
}

/** D'où vient le niveau de vent affiché : de la météo (vent moyen et rafales) ou de mon choix. */
function LegendeVent({ releve }: { releve: Releve }) {
  const detecte = ventDetecteDe(releve);
  const mesures = [releve.vent != null && `${releve.vent} km/h`, releve.rafales != null && `rafales ${releve.rafales} km/h`].filter(Boolean).join(", ");
  const meteo = detecte ? `${LIBELLE_VENT[detecte].toLowerCase()}${mesures ? ` (${mesures})` : ""}` : null;
  if (ventChoisiDe(releve)) {
    return <span>Vent choisi à la main{meteo ? ` · la météo indique : ${meteo}` : ""}.</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <IcVent taille={14} className="shrink-0" />
      {meteo ? `Vent détecté : ${meteo}.` : "Pas de relevé de vent : choisis le niveau."}
    </span>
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
          className="aspect-[5/6] rounded-[36px] shadow-carte [--marge:9%_18%_38%]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] rounded-b-[36px] bg-linear-to-t from-[var(--scene)] via-[color-mix(in_oklab,var(--scene)_78%,transparent)] to-transparent px-5 pt-20 pb-5">
          <p className="surtitre text-texte-2!">{parfum.marque}</p>
          <h3 className="nom mt-1.5 text-[29px]">{parfum.nom}</h3>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] font-medium text-texte-2">
            <PastilleFamille idParfum={parfum.id} />
            <span className="text-sourdine">·</span>
            {parfum.concentration}
          </p>
          {/* D'après la puissance utilisée par le moteur : en couleur d'accent quand elle vient de mon impression. */}
          <p className="mt-2.5">
            <Badge ton={p.projection.surMaPeau ? "accent" : "verre"}>
              {libelleProjection(p.projection.puissance)}
              {p.projection.surMaPeau && " sur ma peau"}
            </Badge>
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

/** Pourquoi le dosage affiché n'est pas celui de la fiche : au sport on dose léger ; au bureau et en voyage, un parfum très puissant se réduit. */
function noteDuDosage(occasion: Occasion): string {
  return SCORE.occasion.strictes.includes(occasion) ? `Dosage léger ${pourLOccasion(occasion)} : le corps chauffe` : `Réduit ${pourLOccasion(occasion)} : il projette très fort`;
}

/** Le détail de la proposition affichée : le geste, les raisons, le dosage, le layering. */
function Detail({ p, porte, onPorter, onPourquoi }: { p: Proposition; porte: string | null; onPorter: () => void; onPourquoi: () => void }) {
  const { parfum } = p;
  return (
    <div className="apparait mt-3 px-5">
      {porte ? (
        <>
          <div className="flex min-h-14 items-center justify-between rounded-full bg-bon/14 pr-2 pl-5 text-[15px] font-bold text-bon">
            <span className="flex items-center gap-2.5">
              <IcCoche taille={18} strokeWidth={2.4} /> Porté aujourd'hui
            </span>
            <button type="button" onClick={() => retirerDuJournal(porte)} className="presse min-h-10 rounded-full px-4 text-[13px] font-semibold text-texte-2">
              Annuler
            </button>
          </div>
          <p className="mt-2 text-center text-[12.5px] text-sourdine">
            Plus tard, dis-moi comment c'était :{" "}
            <Lien vers="/journal" className="inline-flex min-h-11 items-center font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
              ouvrir le Journal
            </Lien>
          </p>
        </>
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
      <button
        type="button"
        onClick={onPourquoi}
        className="presse mt-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-full bg-surface pr-4 pl-5 text-[14px] font-bold"
      >
        <span>Pourquoi ?</span>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-sourdine tabular-nums">
          {nombre(p.score)} points <IcDroite taille={15} />
        </span>
      </button>

      <dl className="mt-7 grid grid-cols-2 gap-2.5">
        <Fait terme="Dosage">
          <span className="nom block text-[20px]">{dosageEnClair(p.dosage.sprays)}</span>
          <span className={`mt-1.5 block text-[12px] leading-snug ${p.dosage.regle ? "text-accent-fort" : "text-sourdine"}`}>
            {p.dosage.regle
              ? `Ma règle : ${p.dosage.regle.raison}`
              : p.dosage.selonOccasion
                ? noteDuDosage(p.dosage.selonOccasion)
                : LIBELLE_DOSAGE[p.dosage.contexte]}
          </span>
        </Fait>
        <Fait terme="Zones">
          <span className="block text-[14px] leading-snug text-texte-2 first-letter:uppercase">{parfum.usage.zones}</span>
        </Fait>
      </dl>

      <p className="mt-2.5 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13.5px] leading-snug text-texte-2">
        {parfum.usage.conseil_climat}
      </p>

      {p.retoursPeau.length > 0 && (
        <div className="mt-6 border-l-2 border-accent pl-4">
          <p className="surtitre text-accent-fort!">Sur ma peau</p>
          <ul className="mt-2 grid grid-cols-1 gap-2">
            {p.retoursPeau.map((r) => (
              <li key={r} className="citation text-accent-fort">
                « {r} »
              </li>
            ))}
          </ul>
        </div>
      )}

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
              <span className="nom block text-[17px]">{p.layering.partenaire.nom}</span>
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

/** « Pourquoi ? » : chaque terme du score, en clair, et leur total. */
function FeuillePourquoi({ p, contexte, donnees, onFermer }: { p: Proposition; contexte: Contexte; donnees: DonneesPerso; onFermer: () => void }) {
  const lignes = detailEnClair(catalogue, p, contexte, donnees);
  const points = (n: number) => (n > 0 ? `+${nombre(n)}` : nombre(n));
  return (
    <Feuille titre="Pourquoi ?" onFermer={onFermer}>
      <p className="text-[13.5px] leading-snug text-texte-2">
        <span className="font-bold text-texte">{p.parfum.nom}</span> : le détail de ses points dans les conditions du moment.
      </p>
      <dl className="mt-4 grid grid-cols-1 divide-y divide-trait">
        {lignes.map((l, i) => (
          <div key={l.rubrique + i} className="flex items-start justify-between gap-4 py-3">
            <dt className="min-w-0">
              <span className={`surtitre block ${l.perso ? "text-accent-fort!" : ""}`}>{l.rubrique}</span>
              <span className={`mt-1 block text-[14px] leading-snug ${l.perso ? "text-accent-fort" : "text-texte-2"}`}>{l.texte}</span>
              {l.precision && <span className="mt-1 block text-[12px] leading-snug text-sourdine">{l.precision}</span>}
            </dt>
            <dd className={`shrink-0 pt-4 text-[16px] font-bold tabular-nums ${i === 0 || l.points === 0 ? "text-sourdine" : l.points > 0 ? "text-bon" : "text-mauvais"}`}>
              {i === 0 ? nombre(l.points) : points(l.points)}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t-2 border-trait-fort py-4">
        <p className="nom text-[19px]">Total</p>
        <p className="nom text-[24px] tabular-nums">{nombre(p.score)} points</p>
      </div>
      <p className="text-[12.5px] leading-snug text-sourdine">
        Adéquation {p.adequation} % : ce total rapporté au meilleur score possible dans ces conditions.
      </p>
      {p.dosage.regle && (
        <p className="mt-4 rounded-[22px] bg-accent/12 p-4 text-[13.5px] leading-snug text-accent-fort">
          Dosage : {dosageEnClair(p.dosage.sprays)}, d'après ma règle. {p.dosage.regle.raison}
        </p>
      )}
      {p.dosage.selonOccasion && (
        <p className="mt-4 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13.5px] leading-snug text-texte-2">
          Dosage : {dosageEnClair(p.dosage.sprays)} {pourLOccasion(p.dosage.selonOccasion)}, au lieu de « {dosageEnClair(p.parfum.usage.dosage_sprays[p.dosage.contexte])} » sur sa
          fiche. {SCORE.occasion.strictes.includes(p.dosage.selonOccasion) ? "Le corps chauffe et fait diffuser : on dose léger." : "Il projette très fort : en lieu clos, il se fait sentir avec moins."}
        </p>
      )}
      {p.retoursPeau.length > 0 && (
        <div className="mt-5">
          <p className="surtitre">Mes retours sur ma peau</p>
          <ul className="mt-2.5 grid grid-cols-1 gap-2">
            {p.retoursPeau.map((r) => (
              <li key={r} className="citation text-[14.5px] text-texte-2">
                « {r} »
              </li>
            ))}
          </ul>
        </div>
      )}
    </Feuille>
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
  choisirVent,
  actualiser,
  onFermer,
}: {
  ville: Ville;
  releve: Releve | null;
  etat: EtatMeteo;
  enLigne: boolean;
  saisir: (partiel: Partial<Pick<Releve, "temperature" | "humidite">>) => void;
  choisirVent: (niveau: NiveauVent | null) => void;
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
        <p className="chiffre text-[76px]" aria-live="polite">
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
      <div className="mt-7">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-texte-2">
          <IcVent taille={16} className="text-sourdine" />
          Vent
        </p>
        <div className="mt-3">
          <ChoixVent releve={releve} onChange={choisirVent} />
        </div>
        {releve && (
          <p className="mt-2 text-[12.5px] leading-snug text-sourdine">
            <LegendeVent releve={releve} />
          </p>
        )}
      </div>

      <p className="mt-6 text-[12.5px] leading-snug text-sourdine">
        Une saisie à la main, vent compris, est gardée trois heures ; ensuite la météo relevée reprend la main.
      </p>

      <div className="pied-feuille -mx-5 mt-5 flex gap-2.5 bg-haut px-5 pt-3">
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
              <span className="nom text-[17px]">{v.nom}</span>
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

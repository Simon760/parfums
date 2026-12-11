import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { catalogue } from "../domaine/catalogue";
import { recommander, type Contexte, type Facteur, type Proposition } from "../domaine/reco";
import { MOMENTS, OCCASIONS } from "../domaine/listes";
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
import { Anneau, Badge, PastilleFamille, Puce, Segmente, Titre } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import {
  IcActualiser,
  IcCoche,
  IcCroix,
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

export function Aujourdhui() {
  const listeVilles = useStock(villes);
  const idVille = useStock(villeCourante);
  const tousLesReleves = useStock(releves);
  const mesChoix = useStock(choix);
  const entrees = useStock(journal);
  const enLigne = useEnLigne();
  const [feuilleVille, setFeuilleVille] = useState(false);
  const [etatMeteo, setEtatMeteo] = useState<"repos" | "charge" | "erreur">("repos");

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

  return (
    <div className="pb-6">
      <Titre
        sous={
          <span className="flex items-center gap-2">
            <span className="first-letter:uppercase">{jourLong()}</span>
            {!enLigne && (
              <Badge ton="neutre">
                <IcHorsLigne taille={13} /> Hors ligne
              </Badge>
            )}
          </span>
        }
      >
        Aujourd'hui
      </Titre>

      {/* Où suis-je ? */}
      <div className="defile mt-5 flex gap-2 px-5">
        {listeVilles.map((v) => (
          <Puce key={v.id} actif={v.id === ville.id} onClick={() => villeCourante.ecrire(v.id)}>
            <IcLieu taille={16} />
            {v.nom}
          </Puce>
        ))}
        <button
          type="button"
          onClick={() => setFeuilleVille(true)}
          aria-label="Autre ville"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-dashed border-sourdine/70 text-texte-2"
        >
          <IcPlus taille={18} />
        </button>
      </div>

      {/* Quel temps fait-il ? */}
      <section className="mx-5 mt-3 rounded-3xl border border-trait bg-surface p-4" aria-label="Météo">
        <div className="flex items-center gap-2.5">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
            <button
              type="button"
              aria-label="Un degré de moins"
              onClick={() => saisir({ temperature: (releve?.temperature ?? 20) - 1 })}
              className="inline-flex size-11 items-center justify-center rounded-full border border-trait text-texte-2 active:bg-surface-2"
            >
              <IcMoins taille={18} />
            </button>
            <p className="nom min-w-0 text-center text-[clamp(38px,12vw,50px)] whitespace-nowrap tabular-nums" aria-live="polite">
              {releve ? (
                <>
                  {nombre(Math.round(releve.temperature))}
                  <span className="ml-0.5 align-top font-sans text-[0.4em] leading-[1.7] font-normal text-texte-2">°C</span>
                </>
              ) : (
                "–"
              )}
            </p>
            <button
              type="button"
              aria-label="Un degré de plus"
              onClick={() => saisir({ temperature: (releve?.temperature ?? 20) + 1 })}
              className="inline-flex size-11 items-center justify-center rounded-full border border-trait text-texte-2 active:bg-surface-2"
            >
              <IcPlus taille={18} />
            </button>
          </div>
          <div className="grid shrink-0 gap-1.5">
            <ChampNombre
              icone={<IcGoutte taille={16} />}
              libelle="Humidité"
              unite="%"
              valeur={releve?.humidite ?? null}
              max={100}
              onChange={(humidite) => saisir({ humidite })}
            />
            <ChampNombre
              icone={<IcVent taille={16} />}
              libelle="Vent"
              unite="km/h"
              valeur={releve?.vent ?? null}
              max={200}
              onChange={(vent) => saisir({ vent })}
            />
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-trait pt-3">
          <p className="text-[12.5px] leading-snug text-sourdine">
            {etatMeteo === "charge"
              ? "Relevé en cours…"
              : etatMeteo === "erreur"
                ? "Météo indisponible : règle la température à la main."
                : !releve
                  ? "Règle la température, ou relève la météo."
                  : releve.source === "auto"
                    ? `${ville.nom}, météo relevée ${quand(releve.le)}`
                    : `Saisie à la main ${quand(releve.le)}`}
          </p>
          <button
            type="button"
            onClick={() => void actualiser()}
            disabled={etatMeteo === "charge" || !enLigne}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-surface-2 px-4 text-[13px] font-semibold text-accent-fort disabled:opacity-45"
          >
            <IcActualiser taille={16} className={etatMeteo === "charge" ? "tourne" : ""} />
            Météo actuelle
          </button>
        </div>
      </section>

      {/* Dans quel contexte ? */}
      <div className="mt-3 grid grid-cols-1 gap-2 px-5 min-[360px]:grid-cols-[1.35fr_1fr]">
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
      <div className="defile mt-3 flex gap-2 px-5" role="group" aria-label="Occasion (facultative)">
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
        <div className="mx-5 mt-8 rounded-3xl border border-dashed border-sourdine/60 p-6 text-center">
          <p className="nom text-[24px]">Quel temps fait-il ?</p>
          <p className="mt-2 text-[14px] text-texte-2">
            Règle la température avec − et +, ou touche « Météo actuelle ». Les propositions arrivent aussitôt.
          </p>
        </div>
      ) : (
        <>
          <h2 className="surtitre mt-8 px-5">Mes trois parfums</h2>
          <div className="mt-3 grid grid-cols-1 gap-4 px-5">
            {resultat.propositions.map((p, i) => (
              <CarteProposition
                key={p.parfum.id}
                p={p}
                rang={i + 1}
                porte={porteAujourdHui(p.parfum.id)?.id ?? null}
                onPorter={() => porter(p)}
              />
            ))}
          </div>

          {resultat.autres.length > 0 && (
            <>
              <h2 className="surtitre mt-9 px-5">Autres bonnes options</h2>
              <div className="defile mt-3 flex gap-3 px-5">
                {resultat.autres.map((p) => (
                  <Lien key={p.parfum.id} vers={`/parfum/${p.parfum.id}`} className="w-[128px] shrink-0">
                    <Flacon parfum={p.parfum} className="aspect-[4/5] rounded-2xl" />
                    <p className="nom mt-2 text-[18px]">{p.parfum.nom}</p>
                    <p className="mt-0.5 text-[12px] text-sourdine tabular-nums">Adéquation {p.adequation} %</p>
                  </Lien>
                ))}
              </div>
            </>
          )}

          {resultat.aEviter.length > 0 && (
            <>
              <h2 className="surtitre mt-9 px-5">À éviter aujourd'hui</h2>
              <ul className="mt-3 grid grid-cols-1 gap-2 px-5">
                {resultat.aEviter.map((p) => (
                  <li key={p.parfum.id}>
                    <Lien
                      vers={`/parfum/${p.parfum.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-trait bg-surface p-2.5 pr-3"
                    >
                      <Flacon parfum={p.parfum} className="size-14 shrink-0 rounded-xl opacity-80" />
                      <div className="min-w-0">
                        <p className="nom text-[19px]">{p.parfum.nom}</p>
                        <p className="mt-0.5 text-[12.5px] leading-snug text-mauvais">
                          {p.raisons.map((f) => f.texte).join(" · ")}
                        </p>
                      </div>
                    </Lien>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {feuilleVille && <FeuilleVille onFermer={() => setFeuilleVille(false)} enLigne={enLigne} />}
    </div>
  );
}

function ChampNombre({
  icone,
  libelle,
  unite,
  valeur,
  max,
  onChange,
}: {
  icone: ReactNode;
  libelle: string;
  unite: string;
  valeur: number | null;
  max: number;
  onChange: (v: number | null) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-1.5 rounded-2xl bg-surface-2 px-2.5 text-[13px] text-texte-2">
      <span className="text-sourdine">{icone}</span>
      <span className="sr-only">{libelle}</span>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        placeholder="–"
        value={valeur ?? ""}
        onChange={(e) => {
          const n = e.target.value === "" ? null : Math.max(0, Math.min(max, Math.round(Number(e.target.value))));
          onChange(n !== null && Number.isNaN(n) ? null : n);
        }}
        className="w-9 bg-transparent text-right text-[16px] font-semibold text-texte tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span className="w-[30px] text-sourdine">{unite}</span>
    </label>
  );
}

function Raison({ f }: { f: Facteur }) {
  if (f.perso) {
    return (
      <li className="flex gap-2.5 rounded-xl bg-accent/10 px-3 py-2 text-[13.5px] leading-snug text-accent-fort">
        <span className="mt-px shrink-0 text-[10px] font-bold tracking-wider uppercase">Ma peau</span>
        <span>{f.texte}</span>
      </li>
    );
  }
  const pour = f.points >= 0;
  return (
    <li className="flex gap-2.5 text-[13.5px] leading-snug text-texte-2">
      <span className={`mt-0.5 shrink-0 ${pour ? "text-bon" : "text-mauvais"}`}>
        {pour ? <IcCoche taille={15} strokeWidth={2.2} /> : <IcMoins taille={15} strokeWidth={2.2} />}
      </span>
      <span>{f.texte}</span>
    </li>
  );
}

function CarteProposition({
  p,
  rang,
  porte,
  onPorter,
}: {
  p: Proposition;
  rang: number;
  porte: string | null;
  onPorter: () => void;
}) {
  const { parfum } = p;
  const premier = rang === 1;
  return (
    <article className="monte overflow-hidden rounded-3xl border border-trait bg-surface shadow-carte" style={{ animationDelay: `${(rang - 1) * 70}ms` }}>
      <div className={premier ? "" : "flex gap-4 p-4 pb-0"}>
        <Lien
          vers={`/parfum/${parfum.id}`}
          aria-label={`Fiche de ${parfum.nom}`}
          className={premier ? "relative block" : "relative block w-[104px] shrink-0"}
        >
          <Flacon parfum={parfum} prioritaire={premier} className={premier ? "aspect-[16/11]" : "aspect-[4/5] rounded-2xl"} />
          {parfum.perso.statut === "dupe" && (
            <Badge ton="plein" className="absolute top-3 left-3 z-10">
              Dupe
            </Badge>
          )}
        </Lien>
        <div className={`flex min-w-0 flex-1 items-start gap-3 ${premier ? "p-4 pb-0" : ""}`}>
          <div className="min-w-0 flex-1">
            <p className="surtitre text-accent!">N° {rang}</p>
            <h3 className={`nom mt-1 ${premier ? "text-[32px]" : "text-[25px]"}`}>
              <Lien vers={`/parfum/${parfum.id}`}>{parfum.nom}</Lien>
            </h3>
            <p className="mt-1.5 text-[13px] text-texte-2">{parfum.marque}</p>
            <PastilleFamille idParfum={parfum.id} className="mt-1 text-[12.5px] text-sourdine" />
          </div>
          <Anneau valeur={p.adequation} />
        </div>
      </div>

      <div className="p-4">
        <ul className="grid grid-cols-1 gap-2">
          {p.raisons.map((f) => (
            <Raison key={f.cle + f.texte} f={f} />
          ))}
        </ul>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-trait pt-4">
          <div>
            <dt className="surtitre">Dosage</dt>
            <dd className="mt-1 text-[15px] font-semibold">{dosageEnClair(p.dosage.sprays)}</dd>
            <dd className="text-[12px] text-sourdine">{LIBELLE_DOSAGE[p.dosage.contexte]}</dd>
          </div>
          <div>
            <dt className="surtitre">Zones</dt>
            <dd className="mt-1 text-[14px] leading-snug text-texte-2 first-letter:uppercase">{parfum.usage.zones}</dd>
          </div>
        </dl>

        <p className="mt-4 border-l border-dashed border-sourdine/70 pl-3 text-[13px] leading-snug text-texte-2">
          {parfum.usage.conseil_climat}
        </p>

        {p.retourPeau && (
          <p className="citation mt-3 border-l-2 border-accent pl-3 text-accent-fort">« {p.retourPeau} »</p>
        )}

        {p.layering && (
          <div className="mt-4 rounded-2xl bg-surface-2 p-3">
            <div className="flex items-center gap-2">
              <IcLayering taille={18} className="shrink-0 text-accent" />
              <p className="surtitre">Option layering</p>
              <Badge ton={p.layering.combo.statut === "valide" ? "bon" : "pointille"} className="ml-auto">
                {p.layering.combo.statut === "valide" ? "Validé" : "À tester"}
              </Badge>
            </div>
            <p className="mt-2 text-[14px] leading-snug">
              Avec <Lien vers={`/parfum/${p.layering.partenaire.id}`} className="font-semibold underline decoration-trait underline-offset-4">{p.layering.partenaire.nom}</Lien>
              {p.layering.combo.accord_resultant && (
                <>
                  {" "}: <span className="nom text-[18px] text-accent-fort">{p.layering.combo.accord_resultant}</span>
                </>
              )}
            </p>
            {p.layering.combo.comment && (
              <p className="mt-1.5 text-[12.5px] leading-snug text-sourdine">{p.layering.combo.comment}</p>
            )}
          </div>
        )}

        {porte ? (
          <div className="mt-4 flex min-h-12 items-center justify-between rounded-full border border-bon/40 bg-bon/10 pr-1.5 pl-4 text-[14px] font-semibold text-bon">
            <span className="flex items-center gap-2">
              <IcCoche taille={17} strokeWidth={2.2} /> Porté aujourd'hui
            </span>
            <button type="button" onClick={() => retirerDuJournal(porte)} className="min-h-9 rounded-full px-3 text-[13px] font-medium text-texte-2">
              Annuler
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onPorter}
            className={`mt-4 flex min-h-12 w-full items-center justify-center rounded-full text-[15px] font-semibold transition-transform active:scale-[0.985] ${
              premier ? "bg-accent text-sur-accent" : "border border-accent/60 text-accent-fort"
            }`}
          >
            Je porte celui-ci
          </button>
        )}
      </div>
    </article>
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

        <label className="mt-4 flex min-h-12 items-center gap-3 rounded-full border border-trait bg-fond px-4">
          <IcRecherche taille={18} className="text-sourdine" />
          <input
            autoFocus
            value={requete}
            onChange={(e) => setRequete(e.target.value)}
            placeholder="Ville"
            aria-label="Chercher une ville"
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
          <ul className="mt-3 grid grid-cols-1 gap-1">
            {resultats.map((v) => (
              <li key={v.id}>
                <button type="button" onClick={() => choisir(v)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left active:bg-surface-2">
                  <IcLieu taille={18} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{v.nom}</span>
                    <span className="block truncate text-[12.5px] text-sourdine">{[v.region, v.pays].filter(Boolean).join(", ")}</span>
                  </span>
                  <IcDroite taille={16} className="text-sourdine" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <h3 className="surtitre mt-6">Mes villes</h3>
        <ul className="mt-2 grid grid-cols-1 gap-1">
          {listeVilles.map((v) => (
            <li key={v.id} className="flex items-center gap-1">
              <button type="button" onClick={() => choisir(v)} className="flex min-h-12 flex-1 items-center gap-3 rounded-2xl px-3 text-left active:bg-surface-2">
                <span className={`size-2 rounded-full ${v.id === idVille ? "bg-accent" : "bg-trait"}`} />
                <span className="text-[15px] font-medium">{v.nom}</span>
                <span className="truncate text-[12.5px] text-sourdine">{v.pays}</span>
              </button>
              {listeVilles.length > 1 && (
                <button type="button" onClick={() => retirer(v.id)} aria-label={`Retirer ${v.nom}`} className="inline-flex size-11 items-center justify-center rounded-full text-sourdine">
                  <IcCroix taille={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
    </Feuille>
  );
}

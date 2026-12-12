import { useState } from "react";
import { catalogue, parfumParId } from "../domaine/catalogue";
import { contexteDosage, niveauDeVent } from "../domaine/reco";
import { conditionsDuJour, LIBELLE_VENT, raisonDuRetour, unSprayDeMoins, type JourPorte, type RetourAvecRegle } from "../domaine/regles";
import type { NiveauVent, Parfum, ReglePeau } from "../domaine/schema";
import { LIBELLE_MOMENT, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { journal, LIBELLE_RESSENTI, noterRessenti, RESSENTIS, retirerDuJournal, type EntreeJournal, type Ressenti } from "../etat/journal";
import { ajouterRegle } from "../etat/perso";
import { useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Puce, Titre, Vide } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { IcCoche, IcCroix } from "../ui/Icones";
import { dateEnClair, dosageEnClair } from "../ui/outils";
import { FeuilleImpression, FeuilleRegle } from "../ui/Perso";

/** Le niveau de vent d'une entrée : celui retenu ce jour-là, sinon celui que donnent ses mesures. */
function ventDe(e: EntreeJournal): NiveauVent | null {
  if (!e.meteo) return null;
  return e.meteo.niveauVent ?? niveauDeVent(catalogue, e.meteo.vent, e.meteo.rafales ?? null);
}

function jourDe(e: EntreeJournal): JourPorte {
  return { date: e.date, temperature: e.meteo?.temperature ?? null, vent: ventDe(e), dedans: e.dedans, occasion: e.occasion };
}

/** La règle que l'app propose après un retour. Elle n'existe pas tant que je n'ai pas dit oui. */
interface Proposition {
  entree: EntreeJournal;
  parfum: Parfum;
  depart: ReglePeau;
  intro: string;
}

function proposer(e: EntreeJournal, parfum: Parfum, retour: RetourAvecRegle): Proposition {
  const jour = jourDe(e);
  const si = conditionsDuJour(retour, jour);
  const raison = raisonDuRetour(retour, jour, dateEnClair);
  const le = `le ${dateEnClair(e.date)}`;
  if (retour === "trop_fort") {
    // Un spray de moins que le dosage conseillé ce jour-là.
    const contexte = contexteDosage(catalogue, { temperature: e.meteo?.temperature ?? 20, humidite: null, vent: "calme", moment: e.moment, occasion: e.occasion, dedans: e.dedans });
    const conseille = parfum.usage.dosage_sprays[contexte];
    const moins = unSprayDeMoins(conseille);
    if (moins) {
      return {
        entree: e,
        parfum,
        depart: { si, effet: "dosage", dosage: moins, raison },
        intro: `Tu l'as trouvé trop fort ${le}. Le dosage conseillé était de ${dosageEnClair(conseille)} : un spray de moins dans ces conditions ?`,
      };
    }
    return {
      entree: e,
      parfum,
      depart: { si, effet: "ecarter", raison },
      intro: `Tu l'as trouvé trop fort ${le}, et son dosage ne peut pas descendre plus bas (${dosageEnClair(conseille)}). L'écarter dans ces conditions ?`,
    };
  }
  return {
    entree: e,
    parfum,
    depart: { si, effet: "ecarter", raison },
    intro: `Tu l'as trouvé ${retour === "trop_frais" ? "trop frais, trop froid" : "trop lourd, trop chaud"} ${le}. Les conditions sont celles de ce jour-là : change-les si besoin.`,
  };
}

export function Journal() {
  const entrees = useStock(journal);
  /** L'entrée dont je rouvre les réponses pour en changer. */
  const [aRevoir, setARevoir] = useState<string | null>(null);
  const [proposition, setProposition] = useState<Proposition | null>(null);
  const [impression, setImpression] = useState<{ entree: EntreeJournal; parfum: Parfum } | null>(null);
  const [confirme, setConfirme] = useState<{ id: string; texte: string } | null>(null);

  const parJour = new Map<string, EntreeJournal[]>();
  for (const e of entrees) parJour.set(e.date, [...(parJour.get(e.date) ?? []), e]);
  const jours = [...parJour.keys()].sort().reverse();

  const repondre = (e: EntreeJournal, parfum: Parfum | undefined, r: Ressenti) => {
    noterRessenti(e.id, r);
    setARevoir(null);
    setConfirme(null);
    if (!parfum) return;
    if (r === "pas_assez_de_tenue") setImpression({ entree: e, parfum });
    else if (r !== "parfait") setProposition(proposer(e, parfum, r));
  };

  return (
    <>
      <Titre
        sur="Ce que j'ai porté"
        sous={entrees.length ? `${entrees.length} port${entrees.length > 1 ? "s" : ""} enregistré${entrees.length > 1 ? "s" : ""}` : undefined}
      >
        Journal
      </Titre>

      {entrees.length === 0 ? (
        <Vide
          titre="Le journal est vide"
          action={
            <Lien vers="/" className="presse inline-flex min-h-[52px] items-center rounded-full bg-encre px-6 text-[14.5px] font-bold text-sur-encre">
              Voir les propositions du jour
            </Lien>
          }
        >
          Depuis « Aujourd'hui », touche « Je porte celui-ci » : le parfum, la météo et le moment s'inscrivent ici.
        </Vide>
      ) : (
        jours.map((jour) => (
          <section key={jour} className="mt-8 px-5">
            <h2 className="surtitre">{dateEnClair(jour)}</h2>
            <ul className="mt-1">
              {parJour.get(jour)!.map((e) => {
                const p = parfumParId(e.parfumId);
                const vent = ventDe(e);
                const questionOuverte = !e.ressenti || aRevoir === e.id;
                return (
                  <li key={e.id} className="border-b border-trait py-3.5 last:border-0">
                    <div className="flex items-center gap-4">
                      {p && (
                        <Lien vers={`/parfum/${p.id}`} className="presse shrink-0" aria-label={p.nom}>
                          <Flacon parfum={p} vignette className="size-[62px] rounded-[20px]" />
                        </Lien>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="nom text-[17px]">{p?.nom ?? "Parfum retiré de la collection"}</p>
                        <p className="mt-1 text-[12.5px] leading-snug text-sourdine">
                          {[
                            e.ville,
                            e.meteo && `${nombre(e.meteo.temperature)} °C`,
                            vent && vent !== "calme" && LIBELLE_VENT[vent].toLowerCase(),
                            LIBELLE_MOMENT[e.moment].toLowerCase(),
                            e.dedans ? "dedans" : "dehors",
                            e.occasion && LIBELLE_OCCASION[e.occasion].toLowerCase(),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <button type="button" onClick={() => retirerDuJournal(e.id)} aria-label="Retirer du journal" className="presse inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sourdine">
                        <IcCroix taille={16} />
                      </button>
                    </div>

                    {p && (
                      <div className="mt-3">
                        {questionOuverte ? (
                          <>
                            <p className="text-[13.5px] font-bold">C'était comment ?</p>
                            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`C'était comment, ${p.nom} ?`}>
                              {RESSENTIS.map((r) => (
                                <Puce key={r} actif={e.ressenti === r} onClick={() => repondre(e, p, r)}>
                                  {LIBELLE_RESSENTI[r]}
                                </Puce>
                              ))}
                            </div>
                          </>
                        ) : (
                          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px]">
                            <span className="inline-flex items-center gap-1.5 font-bold text-accent-fort">
                              <IcCoche taille={15} strokeWidth={2.4} />
                              {LIBELLE_RESSENTI[e.ressenti!]}
                            </span>
                            <button type="button" onClick={() => setARevoir(e.id)} className="-my-2 min-h-11 text-[12.5px] font-semibold text-sourdine underline decoration-trait-fort underline-offset-4">
                              Changer
                            </button>
                          </p>
                        )}
                        {confirme?.id === e.id && (
                          <p role="status" className="mt-2 rounded-2xl bg-accent/12 px-3.5 py-3 text-[13px] leading-snug text-accent-fort">
                            {confirme.texte}{" "}
                            <Lien vers={`/parfum/${p.id}`} className="font-bold underline underline-offset-4">
                              Voir la fiche
                            </Lien>
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => setImpression({ entree: e, parfum: p })}
                          className="presse mt-3 inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-[13.5px] font-bold"
                        >
                          Mon impression
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {entrees.length > 0 && (
        <p className="mx-5 mt-9 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13px] leading-snug text-texte-2">
          Tes réponses servent à te proposer des règles pour « Que porter ? ». Aucune règle n'est créée sans ton accord, et tu les retrouves sur
          la fiche du parfum, dans « Mes règles ».
        </p>
      )}

      {proposition && (
        <FeuilleRegle
          parfum={proposition.parfum}
          titre={proposition.depart.effet === "dosage" ? "Doser moins ?" : "Une règle ?"}
          intro={proposition.intro}
          depart={proposition.depart}
          mode="proposition"
          temperatureDuJour={proposition.entree.meteo?.temperature ?? null}
          onValider={(regle) => {
            ajouterRegle(proposition.parfum.id, regle);
            setConfirme({ id: proposition.entree.id, texte: "Règle enregistrée : elle s'applique dès maintenant." });
          }}
          onFermer={() => setProposition(null)}
        />
      )}
      {impression && (
        <FeuilleImpression
          parfum={impression.parfum}
          jour={{ date: impression.entree.date, ville: impression.entree.ville, temperature: impression.entree.meteo?.temperature ?? null }}
          onFermer={() => setImpression(null)}
        />
      )}
    </>
  );
}

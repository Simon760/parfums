import { parfumParId } from "../domaine/catalogue";
import { LIBELLE_MOMENT, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { journal, retirerDuJournal, type EntreeJournal } from "../etat/journal";
import { useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Titre } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { IcCroix } from "../ui/Icones";
import { dateEnClair } from "../ui/outils";

/**
 * Première version : la liste de ce qui a été porté, enregistrée sur l'appareil.
 * Notes, rotation, export et synchronisation arrivent à l'étape 5.
 */
export function Journal() {
  const entrees = useStock(journal);
  const parJour = new Map<string, EntreeJournal[]>();
  for (const e of entrees) parJour.set(e.date, [...(parJour.get(e.date) ?? []), e]);
  const jours = [...parJour.keys()].sort().reverse();

  return (
    <>
      <Titre sous={entrees.length ? `${entrees.length} port${entrees.length > 1 ? "s" : ""} enregistré${entrees.length > 1 ? "s" : ""}` : undefined}>
        Journal
      </Titre>

      {entrees.length === 0 ? (
        <div className="mx-5 mt-10 rounded-3xl border border-dashed border-trait p-8 text-center">
          <p className="nom text-[26px]">Le journal est vide</p>
          <p className="mt-2 text-[14px] text-texte-2">
            Depuis « Aujourd'hui », touche « Je porte celui-ci » : le parfum, la météo et le moment s'inscrivent ici.
          </p>
          <Lien vers="/" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-[14px] font-semibold text-sur-accent">
            Voir les propositions du jour
          </Lien>
        </div>
      ) : (
        jours.map((jour) => (
          <section key={jour} className="mt-7 px-5">
            <h2 className="surtitre">{dateEnClair(jour)}</h2>
            <ul className="mt-2 grid grid-cols-1 gap-2">
              {parJour.get(jour)!.map((e) => {
                const p = parfumParId(e.parfumId);
                return (
                  <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-trait bg-surface p-2.5">
                    {p && (
                      <Lien vers={`/parfum/${p.id}`} className="shrink-0" aria-label={p.nom}>
                        <Flacon parfum={p} className="size-14 rounded-xl" />
                      </Lien>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="nom truncate text-[20px]">{p?.nom ?? "Parfum retiré de la collection"}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-sourdine">
                        {[
                          e.ville,
                          e.meteo && `${nombre(e.meteo.temperature)} °C`,
                          LIBELLE_MOMENT[e.moment].toLowerCase(),
                          e.dedans ? "dedans" : "dehors",
                          e.occasion && LIBELLE_OCCASION[e.occasion].toLowerCase(),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <button type="button" onClick={() => retirerDuJournal(e.id)} aria-label="Retirer du journal" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sourdine">
                      <IcCroix taille={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <p className="mx-5 mt-8 text-[12.5px] leading-snug text-sourdine">
        Pour l'instant le journal reste sur cet appareil. Les notes après port, la rotation et la synchronisation
        arrivent à l'étape 5.
      </p>
    </>
  );
}

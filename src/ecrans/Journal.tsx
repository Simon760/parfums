import { parfumParId } from "../domaine/catalogue";
import { LIBELLE_MOMENT, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { journal, retirerDuJournal, type EntreeJournal } from "../etat/journal";
import { useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Titre, Vide } from "../ui/Composants";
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
                return (
                  <li key={e.id} className="flex items-center gap-4 border-b border-trait py-3.5 last:border-0">
                    {p && (
                      <Lien vers={`/parfum/${p.id}`} className="presse shrink-0" aria-label={p.nom}>
                        <Flacon parfum={p} vignette className="size-[62px] rounded-[20px]" />
                      </Lien>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="nom text-[22px]">{p?.nom ?? "Parfum retiré de la collection"}</p>
                      <p className="mt-1 text-[12.5px] leading-snug text-sourdine">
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
                    <button type="button" onClick={() => retirerDuJournal(e.id)} aria-label="Retirer du journal" className="presse inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sourdine">
                      <IcCroix taille={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      <p className="mx-5 mt-9 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13px] leading-snug text-texte-2">
        Pour l'instant le journal reste sur cet appareil. Les notes après port, la rotation et la synchronisation arrivent à
        l'étape 5.
      </p>
    </>
  );
}

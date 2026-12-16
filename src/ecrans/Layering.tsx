import { useState } from "react";
import { catalogue, parfumParId } from "../domaine/catalogue";
import { estDisponible, OU_EST_LE_FLACON, type Endroit, type LieuFlacon } from "../domaine/flacons";
import type { Combo } from "../domaine/schema";
import { endroitDe, usePerso } from "../etat/perso";
import { creerStock, useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Segmente, Titre } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { useVilleCourante } from "../ui/Flacons";
import { IcPlus } from "../ui/Icones";

const STATUTS: { valeur: Combo["statut"]; libelle: string; sous: string }[] = [
  { valeur: "valide", libelle: "Validés", sous: "Essayés et approuvés sur ma peau." },
  { valeur: "a_tester", libelle: "À tester", sous: "Des pistes cohérentes sur le papier, pas encore jugées sur peau." },
  { valeur: "a_eviter", libelle: "À éviter", sous: "Les associations déconseillées, avec la raison." },
];

/** L'onglet de statut choisi est gardé le temps de la session. */
const ongletChoisi = creerStock<Combo["statut"]>("valide");

/**
 * Première version : les associations du catalogue, rangées par statut.
 * Le parcours guidé, le mode libre et les garde-fous arrivent à l'étape 4.
 */
export function Layering() {
  const combos = catalogue.layerings.combos;
  const statut = useStock(ongletChoisi);
  const [ouvert, setOuvert] = useState<string | null>(null);
  /** Mes flacons ici : une association dont un flacon est resté ailleurs le dit. */
  const vue = usePerso();
  const ici = endroitDe(vue, useVilleCourante());
  const liste = combos.filter((c) => c.statut === statut);
  const courant = STATUTS.find((s) => s.valeur === statut)!;

  return (
    <>
      <Titre sur="Superpositions" sous={`${combos.length} associations dans la base`}>
        Layering
      </Titre>

      <div className="mt-5 px-5">
        <Segmente<Combo["statut"]>
          libelle="Statut des associations"
          valeur={statut}
          onChange={(v) => ongletChoisi.ecrire(v)}
          options={STATUTS.map((s) => ({
            valeur: s.valeur,
            libelle: (
              <>
                {s.libelle}
                <span className="text-[11px] font-medium text-sourdine tabular-nums">{combos.filter((c) => c.statut === s.valeur).length}</span>
              </>
            ),
          }))}
        />
        <p className="mt-3.5 text-[13px] text-sourdine">{courant.sous}</p>
      </div>

      {liste.length === 0 ? (
        <p className="mx-5 mt-8 rounded-[26px] bg-surface p-6 text-center text-[14px] text-texte-2">Aucune association dans cette catégorie.</p>
      ) : (
        <ul key={statut} className="apparait mt-4 grid grid-cols-1 gap-2.5 px-5">
          {liste.map((c) => (
            <li key={c.id}>
              <Duo combo={c} ouvert={ouvert === c.id} onBasculer={() => setOuvert(ouvert === c.id ? null : c.id)} flacons={vue.flacons} ici={ici} />
            </li>
          ))}
        </ul>
      )}

      <p className="mx-5 mt-9 rounded-[22px] border border-dashed border-trait-fort px-4 py-3.5 text-[13px] leading-snug text-texte-2">
        Le parcours guidé (une base, puis ce qui se pose dessus) et le mode libre arrivent à l'étape 4. En attendant, voici
        les associations déjà notées dans la base.
      </p>
    </>
  );
}

function Duo({
  combo: c,
  ouvert,
  onBasculer,
  flacons,
  ici,
}: {
  combo: Combo;
  ouvert: boolean;
  onBasculer: () => void;
  flacons: Readonly<Record<string, LieuFlacon>>;
  ici: Endroit;
}) {
  const base = parfumParId(c.base);
  const dessus = parfumParId(c.dessus);
  if (!base || !dessus) return null;
  const absents = c.statut === "a_eviter" ? [] : [base, dessus].filter((p) => !estDisponible(flacons[p.id], ici));
  return (
    <article className="rounded-[28px] bg-surface p-4">
      <button type="button" onClick={onBasculer} aria-expanded={ouvert} className="presse flex w-full items-center gap-4 text-left">
        <span className="relative flex shrink-0">
          <Flacon parfum={base} vignette className="size-[62px] rounded-[20px]" />
          <Flacon parfum={dessus} vignette className="-ml-3.5 size-[62px] rounded-[20px] shadow-[-6px_0_14px_-4px_rgb(0_0_0/0.6)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="nom block text-[16px]">{base.nom}</span>
          <span className="mt-1 flex items-start gap-1.5 text-[13.5px] leading-snug text-texte-2">
            <IcPlus taille={13} strokeWidth={2.2} className="mt-[3px] shrink-0 text-accent-fort" />
            {dessus.nom}
          </span>
        </span>
      </button>
      {c.accord_resultant && <p className="mt-3.5 text-[14px] font-semibold text-accent-fort">{c.accord_resultant}</p>}
      <p className={`mt-1.5 text-[13.5px] leading-snug ${c.statut === "a_eviter" ? "text-mauvais" : "text-texte-2"}`}>{c.pourquoi}</p>
      {absents.length > 0 && (
        <p className="mt-2 text-[12.5px] leading-snug text-sourdine">Pas avec moi ici : {absents.map((p) => `${p.nom}, resté ${OU_EST_LE_FLACON[flacons[p.id]!]}`).join(" ; ")}.</p>
      )}
      {ouvert && (
        <div className="apparait mt-4 grid grid-cols-2 gap-2 border-t border-trait pt-4">
          {[base, dessus].map((p, i) => (
            <Lien key={p.id} vers={`/parfum/${p.id}`} className="presse flex min-h-11 items-center justify-center rounded-full bg-surface-2 px-3 text-center text-[13px] font-bold">
              {i === 0 ? "Fiche de la base" : "Fiche du dessus"}
            </Lien>
          ))}
          {c.comment && <p className="col-span-2 mt-1 text-[13px] leading-snug text-sourdine">{c.comment}</p>}
        </div>
      )}
    </article>
  );
}

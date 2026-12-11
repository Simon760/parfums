import { catalogue, parfumParId } from "../domaine/catalogue";
import type { Combo } from "../domaine/schema";
import { Lien } from "../routeur";
import { Badge, Titre } from "../ui/Composants";
import { Flacon } from "../ui/Flacon";
import { IcPlus } from "../ui/Icones";

const GROUPES_STATUT: { statut: Combo["statut"]; titre: string; sous: string }[] = [
  { statut: "valide", titre: "Validés sur ma peau", sous: "Essayés et approuvés." },
  { statut: "a_tester", titre: "À tester", sous: "Des pistes cohérentes sur le papier, pas encore jugées sur peau." },
  { statut: "a_eviter", titre: "À éviter", sous: "Les associations déconseillées, avec la raison." },
];

/**
 * Première version : la liste des associations du catalogue.
 * Le parcours guidé, le mode libre et les garde-fous arrivent à l'étape 4.
 */
export function Layering() {
  const combos = catalogue.layerings.combos;
  return (
    <>
      <Titre sous={`${combos.length} associations dans la base`}>Layering</Titre>
      <p className="mx-5 mt-4 rounded-2xl border border-dashed border-sourdine/60 p-4 text-[13.5px] leading-snug text-texte-2">
        Le parcours guidé (une base, puis ce qui se pose dessus) et le mode libre arrivent à l'étape 4. En attendant,
        voici les associations déjà notées dans la base.
      </p>
      {GROUPES_STATUT.map((g) => {
        const liste = combos.filter((c) => c.statut === g.statut);
        if (!liste.length) return null;
        return (
          <section key={g.statut} className="mt-8 px-5">
            <h2 className="nom text-[25px]">
              {g.titre} <span className="font-sans text-[13px] font-medium text-sourdine">{liste.length}</span>
            </h2>
            <p className="mt-1 text-[13px] text-sourdine">{g.sous}</p>
            <ul className="mt-4 grid grid-cols-1 gap-3">
              {liste.map((c) => (
                <li key={c.id}>
                  <Carte combo={c} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function Carte({ combo: c }: { combo: Combo }) {
  const base = parfumParId(c.base);
  const dessus = parfumParId(c.dessus);
  if (!base || !dessus) return null;
  return (
    <article className="rounded-2xl border border-trait bg-surface p-3.5">
      <div className="flex items-center gap-2.5">
        <Lien vers={`/parfum/${base.id}`} aria-label={base.nom} className="shrink-0">
          <Flacon parfum={base} className="size-14 rounded-xl" />
        </Lien>
        <IcPlus taille={14} className="shrink-0 text-sourdine" />
        <Lien vers={`/parfum/${dessus.id}`} aria-label={dessus.nom} className="shrink-0">
          <Flacon parfum={dessus} className="size-14 rounded-xl" />
        </Lien>
        <div className="min-w-0 flex-1 pl-1">
          <p className="text-[13.5px] leading-tight font-semibold">{base.nom}</p>
          <p className="mt-0.5 text-[13.5px] leading-tight text-texte-2">+ {dessus.nom}</p>
        </div>
        <Badge ton={c.statut === "valide" ? "bon" : c.statut === "a_eviter" ? "mauvais" : "pointille"}>
          {c.statut === "valide" ? "Validé" : c.statut === "a_eviter" ? "À éviter" : "À tester"}
        </Badge>
      </div>
      {c.accord_resultant && <p className="nom mt-3 text-[20px] text-accent-fort">{c.accord_resultant}</p>}
      <p className={`mt-1 text-[13px] leading-snug ${c.statut === "a_eviter" ? "text-mauvais" : "text-texte-2"}`}>{c.pourquoi}</p>
    </article>
  );
}

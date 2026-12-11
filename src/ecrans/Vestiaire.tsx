import { useMemo, useState } from "react";
import { catalogue, correspond, parfums } from "../domaine/catalogue";
import { GROUPES, GROUPE_PAR_PARFUM, type GroupeId } from "../domaine/familles";
import { MOMENTS, OCCASIONS, SAISONS } from "../domaine/listes";
import type { Moment, Occasion, Parfum, Saison } from "../domaine/schema";
import { LIBELLE_MOMENT, LIBELLE_OCCASION, LIBELLE_SAISON } from "../domaine/texte";
import { journal } from "../etat/journal";
import { creerStock, useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Badge, PastilleFamille, Puce, Titre } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import { IcCoeur, IcCroix, IcRecherche } from "../ui/Icones";

type Tri = "nom" | "dernier" | "frequence" | "puissance" | "annee";

interface Filtres {
  requete: string;
  famille: GroupeId | null;
  saison: Saison | null;
  moment: Moment | null;
  occasion: Occasion | null;
  statut: "original" | "dupe" | null;
  puissance: 1 | 2 | 3 | 4 | null;
  format: "spray" | "huile" | null;
  fiabilite: "haute" | "moyenne" | "faible" | null;
  tri: Tri;
}

const SANS_FILTRE: Filtres = {
  requete: "",
  famille: null,
  saison: null,
  moment: null,
  occasion: null,
  statut: null,
  puissance: null,
  format: null,
  fiabilite: null,
  tri: "nom",
};

/** Gardés le temps de la session : on retrouve sa recherche en revenant d'une fiche. */
const filtres = creerStock<Filtres>(SANS_FILTRE);

const TRIS: { valeur: Tri; libelle: string }[] = [
  { valeur: "nom", libelle: "Nom" },
  { valeur: "dernier", libelle: "Dernier porté" },
  { valeur: "frequence", libelle: "Le plus porté" },
  { valeur: "puissance", libelle: "Puissance" },
  { valeur: "annee", libelle: "Année" },
];

const PUISSANCES = [1, 2, 3, 4] as const;
/** « Léger : parfum de peau, à revaporiser. » → « Léger » : le mot vient du catalogue. */
const libellePuissance = (n: 1 | 2 | 3 | 4) => catalogue.echelles.puissance[String(n) as "1" | "2" | "3" | "4"].split(" :")[0]!;

function nombreDeFiltres(f: Filtres): number {
  return [f.saison, f.moment, f.occasion, f.statut, f.puissance, f.format, f.fiabilite].filter((x) => x !== null).length;
}

export function Vestiaire() {
  const f = useStock(filtres);
  const entrees = useStock(journal);
  const [feuille, setFeuille] = useState(false);
  const modifier = (m: Partial<Filtres>) => filtres.ecrire((avant) => ({ ...avant, ...m }));

  const usage = useMemo(() => {
    const dernier = new Map<string, string>();
    const fois = new Map<string, number>();
    for (const e of entrees) {
      if (!dernier.has(e.parfumId) || e.date > dernier.get(e.parfumId)!) dernier.set(e.parfumId, e.date);
      fois.set(e.parfumId, (fois.get(e.parfumId) ?? 0) + 1);
    }
    return { dernier, fois };
  }, [entrees]);

  const liste = useMemo(() => {
    const garde = (p: Parfum) =>
      (!f.requete.trim() || correspond(p, f.requete)) &&
      (!f.famille || GROUPE_PAR_PARFUM[p.id] === f.famille) &&
      (!f.saison || p.usage.saisons.includes(f.saison)) &&
      (!f.moment || p.usage.moments.includes(f.moment)) &&
      (!f.occasion || p.usage.occasions.includes(f.occasion)) &&
      (!f.statut || p.perso.statut === f.statut) &&
      (!f.puissance || p.performance.puissance === f.puissance) &&
      (!f.format || p.format === f.format) &&
      (!f.fiabilite || p.fiabilite.niveau === f.fiabilite);
    const parNom = (a: Parfum, b: Parfum) => a.nom.localeCompare(b.nom, "fr");
    const tris: Record<Tri, (a: Parfum, b: Parfum) => number> = {
      nom: parNom,
      dernier: (a, b) => (usage.dernier.get(b.id) ?? "").localeCompare(usage.dernier.get(a.id) ?? "") || parNom(a, b),
      frequence: (a, b) => (usage.fois.get(b.id) ?? 0) - (usage.fois.get(a.id) ?? 0) || parNom(a, b),
      puissance: (a, b) => b.performance.puissance - a.performance.puissance || parNom(a, b),
      annee: (a, b) => (b.annee ?? 0) - (a.annee ?? 0) || parNom(a, b),
    };
    return parfums.filter(garde).sort(tris[f.tri]);
  }, [f, usage]);

  const actifs = nombreDeFiltres(f);
  const filtre = actifs > 0 || f.famille !== null || f.requete.trim() !== "";

  return (
    <>
      <Titre sous={`${parfums.length} parfums dans la collection`}>Vestiaire</Titre>

      <div className="mt-4 px-5">
        <label className="flex min-h-12 items-center gap-3 rounded-full border border-trait bg-surface px-4">
          <IcRecherche taille={18} className="shrink-0 text-sourdine" />
          <input
            type="search"
            enterKeyHint="search"
            value={f.requete}
            onChange={(e) => modifier({ requete: e.target.value })}
            placeholder="Nom, marque, note, parfumeur"
            aria-label="Chercher dans ma collection"
            className="w-full bg-transparent text-[16px] outline-none placeholder:text-sourdine [&::-webkit-search-cancel-button]:hidden"
          />
          {f.requete && (
            <button type="button" onClick={() => modifier({ requete: "" })} aria-label="Effacer la recherche" className="-mr-2 inline-flex size-11 shrink-0 items-center justify-center text-sourdine">
              <IcCroix taille={16} />
            </button>
          )}
        </label>
      </div>

      <div className="defile mt-3 flex gap-2 px-5">
        <Puce actif={f.famille === null} onClick={() => modifier({ famille: null })}>
          Toutes
        </Puce>
        {GROUPES.map((g) => (
          <Puce key={g.id} actif={f.famille === g.id} onClick={() => modifier({ famille: f.famille === g.id ? null : g.id })}>
            <span className="size-2 rounded-full" style={{ background: g.couleur }} />
            {g.libelle}
          </Puce>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 px-5">
        <p className="text-[13px] text-sourdine" aria-live="polite">
          {liste.length === parfums.length ? "Toute la collection" : `${liste.length} sur ${parfums.length}`}
          {f.tri !== "nom" && ` · ${TRIS.find((t) => t.valeur === f.tri)!.libelle.toLowerCase()}`}
        </p>
        <button
          type="button"
          onClick={() => setFeuille(true)}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium ${
            actifs ? "border-accent text-accent-fort" : "border-trait text-texte-2"
          }`}
        >
          Filtres et tri
          {actifs > 0 && <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-sur-accent">{actifs}</span>}
        </button>
      </div>

      {liste.length === 0 ? (
        <div className="mx-5 mt-10 rounded-3xl border border-dashed border-trait p-8 text-center">
          <p className="nom text-[26px]">Rien dans le vestiaire</p>
          <p className="mt-2 text-[14px] text-texte-2">
            Aucun parfum de la collection ne correspond. La recherche ne porte que sur mes flacons.
          </p>
          <button type="button" onClick={() => filtres.ecrire(SANS_FILTRE)} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-[14px] font-semibold text-sur-accent">
            Tout réafficher
          </button>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-x-3.5 gap-y-6 px-5">
          {liste.map((p, i) => (
            <li key={p.id}>
              <Tuile parfum={p} prioritaire={i < 4} />
            </li>
          ))}
        </ul>
      )}

      {filtre && liste.length > 0 && (
        <p className="mt-8 text-center">
          <button type="button" onClick={() => filtres.ecrire({ ...SANS_FILTRE, tri: f.tri })} className="min-h-11 px-4 text-[13.5px] font-medium text-accent-fort">
            Réafficher toute la collection
          </button>
        </p>
      )}

      {feuille && <FeuilleFiltres f={f} modifier={modifier} onFermer={() => setFeuille(false)} resultat={liste.length} />}
    </>
  );
}

function Tuile({ parfum: p, prioritaire }: { parfum: Parfum; prioritaire: boolean }) {
  return (
    <Lien vers={`/parfum/${p.id}`} className="group block">
      <div className="relative">
        <Flacon parfum={p} prioritaire={prioritaire} className="aspect-[4/5] rounded-[22px] shadow-carte transition-transform duration-200 group-active:scale-[0.98]" />
        <div className="absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-1">
          {p.perso.statut === "dupe" && <Badge ton="plein">Dupe</Badge>}
          {p.format === "huile" && <Badge ton="plein">Huile</Badge>}
        </div>
        {p.perso.favori && (
          <span className="absolute top-2.5 right-2.5 z-10 inline-flex size-7 items-center justify-center rounded-full bg-[#1b1410]/75 text-[#ebb183]" aria-label="Favori">
            <IcCoeur plein taille={14} />
          </span>
        )}
      </div>
      <p className="surtitre mt-3 truncate">{p.marque}</p>
      <p className="nom mt-1 text-[21px] text-balance">{p.nom}</p>
      <p className="mt-1.5 text-[12.5px] text-texte-2">
        <PastilleFamille idParfum={p.id} />
        {p.perso.reco === "en_pause" && <span className="text-sourdine"> · en pause</span>}
      </p>
    </Lien>
  );
}

function Rangee<T extends string | number>({
  titre,
  valeur,
  options,
  onChange,
}: {
  titre: string;
  valeur: T | null;
  options: { valeur: T; libelle: string }[];
  onChange: (v: T | null) => void;
}) {
  return (
    <fieldset className="mt-5">
      <legend className="surtitre">{titre}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <Puce key={o.valeur} actif={valeur === o.valeur} onClick={() => onChange(valeur === o.valeur ? null : o.valeur)}>
            {o.libelle}
          </Puce>
        ))}
      </div>
    </fieldset>
  );
}

function FeuilleFiltres({
  f,
  modifier,
  onFermer,
  resultat,
}: {
  f: Filtres;
  modifier: (m: Partial<Filtres>) => void;
  onFermer: () => void;
  resultat: number;
}) {
  return (
    <Feuille titre="Filtres et tri" onFermer={onFermer}>
      <fieldset className="mt-4">
        <legend className="surtitre">Trier par</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {TRIS.map((t) => (
            <Puce key={t.valeur} actif={f.tri === t.valeur} onClick={() => modifier({ tri: t.valeur })}>
              {t.libelle}
            </Puce>
          ))}
        </div>
      </fieldset>

      <Rangee titre="Saison" valeur={f.saison} options={SAISONS.map((s) => ({ valeur: s, libelle: LIBELLE_SAISON[s] }))} onChange={(saison) => modifier({ saison })} />
      <Rangee titre="Moment" valeur={f.moment} options={MOMENTS.map((m) => ({ valeur: m, libelle: LIBELLE_MOMENT[m] }))} onChange={(moment) => modifier({ moment })} />
      <Rangee titre="Occasion" valeur={f.occasion} options={OCCASIONS.map((o) => ({ valeur: o, libelle: LIBELLE_OCCASION[o] }))} onChange={(occasion) => modifier({ occasion })} />
      <Rangee
        titre="Statut"
        valeur={f.statut}
        options={[
          { valeur: "original", libelle: "Original" },
          { valeur: "dupe", libelle: "Dupe" },
        ]}
        onChange={(statut) => modifier({ statut })}
      />
      <Rangee titre="Puissance" valeur={f.puissance} options={PUISSANCES.map((n) => ({ valeur: n, libelle: libellePuissance(n) }))} onChange={(puissance) => modifier({ puissance })} />
      <Rangee
        titre="Format"
        valeur={f.format}
        options={[
          { valeur: "spray", libelle: "Spray" },
          { valeur: "huile", libelle: "Huile" },
        ]}
        onChange={(format) => modifier({ format })}
      />
      <Rangee
        titre="Fiabilité de la fiche"
        valeur={f.fiabilite}
        options={[
          { valeur: "haute", libelle: "Haute" },
          { valeur: "moyenne", libelle: "Moyenne" },
          { valeur: "faible", libelle: "Faible" },
        ]}
        onChange={(fiabilite) => modifier({ fiabilite })}
      />

      <div className="sticky bottom-0 -mx-5 mt-6 flex gap-3 border-t border-trait bg-surface px-5 pt-4">
        <button
          type="button"
          onClick={() => modifier({ saison: null, moment: null, occasion: null, statut: null, puissance: null, format: null, fiabilite: null })}
          className="min-h-12 flex-1 rounded-full border border-trait text-[14px] font-medium text-texte-2"
        >
          Effacer
        </button>
        <button type="button" onClick={onFermer} className="min-h-12 flex-[2] rounded-full bg-accent text-[14px] font-semibold text-sur-accent">
          Voir {resultat} parfum{resultat > 1 ? "s" : ""}
        </button>
      </div>
    </Feuille>
  );
}

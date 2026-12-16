import { useMemo, useState } from "react";
import { catalogue, correspond, parfums } from "../domaine/catalogue";
import { GROUPES, GROUPE_PAR_PARFUM, type GroupeId } from "../domaine/familles";
import { estDisponible, OU_EST_LE_FLACON, OU_JE_SUIS, type LieuFlacon } from "../domaine/flacons";
import { APPRECIATIONS, MOMENTS, OCCASIONS, SAISONS } from "../domaine/listes";
import { noteRetenue, notesPeauDe, puissanceUtilisee, type Critere, type NotesPeau } from "../domaine/notes";
import type { Appreciation, Moment, Occasion, Parfum, Saison } from "../domaine/schema";
import { demiPoint, LIBELLE_MOMENT, LIBELLE_OCCASION, LIBELLE_SAISON, nombre } from "../domaine/texte";
import { journal } from "../etat/journal";
import { endroitDe, estNote, usePerso, type VuePerso } from "../etat/perso";
import { creerStock, useStock } from "../etat/stock";
import { Lien } from "../routeur";
import { Badge, PastilleFamille, Puce, Titre, Vide } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import { useVilleCourante } from "../ui/Flacons";
import { IcCoeur, IcCroix, IcCurseurs, IcRecherche } from "../ui/Icones";
import { libelleAppreciation } from "../ui/Perso";

type Tri = "nom" | "dernier" | "frequence" | "appreciation" | "mes_notes" | "tenue" | "sillage" | "puissance" | "annee";

interface Filtres {
  requete: string;
  famille: GroupeId | null;
  saison: Saison | null;
  moment: Moment | null;
  occasion: Occasion | null;
  statut: "original" | "dupe" | null;
  appreciation: Appreciation | null;
  /** « notes » : ceux dont j'ai noté la tenue, le sillage ou la projection ; « a_noter » : les autres. */
  mesNotes: "notes" | "a_noter" | null;
  puissance: 1 | 2 | 3 | 4 | null;
  format: "spray" | "huile" | null;
  fiabilite: "haute" | "moyenne" | "faible" | null;
  /** « ici » : les flacons que j'ai là où je suis ; « ailleurs » : ceux qui sont restés de l'autre côté. */
  flacon: "ici" | "ailleurs" | null;
  tri: Tri;
}

const SANS_FILTRE: Filtres = {
  requete: "",
  famille: null,
  saison: null,
  moment: null,
  occasion: null,
  statut: null,
  appreciation: null,
  mesNotes: null,
  puissance: null,
  format: null,
  fiabilite: null,
  flacon: null,
  tri: "nom",
};

/** Gardés le temps de la session : on retrouve sa recherche en revenant d'une fiche. */
const filtres = creerStock<Filtres>(SANS_FILTRE);

const TRIS: { valeur: Tri; libelle: string }[] = [
  { valeur: "nom", libelle: "Nom" },
  { valeur: "dernier", libelle: "Dernier porté" },
  { valeur: "frequence", libelle: "Le plus porté" },
  { valeur: "appreciation", libelle: "Appréciation" },
  { valeur: "mes_notes", libelle: "Mes notes" },
  { valeur: "tenue", libelle: "Tenue" },
  { valeur: "sillage", libelle: "Sillage" },
  { valeur: "puissance", libelle: "Puissance" },
  { valeur: "annee", libelle: "Année" },
];

const PUISSANCES = [1, 2, 3, 4] as const;
/** « Léger : parfum de peau, à revaporiser. » → « Léger » : le mot vient du catalogue. */
const libellePuissance = (n: 1 | 2 | 3 | 4) => catalogue.echelles.puissance[String(n) as "1" | "2" | "3" | "4"].split(" :")[0]!;

function nombreDeFiltres(f: Filtres): number {
  return [f.saison, f.moment, f.occasion, f.statut, f.appreciation, f.mesNotes, f.puissance, f.format, f.fiabilite, f.flacon].filter((x) => x !== null).length;
}

const peauDe = (vue: VuePerso, p: Parfum): NotesPeau | null => notesPeauDe(p, vue.notes[p.id]);
const appreciationDe = (vue: VuePerso, p: Parfum): Appreciation | null => vue.appreciation[p.id] ?? p.perso.appreciation;

/** Tenue ou sillage d'un parfum, avec la priorité commune : ma peau, puis le site, puis la note globale. */
function noteDe(vue: VuePerso, p: Parfum, critere: Critere): number | null {
  return noteRetenue(p, critere, peauDe(vue, p))?.valeur ?? null;
}

/** La moyenne de mes notes sur ma peau (celles que j'ai données) ; null si je n'ai rien noté. */
function moyenneDeMesNotes(vue: VuePerso, p: Parfum): number | null {
  const n = peauDe(vue, p);
  const donnees = [n?.tenue, n?.projection, n?.sillage].filter((x): x is number => x !== null && x !== undefined);
  return donnees.length ? donnees.reduce((a, b) => a + b, 0) / donnees.length : null;
}

/** Ce que la tuile précise sous le nom quand le tri porte sur une note : la valeur, et d'où elle vient. */
function mentionDuTri(vue: VuePerso, p: Parfum, tri: Tri): string | null {
  if (tri === "tenue" || tri === "sillage") {
    const note = noteRetenue(p, tri, peauDe(vue, p));
    const titre = tri === "tenue" ? "Tenue" : "Sillage";
    if (!note) return `${titre} : aucun avis`;
    if (note.origine === "peau") return `${titre} ${demiPoint(note.valeur)} · sur ma peau`;
    if (note.origine === "globale") return `${titre} ≈ ${demiPoint(note.valeur)} · note globale`;
    return `${titre} ${nombre(note.valeur, 1)} · ${note.source}`;
  }
  if (tri === "mes_notes") {
    const m = moyenneDeMesNotes(vue, p);
    return m === null ? "À noter" : `Mes notes : ${nombre(m, 1)} en moyenne`;
  }
  if (tri === "appreciation") {
    const a = appreciationDe(vue, p);
    return a ? libelleAppreciation(a) : "Pas encore d'appréciation";
  }
  if (tri === "puissance") return `Puissance ${puissanceUtilisee(p, peauDe(vue, p))} sur 4`;
  return null;
}

export function Vestiaire() {
  const f = useStock(filtres);
  const entrees = useStock(journal);
  const vue = usePerso();
  const [feuille, setFeuille] = useState(false);
  /** Mes flacons ici : où je suis, d'après la ville choisie sur « Aujourd'hui ». */
  const ici = endroitDe(vue, useVilleCourante());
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
      (!f.appreciation || appreciationDe(vue, p) === f.appreciation) &&
      (!f.mesNotes || estNote(vue, p.id) === (f.mesNotes === "notes")) &&
      (!f.puissance || puissanceUtilisee(p, peauDe(vue, p)) === f.puissance) &&
      (!f.format || p.format === f.format) &&
      (!f.fiabilite || p.fiabilite.niveau === f.fiabilite) &&
      (!f.flacon || estDisponible(vue.flacons[p.id], ici) === (f.flacon === "ici"));
    const parNom = (a: Parfum, b: Parfum) => a.nom.localeCompare(b.nom, "fr");
    const tris: Record<Tri, (a: Parfum, b: Parfum) => number> = {
      nom: parNom,
      dernier: (a, b) => (usage.dernier.get(b.id) ?? "").localeCompare(usage.dernier.get(a.id) ?? "") || parNom(a, b),
      frequence: (a, b) => (usage.fois.get(b.id) ?? 0) - (usage.fois.get(a.id) ?? 0) || parNom(a, b),
      appreciation: (a, b) => (appreciationDe(vue, b) ?? 0) - (appreciationDe(vue, a) ?? 0) || parNom(a, b),
      // Les parfums sans note passent après les autres.
      mes_notes: (a, b) => (moyenneDeMesNotes(vue, b) ?? -1) - (moyenneDeMesNotes(vue, a) ?? -1) || parNom(a, b),
      tenue: (a, b) => (noteDe(vue, b, "tenue") ?? -1) - (noteDe(vue, a, "tenue") ?? -1) || parNom(a, b),
      sillage: (a, b) => (noteDe(vue, b, "sillage") ?? -1) - (noteDe(vue, a, "sillage") ?? -1) || parNom(a, b),
      puissance: (a, b) => puissanceUtilisee(b, peauDe(vue, b)) - puissanceUtilisee(a, peauDe(vue, a)) || parNom(a, b),
      annee: (a, b) => (b.annee ?? 0) - (a.annee ?? 0) || parNom(a, b),
    };
    return parfums.filter(garde).sort(tris[f.tri]);
  }, [f, usage, vue, ici]);

  const actifs = nombreDeFiltres(f);
  const filtre = actifs > 0 || f.famille !== null || f.requete.trim() !== "";

  return (
    <>
      <Titre sur="Ma collection" sous={`${parfums.length} parfums`}>
        Vestiaire
      </Titre>

      <div className="mt-5 flex gap-2 px-5">
        <label className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-full bg-surface pr-1.5 pl-4.5">
          <IcRecherche taille={18} className="shrink-0 text-sourdine" />
          <input
            type="search"
            enterKeyHint="search"
            value={f.requete}
            onChange={(e) => modifier({ requete: e.target.value })}
            placeholder="Nom, marque, note, parfumeur"
            aria-label="Chercher dans ma collection"
            className="w-full min-w-0 bg-transparent text-[16px] outline-none placeholder:text-sourdine [&::-webkit-search-cancel-button]:hidden"
          />
          {f.requete && (
            <button type="button" onClick={() => modifier({ requete: "" })} aria-label="Effacer la recherche" className="presse inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sourdine">
              <IcCroix taille={16} />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setFeuille(true)}
          aria-label={actifs ? `Filtres et tri : ${actifs} filtre${actifs > 1 ? "s" : ""}` : "Filtres et tri"}
          className={`presse relative inline-flex size-[52px] shrink-0 items-center justify-center rounded-full ${actifs ? "bg-encre text-sur-encre" : "bg-surface text-texte-2"}`}
        >
          <IcCurseurs taille={20} />
          {actifs > 0 && (
            <span className="absolute -top-0.5 -right-0.5 inline-flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-sur-accent">
              {actifs}
            </span>
          )}
        </button>
      </div>

      <div className="defile mt-2.5 flex gap-2 px-5">
        <Puce actif={f.famille === null} onClick={() => modifier({ famille: null })}>
          Toutes
        </Puce>
        <Puce actif={f.appreciation === 5} onClick={() => modifier({ appreciation: f.appreciation === 5 ? null : 5 })}>
          <IcCoeur plein taille={14} className="text-accent-fort" />
          Coups de cœur
        </Puce>
        {GROUPES.map((g) => (
          <Puce key={g.id} actif={f.famille === g.id} onClick={() => modifier({ famille: f.famille === g.id ? null : g.id })}>
            <span className="size-2 rounded-full" style={{ background: g.couleur }} />
            {g.libelle}
          </Puce>
        ))}
      </div>

      <p className="mt-5 px-5 text-[12.5px] font-medium text-sourdine" aria-live="polite">
        {liste.length === parfums.length ? "Toute la collection" : `${liste.length} sur ${parfums.length}`}
        {f.tri !== "nom" && ` · tri : ${TRIS.find((t) => t.valeur === f.tri)!.libelle.toLowerCase()}`}
      </p>

      {liste.length === 0 ? (
        <Vide
          titre="Rien dans le vestiaire"
          action={
            <button type="button" onClick={() => filtres.ecrire(SANS_FILTRE)} className="presse inline-flex min-h-12 items-center rounded-full bg-encre px-6 text-[14.5px] font-bold text-sur-encre">
              Tout réafficher
            </button>
          }
        >
          Aucun parfum de la collection ne correspond. La recherche ne porte que sur mes flacons.
        </Vide>
      ) : (
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-7 px-5">
          {liste.map((p, i) => (
            <li key={p.id} className="min-w-0">
              <Tuile
                parfum={p}
                prioritaire={i < 4}
                coupDeCoeur={appreciationDe(vue, p) === 5}
                mention={mentionDuTri(vue, p, f.tri)}
                reste={estDisponible(vue.flacons[p.id], ici) ? null : (vue.flacons[p.id] ?? null)}
              />
            </li>
          ))}
        </ul>
      )}

      {filtre && liste.length > 0 && (
        <p className="mt-9 text-center">
          <button type="button" onClick={() => filtres.ecrire({ ...SANS_FILTRE, tri: f.tri })} className="presse min-h-11 rounded-full bg-surface px-5 text-[13.5px] font-semibold text-texte-2">
            Réafficher toute la collection
          </button>
        </p>
      )}

      {feuille && <FeuilleFiltres f={f} modifier={modifier} onFermer={() => setFeuille(false)} resultat={liste.length} ici={OU_JE_SUIS[ici]} />}
    </>
  );
}

function Tuile({
  parfum: p,
  prioritaire,
  coupDeCoeur,
  mention,
  reste,
}: {
  parfum: Parfum;
  prioritaire: boolean;
  coupDeCoeur: boolean;
  mention: string | null;
  /** Où le flacon est resté, s'il n'est pas avec moi là où je suis. */
  reste: LieuFlacon | null;
}) {
  return (
    <Lien vers={`/parfum/${p.id}`} className="presse block">
      <div className="relative">
        <Flacon parfum={p} prioritaire={prioritaire} className="aspect-[4/5] rounded-[28px]" />
        <div className="absolute top-3 left-3 z-[4] flex flex-col items-start gap-1">
          {p.perso.statut === "dupe" && <Badge ton="verre">Dupe</Badge>}
          {p.format === "huile" && <Badge ton="verre">Huile</Badge>}
        </div>
        {coupDeCoeur && (
          <span className="pastille-verre absolute top-3 right-3 z-[4] inline-flex size-[30px] items-center justify-center rounded-full text-accent-fort" role="img" aria-label="Coup de cœur">
            <IcCoeur plein taille={14} />
          </span>
        )}
      </div>
      <p className="surtitre mt-3.5 truncate">{p.marque}</p>
      <p className="nom mt-1.5 text-[17px]">{p.nom}</p>
      <p className="mt-2 text-[12.5px] font-medium text-texte-2">
        <PastilleFamille idParfum={p.id} />
        {p.perso.reco === "en_pause" && <span className="text-sourdine"> · en pause</span>}
      </p>
      {reste && <p className="mt-1 text-[12px] leading-snug text-sourdine">Resté {OU_EST_LE_FLACON[reste]}</p>}
      {mention && <p className="mt-1.5 text-[12px] leading-snug font-semibold text-accent-fort tabular-nums">{mention}</p>}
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
    <fieldset className="mt-6">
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
  ici,
}: {
  f: Filtres;
  modifier: (m: Partial<Filtres>) => void;
  onFermer: () => void;
  resultat: number;
  /** « en France », « à Dubaï » : là où je suis. */
  ici: string;
}) {
  return (
    <Feuille titre="Filtres et tri" onFermer={onFermer}>
      <fieldset>
        <legend className="surtitre">Trier par</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {TRIS.map((t) => (
            <Puce key={t.valeur} actif={f.tri === t.valeur} onClick={() => modifier({ tri: t.valeur })}>
              {t.libelle}
            </Puce>
          ))}
        </div>
      </fieldset>

      <Rangee
        titre="Mes flacons"
        valeur={f.flacon}
        options={[
          { valeur: "ici", libelle: `Avec moi ${ici}` },
          { valeur: "ailleurs", libelle: "Restés ailleurs" },
        ]}
        onChange={(flacon) => modifier({ flacon })}
      />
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
      <Rangee
        titre="Mon appréciation"
        valeur={f.appreciation}
        options={[...APPRECIATIONS].reverse().map((n) => ({ valeur: n, libelle: libelleAppreciation(n) }))}
        onChange={(appreciation) => modifier({ appreciation })}
      />
      <Rangee
        titre="Mes notes sur ma peau"
        valeur={f.mesNotes}
        options={[
          { valeur: "notes", libelle: "Notés par moi" },
          { valeur: "a_noter", libelle: "À noter" },
        ]}
        onChange={(mesNotes) => modifier({ mesNotes })}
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

      <div className="pied-feuille -mx-5 mt-7 flex gap-2.5 bg-haut px-5 pt-3">
        <button
          type="button"
          onClick={() => modifier({ saison: null, moment: null, occasion: null, statut: null, appreciation: null, mesNotes: null, puissance: null, format: null, fiabilite: null, flacon: null })}
          className="presse min-h-[52px] flex-1 rounded-full bg-surface-2 text-[14.5px] font-bold"
        >
          Effacer
        </button>
        <button type="button" onClick={onFermer} className="presse min-h-[52px] flex-[2] rounded-full bg-encre text-[14.5px] font-bold text-sur-encre">
          Voir {resultat} parfum{resultat > 1 ? "s" : ""}
        </button>
      </div>
    </Feuille>
  );
}

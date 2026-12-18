import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { catalogue, correspond, parfums } from "../domaine/catalogue";
import { GROUPES } from "../domaine/familles";
import {
  appreciationDe,
  basculer,
  compteur,
  estActive,
  filtreActif,
  filtrer,
  INTENSITES,
  intensiteDe,
  ligneVide,
  viderLigne,
  type LigneDeFiltres,
  type PuceFiltre,
} from "../domaine/filtres";
import { estDisponible, OU_EST_LE_FLACON, OU_JE_SUIS, type LieuFlacon } from "../domaine/flacons";
import { APPRECIATIONS, MOMENTS, OCCASIONS, SAISONS } from "../domaine/listes";
import { noteRetenue, notesPeauDe, type Critere, type NotesPeau } from "../domaine/notes";
import type { Appreciation, Moment, Occasion, Parfum, Puissance } from "../domaine/schema";
import { demiPoint, LIBELLE_MOMENT, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { journal } from "../etat/journal";
import { endroitDe, estNote, usePerso, type VuePerso } from "../etat/perso";
import { creerStock, useStock } from "../etat/stock";
import { changerFiltres, effacerFiltres, useFiltresVestiaire } from "../etat/vestiaire";
import { Lien } from "../routeur";
import { Badge, PastilleFamille, Puce, Titre, Vide } from "../ui/Composants";
import { Feuille } from "../ui/Feuille";
import { Flacon } from "../ui/Flacon";
import { useVilleCourante } from "../ui/Flacons";
import { IcCoeur, IcCroix, IcCurseurs, IcRecherche } from "../ui/Icones";
import { libelleAppreciation } from "../ui/Perso";

type Tri = "nom" | "dernier" | "frequence" | "appreciation" | "mes_notes" | "tenue" | "sillage" | "puissance" | "annee";

/**
 * La recherche, le tri et les filtres de la feuille « Filtres et tri ». Les trois lignes de puces (Style,
 * Saison, Intensité) sont à part : `FiltresVestiaire`, gardés sur le téléphone (`etat/vestiaire.ts`).
 */
interface Filtres {
  requete: string;
  moment: Moment | null;
  occasion: Occasion | null;
  statut: "original" | "dupe" | null;
  /** De 1 à 4. Le 5 est la puce « Coup de cœur » de la ligne Style : un seul choix pour les deux. */
  appreciation: Exclude<Appreciation, 5> | null;
  /** « notes » : ceux dont j'ai noté la tenue, le sillage ou la projection ; « a_noter » : les autres. */
  mesNotes: "notes" | "a_noter" | null;
  format: "spray" | "huile" | null;
  fiabilite: "haute" | "moyenne" | "faible" | null;
  /** « ici » : les flacons que j'ai là où je suis ; « ailleurs » : ceux qui sont restés de l'autre côté. */
  flacon: "ici" | "ailleurs" | null;
  tri: Tri;
}

/** Les filtres de la feuille, tous éteints. */
const FEUILLE_VIDE = { moment: null, occasion: null, statut: null, appreciation: null, mesNotes: null, format: null, fiabilite: null, flacon: null } as const;
const SANS_FILTRE: Filtres = { requete: "", ...FEUILLE_VIDE, tri: "nom" };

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

/** Les lignes de puces, leurs noms et leurs libellés : tout vient de `echelles.filtres_vestiaire`. */
const LIGNES = catalogue.echelles.filtres_vestiaire;
/** « Léger », « Modéré », « Fort », « Très fort ». */
const libelleIntensite = (n: Puissance) => LIGNES.lignes.intensite.choix[String(n) as "1" | "2" | "3" | "4"];

/** Les filtres réglés dans la feuille. Le coup de cœur n'en est pas : il est visible sur la ligne Style. */
function nombreDeFiltres(f: Filtres): number {
  return [f.moment, f.occasion, f.statut, f.appreciation, f.mesNotes, f.format, f.fiabilite, f.flacon].filter((x) => x !== null).length;
}

const peauDe = (vue: VuePerso, p: Parfum): NotesPeau | null => notesPeauDe(p, vue.notes[p.id]);

/** « 8 parfums », « 1 parfum », « Aucun parfum ». */
const tantDeParfums = (n: number) => (n === 0 ? "Aucun parfum" : `${n} parfum${n > 1 ? "s" : ""}`);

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
    const a = appreciationDe(p, vue);
    return a ? libelleAppreciation(a) : "Pas encore d'appréciation";
  }
  // Tri par puissance : la tuile dit déjà l'intensité.
  return null;
}

export function Vestiaire() {
  const f = useStock(filtres);
  /** Les trois lignes de puces : retrouvées telles que je les ai laissées. */
  const lignes = useFiltresVestiaire();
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

  /**
   * Les parfums qui passent la recherche et la feuille, avant les trois lignes de puces. Les compteurs des
   * puces partent de là : le nombre affiché est celui que l'écran montrerait vraiment.
   */
  const candidats = useMemo(() => {
    const garde = (p: Parfum) =>
      (!f.requete.trim() || correspond(p, f.requete)) &&
      (!f.moment || p.usage.moments.includes(f.moment)) &&
      (!f.occasion || p.usage.occasions.includes(f.occasion)) &&
      (!f.statut || p.perso.statut === f.statut) &&
      (!f.mesNotes || estNote(vue, p.id) === (f.mesNotes === "notes")) &&
      (!f.format || p.format === f.format) &&
      (!f.fiabilite || p.fiabilite.niveau === f.fiabilite) &&
      (!f.flacon || estDisponible(vue.flacons[p.id], ici) === (f.flacon === "ici"));
    const tous = parfums.filter(garde);
    // « Mon appréciation » de la feuille et la puce « Coup de cœur » sont un seul choix : toucher la puce
    // remplace l'appréciation choisie. Son compteur part donc de la liste sans ce filtre.
    return { tous, selonAppreciation: f.appreciation ? tous.filter((p) => appreciationDe(p, vue) === f.appreciation) : tous };
  }, [f, vue, ici]);

  const liste = useMemo(() => {
    const parNom = (a: Parfum, b: Parfum) => a.nom.localeCompare(b.nom, "fr");
    const tris: Record<Tri, (a: Parfum, b: Parfum) => number> = {
      nom: parNom,
      dernier: (a, b) => (usage.dernier.get(b.id) ?? "").localeCompare(usage.dernier.get(a.id) ?? "") || parNom(a, b),
      frequence: (a, b) => (usage.fois.get(b.id) ?? 0) - (usage.fois.get(a.id) ?? 0) || parNom(a, b),
      appreciation: (a, b) => (appreciationDe(b, vue) ?? 0) - (appreciationDe(a, vue) ?? 0) || parNom(a, b),
      // Les parfums sans note passent après les autres.
      mes_notes: (a, b) => (moyenneDeMesNotes(vue, b) ?? -1) - (moyenneDeMesNotes(vue, a) ?? -1) || parNom(a, b),
      tenue: (a, b) => (noteDe(vue, b, "tenue") ?? -1) - (noteDe(vue, a, "tenue") ?? -1) || parNom(a, b),
      sillage: (a, b) => (noteDe(vue, b, "sillage") ?? -1) - (noteDe(vue, a, "sillage") ?? -1) || parNom(a, b),
      puissance: (a, b) => intensiteDe(b, vue).puissance - intensiteDe(a, vue).puissance || parNom(a, b),
      annee: (a, b) => (b.annee ?? 0) - (a.annee ?? 0) || parNom(a, b),
    };
    return filtrer(candidats.selonAppreciation, lignes, vue).sort(tris[f.tri]);
  }, [candidats, lignes, f.tri, usage, vue]);

  /** Une puce : allumée, ou éteinte avec le nombre de parfums que j'obtiendrais en la touchant. */
  const puce = (cle: string, cible: PuceFiltre, contenu: ReactNode, nom: string) => {
    const active = estActive(lignes, cible);
    const n = active ? null : compteur(cible.ligne === "coupDeCoeur" ? candidats.tous : candidats.selonAppreciation, lignes, cible, vue);
    return (
      <Puce
        key={cle}
        actif={active}
        grisee={n === 0}
        libelle={n === null ? nom : `${nom} : ${tantDeParfums(n).toLowerCase()}`}
        onClick={() => {
          if (cible.ligne === "coupDeCoeur" && !active) modifier({ appreciation: null });
          changerFiltres((avant) => basculer(avant, cible));
        }}
      >
        {contenu}
        {n !== null && <span className="text-[12.5px] font-medium tabular-nums opacity-60">{n}</span>}
      </Puce>
    );
  };

  const puces: Record<LigneDeFiltres, ReactNode[]> = {
    style: [
      puce(
        "coeur",
        { ligne: "coupDeCoeur" },
        <>
          <IcCoeur plein taille={14} className="text-accent-fort" />
          Coup de cœur
        </>,
        "Coup de cœur",
      ),
      ...GROUPES.map((g) =>
        puce(
          g.id,
          { ligne: "styles", valeur: g.id },
          <>
            <span className="size-2 rounded-full" style={{ background: g.couleur }} />
            {g.libelle}
          </>,
          g.libelle,
        ),
      ),
    ],
    saison: SAISONS.map((s) => puce(s, { ligne: "saisons", valeur: s }, LIGNES.lignes.saison.choix[s], LIGNES.lignes.saison.choix[s])),
    intensite: INTENSITES.map((n) => puce(String(n), { ligne: "intensites", valeur: n }, libelleIntensite(n), libelleIntensite(n))),
  };
  /** « Tous » pour le style, « Toutes » pour les saisons et les intensités. */
  const tout: Record<LigneDeFiltres, string> = { style: "Tous", saison: LIGNES.lignes.saison.tous, intensite: LIGNES.lignes.intensite.tous };

  const dansLaFeuille = nombreDeFiltres(f);
  const filtre = filtreActif(lignes) || dansLaFeuille > 0;
  const recherche = f.requete.trim() !== "";
  /** Éteint les trois lignes et la feuille. La recherche a sa croix, le tri ne bouge pas. */
  const effacer = () => {
    effacerFiltres();
    modifier(FEUILLE_VIDE);
  };

  return (
    <>
      <Titre sur="Ma collection">Vestiaire</Titre>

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
          aria-label={dansLaFeuille ? `Filtres et tri : ${dansLaFeuille} filtre${dansLaFeuille > 1 ? "s" : ""}` : "Filtres et tri"}
          className={`presse relative inline-flex size-[52px] shrink-0 items-center justify-center rounded-full ${dansLaFeuille ? "bg-encre text-sur-encre" : "bg-surface text-texte-2"}`}
        >
          <IcCurseurs taille={20} />
          {dansLaFeuille > 0 && (
            <span className="absolute -top-0.5 -right-0.5 inline-flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-sur-accent">
              {dansLaFeuille}
            </span>
          )}
        </button>
      </div>

      {/* Trois lignes de puces. Entre les lignes « et », dans une ligne « ou ». Le nom reste à gauche, les puces défilent. */}
      <div className="mt-3 flex flex-col gap-1.5">
        {LIGNES.ordre_des_lignes.map((ligne) => (
          <LigneDePuces key={ligne} nom={LIGNES.lignes[ligne].libelle} filtre={!ligneVide(lignes, ligne)}>
            <Puce actif={ligneVide(lignes, ligne)} onClick={() => changerFiltres((avant) => viderLigne(avant, ligne))}>
              {tout[ligne]}
            </Puce>
            {puces[ligne]}
          </LigneDePuces>
        ))}
      </div>

      <div className="mt-3 flex min-h-11 items-center justify-between gap-3 px-5">
        <p className="text-[12.5px] font-medium text-sourdine" aria-live="polite">
          {tantDeParfums(liste.length)}
          {liste.length > 0 && liste.length < parfums.length && ` sur ${parfums.length}`}
          {f.tri !== "nom" && ` · tri : ${TRIS.find((t) => t.valeur === f.tri)!.libelle.toLowerCase()}`}
        </p>
        {filtre && (
          <button type="button" onClick={effacer} className="min-h-11 shrink-0 text-[12.5px] font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4">
            Effacer les filtres
          </button>
        )}
      </div>

      {liste.length > 0 ? (
        <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-7 px-5">
          {liste.map((p, i) => (
            <li key={p.id} className="min-w-0">
              <Tuile
                parfum={p}
                prioritaire={i < 4}
                coupDeCoeur={appreciationDe(p, vue) === 5}
                intensite={intensiteDe(p, vue)}
                mention={mentionDuTri(vue, p, f.tri)}
                reste={estDisponible(vue.flacons[p.id], ici) ? null : (vue.flacons[p.id] ?? null)}
              />
            </li>
          ))}
        </ul>
      ) : filtre ? (
        <Vide
          titre="Aucun parfum ne coche tous ces filtres"
          action={
            <button type="button" onClick={effacer} className="presse inline-flex min-h-12 items-center rounded-full bg-encre px-6 text-[14.5px] font-bold text-sur-encre">
              Effacer les filtres
            </button>
          }
        >
          {recherche ? `Ma recherche « ${f.requete.trim()} » compte aussi.` : "Retire une puce, ou efface tout."}
        </Vide>
      ) : (
        <Vide
          titre="Rien dans le vestiaire"
          action={
            <button type="button" onClick={() => modifier({ requete: "" })} className="presse inline-flex min-h-12 items-center rounded-full bg-encre px-6 text-[14.5px] font-bold text-sur-encre">
              Tout réafficher
            </button>
          }
        >
          Aucun parfum de la collection ne correspond. La recherche ne porte que sur mes flacons.
        </Vide>
      )}

      {(filtre || recherche) && liste.length > 0 && (
        <p className="mt-9 text-center">
          <button
            type="button"
            onClick={() => {
              effacer();
              modifier({ requete: "" });
            }}
            className="presse min-h-11 rounded-full bg-surface px-5 text-[13.5px] font-semibold text-texte-2"
          >
            Réafficher toute la collection
          </button>
        </p>
      )}

      {feuille && <FeuilleFiltres f={f} coupDeCoeur={lignes.coupDeCoeur} modifier={modifier} onFermer={() => setFeuille(false)} resultat={liste.length} ici={OU_JE_SUIS[ici]} />}
    </>
  );
}

/** Une ligne de filtres : son nom reste à gauche, ses puces défilent sur une seule ligne. */
function LigneDePuces({ nom, filtre, children }: { nom: string; /** Vrai si un choix est fait dans la ligne. */ filtre: boolean; children: ReactNode }) {
  const bande = useRef<HTMLDivElement>(null);
  // En rouvrant le vestiaire, la première puce allumée est amenée à l'écran : un filtre retrouvé ne reste pas caché.
  useLayoutEffect(() => {
    const el = bande.current;
    const allumee = el?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!el || !allumee) return;
    const depasse = allumee.getBoundingClientRect().right - el.getBoundingClientRect().right + 20;
    if (depasse > 0) el.scrollLeft += depasse;
  }, []);
  return (
    <div role="group" aria-label={nom} className="flex items-center">
      <p aria-hidden className={`w-[74px] shrink-0 pl-5 text-[12px] font-semibold whitespace-nowrap transition-colors duration-200 ${filtre ? "text-texte" : "text-sourdine"}`}>
        {nom}
      </p>
      {/* Les puces qui passent sous le nom de la ligne s'estompent au lieu d'être coupées net. */}
      <div ref={bande} className="defile flex min-w-0 flex-1 gap-2 pr-5 pl-3.5 [mask-image:linear-gradient(to_right,transparent,#000_14px)]">
        {children}
      </div>
    </div>
  );
}

function Tuile({
  parfum: p,
  prioritaire,
  coupDeCoeur,
  intensite,
  mention,
  reste,
}: {
  parfum: Parfum;
  prioritaire: boolean;
  coupDeCoeur: boolean;
  /** La puissance utilisée par le moteur ; `surMaPeau` quand elle vient de mon impression. */
  intensite: { puissance: Puissance; surMaPeau: boolean };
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
      <p className="mt-1 text-[12.5px] leading-snug font-medium text-texte-2">
        {libelleIntensite(intensite.puissance)}
        {intensite.surMaPeau && <span className="text-accent-fort"> · ma peau</span>}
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
  coupDeCoeur,
  modifier,
  onFermer,
  resultat,
  ici,
}: {
  f: Filtres;
  /** La puce « Coup de cœur » de la ligne Style : c'est le 5 de « Mon appréciation ». */
  coupDeCoeur: boolean;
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
        valeur={coupDeCoeur ? 5 : f.appreciation}
        options={[...APPRECIATIONS].reverse().map((n) => ({ valeur: n, libelle: libelleAppreciation(n) }))}
        onChange={(note) => {
          changerFiltres((avant) => ({ ...avant, coupDeCoeur: note === 5 }));
          modifier({ appreciation: note === 5 ? null : note });
        }}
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
          onClick={() => {
            modifier(FEUILLE_VIDE);
            if (coupDeCoeur) changerFiltres((avant) => ({ ...avant, coupDeCoeur: false }));
          }}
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

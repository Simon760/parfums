import { useMemo, useState } from "react";
import { catalogue, parfums } from "../domaine/catalogue";
import { NIVEAUX_ETRE_SENTI, OCCASIONS } from "../domaine/listes";
import { bandeDe, estProposable, pointsEtreSenti, pourLOccasion, type Contexte } from "../domaine/reco";
import { conditionsEnClair } from "../domaine/regles";
import type { NiveauEtreSenti, Preferences } from "../domaine/schema";
import { LIBELLE_ETRE_SENTI, LIBELLE_OCCASION, nombre } from "../domaine/texte";
import { basculerAjustement, changerGout, decalageDe, reglerEtreSenti, reinitialiserGouts, usePerso, validerGouts } from "../etat/perso";
import { releves, villeCourante, villes, type Ville } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { retour } from "../routeur";
import { FeuilleClimat, plageDeBande, resumeDuClimat } from "../ui/Climat";
import { BoutonRond, Interrupteur, Segmente } from "../ui/Composants";
import { IcDroite, IcGauche } from "../ui/Icones";
import { dateEnClair } from "../ui/outils";

const pr = catalogue.preferences;
const BANDES = catalogue.regles_reco.bandes_temperature_c;
const FAMILLES = Object.keys(pr.familles_de_gout);
const VALEURS = [-2, -1, 0, 1, 2] as const;
const PUISSANCES = ["1", "2", "3", "4"] as const;

const mot = (valeur: number) => pr.echelle[String(valeur) as keyof Preferences["echelle"]];
const signe = (n: number) => (n > 0 ? `+${nombre(n)}` : nombre(n));
/** « Frais, agrumes, vert » → « frais » : le premier mot suffit dans une phrase. */
const court = (famille: string) => pr.familles_de_gout[famille]!.libelle.split(",")[0]!.toLowerCase();

/** La ville du moment et mon ressenti de son climat : les bandes se disent en degrés de cette ville. */
function useVilleDuMoment(): { ville: Ville | undefined; decalage: number } {
  const idVille = useStock(villeCourante);
  const ville = useStock(villes).find((v) => v.id === idVille);
  const perso = usePerso();
  return { ville, decalage: ville ? decalageDe(perso, ville.id) : 0 };
}

/**
 * Deux ou trois de mes parfums par famille, pour voir de quoi on parle : ceux chez qui la famille pèse le plus
 * parmi les cinq premiers accords classés (poids 5, 4, 3, 2, 1, comme dans le calcul).
 */
const EXEMPLES: Record<string, string[]> = (() => {
  const familleDe = new Map<string, string>();
  for (const [famille, f] of Object.entries(pr.familles_de_gout)) for (const a of f.accords) familleDe.set(a, famille);
  const poids: Record<string, { nom: string; poids: number }[]> = {};
  for (const p of parfums.filter(estProposable)) {
    const accords = p.accords.filter((a) => !pr.accords_ignores.includes(a) && familleDe.has(a)).slice(0, 5);
    const parFamille = new Map<string, number>();
    accords.forEach((a, i) => parFamille.set(familleDe.get(a)!, (parFamille.get(familleDe.get(a)!) ?? 0) + 5 - i));
    for (const [famille, x] of parFamille) (poids[famille] ??= []).push({ nom: p.nom, poids: x });
  }
  return Object.fromEntries(
    FAMILLES.map((f) => [
      f,
      (poids[f] ?? [])
        .sort((a, b) => b.poids - a.poids || a.nom.localeCompare(b.nom, "fr"))
        .slice(0, 3)
        .map((x) => x.nom),
    ]),
  );
})();

/** La bande de la météo du moment, pour ouvrir la grille au bon endroit ; « doux » sans relevé. */
export function useBandeDuMoment(): string {
  const idVille = useStock(villeCourante);
  const releve = useStock(releves)[idVille];
  const { decalage } = useVilleDuMoment();
  return releve ? bandeDe(catalogue, releve.temperature - decalage) : "doux";
}

/** Les cinq onglets de bande, une seule bande à la fois. */
export function OngletsBandes({ bande, onChange }: { bande: string; onChange: (b: string) => void }) {
  const courante = BANDES.find((b) => b.id === bande) ?? BANDES[0]!;
  const { ville, decalage } = useVilleDuMoment();
  return (
    <div>
      <Segmente<string> libelle="Température" valeur={courante.id} onChange={onChange} options={BANDES.map((b) => ({ valeur: b.id, libelle: b.libelle }))} />
      <p className="mt-2.5 text-center text-[12.5px] text-sourdine">
        {ville && decalage !== 0 ? `À ${ville.nom}, quand` : "Quand"} il fait <span className="font-bold text-texte-2">{plageDeBande(courante.id, decalage)}</span>{" "}
        {ville && decalage !== 0 ? "dehors (ton ressenti de cette ville)" : "(température ressentie)"}
      </p>
    </div>
  );
}

/** Les huit familles de goût dans une bande : pour chacune, un sélecteur à cinq positions. */
export function GrilleGouts({ bande }: { bande: string }) {
  const { gouts } = usePerso();
  const grille = gouts?.grille ?? pr.grille;
  return (
    <ul className="grid grid-cols-1 gap-2.5">
      {FAMILLES.map((famille) => {
        const depart = pr.grille[famille]![bande]!;
        const valeur = grille[famille]?.[bande] ?? depart;
        return (
          <li key={famille} className="rounded-[24px] bg-surface p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="nom text-[17px]">{pr.familles_de_gout[famille]!.libelle}</p>
              <p className={`shrink-0 text-[13px] font-bold ${valeur > 0 ? "text-bon" : valeur < 0 ? "text-mauvais" : "text-sourdine"}`}>{mot(valeur)}</p>
            </div>
            {EXEMPLES[famille]!.length > 0 && <p className="mt-1 text-[12.5px] leading-snug text-sourdine">{EXEMPLES[famille]!.join(" · ")}</p>}
            <div role="radiogroup" aria-label={pr.familles_de_gout[famille]!.libelle} className="mt-3 grid grid-cols-5 gap-1.5">
              {VALEURS.map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={v === valeur}
                  aria-label={mot(v)}
                  onClick={() => changerGout(famille, bande, v)}
                  className={`presse inline-flex min-h-11 items-center justify-center rounded-full text-[15px] font-bold tabular-nums transition-colors duration-200 ${
                    v === valeur ? "bg-encre text-sur-encre" : "bg-surface-2 text-sourdine"
                  }`}
                >
                  {signe(v)}
                </button>
              ))}
            </div>
            {valeur !== depart && <p className="mt-2 text-[11.5px] text-sourdine">Valeur de départ : {mot(depart).toLowerCase()}.</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** Ce que chaque niveau veut dire, dit à Simon. */
const PHRASE_ETRE_SENTI: Record<NiveauEtreSenti, string> = {
  peu_important: "La projection ne compte pas dans le classement.",
  important: "La projection compte à moitié.",
  essentiel: "La projection compte pleinement : tu veux être senti, dehors comme à l'intérieur.",
};

/** Les quatre situations du barème, pour montrer ce que le réglage pèse : du parfum le plus discret au plus puissant. */
const SITUATIONS_ETRE_SENTI: { libelle: string; ctx: Contexte }[] = (() => {
  const { froid_c, chaleur_c } = catalogue.regles_reco.seuils;
  const dehors = (temperature: number): Contexte => ({ temperature, humidite: null, vent: "calme", moment: "jour", occasion: null, dedans: false });
  return [
    { libelle: `Dehors, sous ${nombre(froid_c)} °C ou par vent fort`, ctx: dehors(froid_c - 1) },
    { libelle: `Dehors, de ${nombre(froid_c)} à ${nombre(chaleur_c - 1)} °C`, ctx: dehors(froid_c) },
    { libelle: `Dehors, à partir de ${nombre(chaleur_c)} °C`, ctx: dehors(chaleur_c) },
    { libelle: "À l'intérieur", ctx: { ...dehors(froid_c), dedans: true } },
  ];
})();

/** Ma priorité à la projection : trois positions, et ce qu'elles pèsent dans « Que porter ? ». */
function EtreSenti() {
  const { gouts } = usePerso();
  const es = pr.etre_senti;
  const niveau = gouts?.etreSenti ?? es.niveau;
  const compte = es.coefficients[niveau] > 0;
  return (
    <section className="mt-8 px-5">
      <h2 className="nom text-[22px]">{es.libelle}</h2>
      <p className="mt-2 text-[13px] leading-snug text-sourdine">
        Ce que pèse la projection dans le classement. Un parfum qu'on sent autour de toi gagne des points, un parfum qui reste près de la peau en perd.
      </p>
      <div className="mt-3.5">
        <Segmente<NiveauEtreSenti>
          libelle={es.libelle}
          valeur={niveau}
          onChange={reglerEtreSenti}
          options={NIVEAUX_ETRE_SENTI.map((n) => ({ valeur: n, libelle: LIBELLE_ETRE_SENTI[n] }))}
        />
      </div>
      <div className="mt-3 rounded-[24px] bg-surface p-4">
        <p className="text-[14.5px] font-bold leading-snug">{PHRASE_ETRE_SENTI[niveau]}</p>
        {compte && (
          <>
            <ul className="mt-3 grid grid-cols-1 gap-1.5">
              {SITUATIONS_ETRE_SENTI.map((s) => (
                <li key={s.libelle} className="flex items-baseline justify-between gap-3 text-[13px] leading-snug">
                  <span className="min-w-0 text-texte-2">{s.libelle}</span>
                  <span className="chiffre shrink-0 font-bold tabular-nums">
                    {signe(pointsEtreSenti(catalogue, 1, s.ctx, niveau) ?? 0)} à {signe(pointsEtreSenti(catalogue, 4, s.ctx, niveau) ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12px] leading-snug text-sourdine">En points, du parfum le plus discret au plus puissant. Le froid garde un parfum près du corps, la chaleur le fait diffuser d'elle-même.</p>
          </>
        )}
        <p className="mt-3 border-t border-trait pt-3 text-[12px] leading-snug text-sourdine">
          {niveau === es.niveau ? "Réglage de départ. " : `Réglé par toi (au départ : ${LIBELLE_ETRE_SENTI[es.niveau].toLowerCase()}). `}
          Origine : {es.origine}
        </p>
      </div>
      <JusteMilieu />
    </section>
  );
}

/**
 * Le juste milieu selon l'occasion (1.4) : pour le sport, le bureau et le voyage, une table par puissance remplace
 * le calcul général. Ni la météo ni mon réglage « être senti » n'y jouent : ce sont les chiffres de la base.
 */
function JusteMilieu() {
  const bareme = catalogue.regles_reco.score.etre_senti;
  const occasions = OCCASIONS.filter((o) => bareme.par_occasion[o]);
  if (occasions.length === 0) return null;
  // « pour le sport », « pour le bureau » → « le sport, le bureau et le voyage ».
  const liste = occasions.map((o) => pourLOccasion(o).replace(/^pour(?: :)? /, ""));
  return (
    <div className="mt-3 rounded-[24px] bg-surface p-4">
      <p className="text-[14.5px] leading-snug font-bold">Le juste milieu selon l'occasion</p>
      <p className="mt-1.5 text-[12.5px] leading-snug text-sourdine">
        Pour {liste.length > 1 ? `${liste.slice(0, -1).join(", ")} et ${liste.at(-1)}` : liste[0]}, ce réglage ne joue pas, la météo non plus : chaque puissance a ses
        points.
      </p>
      <table className="mt-3 w-full text-[13px] leading-snug">
        <thead>
          <tr className="text-[11.5px] text-sourdine">
            <th scope="col" className="pb-1.5 text-left font-medium">
              Puissance
            </th>
            {PUISSANCES.map((n) => (
              <th key={n} scope="col" className="w-[2.9rem] pb-1.5 text-right font-medium tabular-nums">
                {n}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {occasions.map((o) => (
            <tr key={o} className="border-t border-trait">
              <th scope="row" className="py-2 pr-2 text-left font-medium text-texte-2">
                {LIBELLE_OCCASION[o]}
              </th>
              {PUISSANCES.map((n) => {
                const points = bareme.par_occasion[o]![n];
                return (
                  <td key={n} className={`py-2 pl-2 text-right ${points === null ? "text-[12px] font-semibold text-mauvais" : "chiffre font-bold tabular-nums"}`}>
                    {points === null ? "écarté" : signe(points)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[12px] leading-snug text-sourdine">
        De 1 (très près de la peau) à 4 (projette très fort). « Écarté » : le parfum sort des propositions et s'affiche dans « À éviter aujourd'hui ».
      </p>
    </div>
  );
}

/** « Mes goûts » : être senti, ce que j'ai envie de porter selon la température, et trois ajustements de contexte. */
export function Gouts() {
  const { gouts } = usePerso();
  const duMoment = useBandeDuMoment();
  const [bande, setBande] = useState(duMoment);
  const [aConfirmer, setAConfirmer] = useState(false);
  const [villeReglee, setVilleReglee] = useState<Ville | null>(null);
  const perso = usePerso();
  const mesVilles = useStock(villes);
  const coupes = gouts?.coupes ?? [];
  const modifiee = useMemo(() => gouts?.grille != null && JSON.stringify(gouts.grille) !== JSON.stringify(pr.grille), [gouts]);
  const etreSentiRegle = gouts?.etreSenti != null && gouts.etreSenti !== pr.etre_senti.niveau;

  return (
    <>
      <header className="px-5 pt-[calc(env(safe-area-inset-top)+0.9rem)]">
        <BoutonRond libelle="Retour" onClick={() => retour("/plus")}>
          <IcGauche taille={20} />
        </BoutonRond>
        <p className="surtitre mt-5">Ce que j'attends d'un parfum</p>
        <h1 className="nom mt-1.5 text-[36px]">Mes goûts</h1>
        <p className="mt-3 text-[14px] leading-snug text-texte-2">
          Être senti, et ce que tu as envie de porter selon la température. Chaque changement modifie aussitôt les propositions.
        </p>
      </header>

      <EtreSenti />

      <section className="mt-10 px-5">
        <h2 className="nom text-[22px]">Selon la température</h2>
        <p className="mt-2 text-[13px] leading-snug text-sourdine">
          Pour chaque famille, de « {mot(-2).toLowerCase()} » à « {mot(2).toLowerCase()} ». Tes goûts passent après tes règles et comptent jusqu'à{" "}
          {pr.calcul.points_max} points, en plus ou en moins.
        </p>
        <div className="mt-4">
          <OngletsBandes bande={bande} onChange={setBande} />
        </div>
        <div className="mt-4">
          <GrilleGouts bande={bande} />
        </div>
      </section>

      <section className="mt-10 px-5">
        <h2 className="nom text-[22px]">Selon le contexte</h2>
        <p className="mt-2 text-[13px] leading-snug text-sourdine">Trois ajustements s'ajoutent à la grille quand leurs conditions sont réunies. Coupe ceux qui ne te ressemblent pas.</p>
        <ul className="mt-3.5 overflow-hidden rounded-[26px] bg-surface">
          {pr.modificateurs.map((m) => {
            const dansLaBase = m.actif ?? true;
            const plus = Object.entries(m.deltas).filter(([, d]) => d > 0).map(([f]) => court(f));
            const moins = Object.entries(m.deltas).filter(([, d]) => d < 0).map(([f]) => court(f));
            return (
              <li key={m.id} className="mx-[18px] flex items-start gap-4 border-b border-trait py-4 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">{m.libelle}</p>
                  <p className="mt-1 text-[13px] leading-snug text-texte-2 first-letter:uppercase">
                    {conditionsEnClair(m.si)} : {[plus.length > 0 && `plus de ${plus.join(", ")}`, moins.length > 0 && `moins de ${moins.join(", ")}`].filter(Boolean).join(" ; ")}.
                  </p>
                  <p className="mt-1.5 text-[12px] leading-snug text-sourdine">{dansLaBase ? `Origine : ${m.origine}` : "Coupé dans la base."}</p>
                </div>
                {dansLaBase && <Interrupteur actif={!coupes.includes(m.id)} onChange={() => basculerAjustement(m.id)} libelle={m.libelle} />}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-10 px-5">
        <h2 className="nom text-[22px]">Selon la ville</h2>
        <p className="mt-2 text-[13px] leading-snug text-sourdine">
          Le même thermomètre ne se vit pas pareil partout : à Dubaï, 25 °C sont frais ; en France, c'est déjà chaud. Règle ton ressenti ville par ville.
        </p>
        <ul className="mt-3.5 overflow-hidden rounded-[26px] bg-surface">
          {mesVilles.map((v) => (
            <li key={v.id} className="mx-[18px] border-b border-trait last:border-0">
              <button type="button" onClick={() => setVilleReglee(v)} className="presse flex min-h-[60px] w-full items-center gap-3 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">{v.nom}</span>
                  <span className="mt-0.5 block text-[13px] text-texte-2">{resumeDuClimat(decalageDe(perso, v.id))}</span>
                </span>
                <IcDroite taille={16} className="shrink-0 text-sourdine" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-9 grid grid-cols-1 gap-2.5 px-5">
        {gouts?.valideLe ? (
          <p className="rounded-[22px] bg-bon/14 px-4 py-3.5 text-center text-[13.5px] font-bold text-bon">Grille validée le {dateEnClair(gouts.valideLe)}</p>
        ) : (
          <button type="button" onClick={validerGouts} className="presse min-h-14 rounded-full bg-encre text-[15.5px] font-bold text-sur-encre">
            Valider ma grille
          </button>
        )}
        {aConfirmer ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setAConfirmer(false)} className="presse min-h-[52px] rounded-full bg-surface-2 text-[14.5px] font-bold">
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                reinitialiserGouts();
                setAConfirmer(false);
              }}
              className="presse min-h-[52px] rounded-full bg-mauvais/14 text-[14.5px] font-bold text-mauvais"
            >
              Oui, revenir
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={!modifiee && coupes.length === 0 && !etreSentiRegle}
            onClick={() => setAConfirmer(true)}
            className="presse min-h-[52px] rounded-full bg-surface text-[14.5px] font-bold text-texte-2 disabled:opacity-40"
          >
            Revenir aux valeurs de départ
          </button>
        )}
        <p className="px-1 text-[12px] leading-snug text-sourdine">
          La grille et le réglage « Être senti » de départ sont déduits de ce que tu as dit. Ils sont à toi : tes changements sont gardés avec tes
          données, et la base n'est pas modifiée.
        </p>
      </div>
      {villeReglee && <FeuilleClimat ville={villeReglee} onFermer={() => setVilleReglee(null)} />}
    </>
  );
}

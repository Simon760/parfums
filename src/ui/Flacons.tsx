/**
 * « Mes flacons ici » (mise à jour 1.4) : dire où est chaque flacon, et où je suis.
 *   - `FeuilleFlacons` : la liste à cocher (« Quels flacons as-tu avec toi en France ? »).
 *   - `OuEstCeFlacon` : le réglage de la fiche, avec le bouton rapide « Je l'ai avec moi ».
 * Ce sont des données personnelles : rien n'est écrit dans la base.
 */
import { useMemo, useState } from "react";
import { parfums } from "../domaine/catalogue";
import {
  changementsDeLaListe,
  endroitDeLaVille,
  ENDROITS,
  estDisponible,
  lieuSiCoche,
  lieuSiDecoche,
  OU_EST_LE_FLACON,
  OU_JE_SUIS,
  type Endroit,
  type LieuFlacon,
} from "../domaine/flacons";
import type { Parfum } from "../domaine/schema";
import { direOuJeSuis, endroitDe, situerFlacon, situerFlacons, usePerso, type VuePerso } from "../etat/perso";
import { villeCourante, villes, type Ville } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Segmente } from "./Composants";
import { Feuille } from "./Feuille";
import { Flacon } from "./Flacon";
import { IcCoche } from "./Icones";

const LIBELLE_ENDROIT: Record<Endroit, string> = { dubai: "À Dubaï", france: "En France", ailleurs: "Ailleurs" };
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

const PAR_NOM = [...parfums].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
const IDS = PAR_NOM.map((p) => p.id);

/** La ville choisie sur « Aujourd'hui » : c'est elle qui dit où je suis. */
export function useVilleCourante(): Ville {
  const liste = useStock(villes);
  const id = useStock(villeCourante);
  return liste.find((v) => v.id === id) ?? liste[0]!;
}

/** Combien de flacons j'ai là où je suis ; `null` tant que je n'en ai situé aucun. */
export function compteDesFlacons(vue: VuePerso, ici: Endroit): { ici: number; sur: number } | null {
  if (!IDS.some((id) => vue.flacons[id] !== undefined)) return null;
  return { ici: IDS.filter((id) => estDisponible(vue.flacons[id], ici)).length, sur: IDS.length };
}

/** « En France : 10 flacons sur 38 », ou ce qu'il en est tant que rien n'est dit. */
export function resumeDesFlacons(vue: VuePerso, ici: Endroit): string {
  const compte = compteDesFlacons(vue, ici);
  if (!compte) return "Tous mes flacons sont proposés";
  return `${LIBELLE_ENDROIT[ici]} : ${pluriel(compte.ici, "flacon")} sur ${compte.sur}`;
}

/** Ce que la liste dit en tête, selon l'endroit où je suis. Le trait d'union insécable garde « as-tu » sur une ligne. */
function question(ici: Endroit): string {
  return ici === "ailleurs" ? "Quels flacons as\u2011tu avec toi ?" : `Quels flacons as\u2011tu avec toi ${OU_JE_SUIS[ici]} ?`;
}

/**
 * La liste à cocher. `premiere` : c'est le premier lancement après la mise à jour, la question est posée d'elle-même
 * et se referme sans rien enregistrer (« Plus tard »).
 */
export function FeuilleFlacons({ ville, premiere = false, onFermer }: { ville: Ville; premiere?: boolean; onFermer: () => void }) {
  const vue = usePerso();
  const ici = endroitDe(vue, ville);
  const deduit = endroitDeLaVille(ville);
  return (
    <Feuille titre={premiere ? question(ici) : "Mes flacons ici"} onFermer={onFermer}>
      {!premiere && <p className="nom text-[19px] leading-tight">{question(ici)}</p>}
      <p className={`text-[13.5px] leading-snug text-texte-2 ${premiere ? "" : "mt-2"}`}>
        Tant que tu es {OU_JE_SUIS[ici]}, je ne proposerai que les flacons cochés. Les autres restent dans le vestiaire.
      </p>

      <p className="surtitre mt-6">Je suis</p>
      <div className="mt-2.5">
        <Segmente<Endroit>
          libelle="Où je suis"
          valeur={ici}
          onChange={(e) => direOuJeSuis(ville.id, e === deduit ? null : e)}
          options={ENDROITS.map((e) => ({ valeur: e, libelle: LIBELLE_ENDROIT[e] }))}
        />
      </div>
      <p className="mt-2 text-[12.5px] leading-snug text-sourdine">
        {ici === deduit ? `D'après la ville choisie : ${ville.nom}.` : `Choisi par toi pour ${ville.nom} (la ville laissait penser : ${OU_JE_SUIS[deduit]}).`}
        {ici === "ailleurs" && " Ailleurs, tu n'as que les flacons « avec moi »."}
      </p>

      {/* Les coches repartent de ce qui est noté quand l'endroit change. */}
      <ListeACocher key={ici} vue={vue} ici={ici} premiere={premiere} onFermer={onFermer} />
    </Feuille>
  );
}

function ListeACocher({ vue, ici, premiere, onFermer }: { vue: VuePerso; ici: Endroit; premiere: boolean; onFermer: () => void }) {
  const [coches, setCoches] = useState<ReadonlySet<string>>(() => new Set(IDS.filter((id) => vue.flacons[id] !== undefined && estDisponible(vue.flacons[id], ici))));
  const changements = useMemo(() => changementsDeLaListe(IDS, coches, vue.flacons, ici), [coches, vue.flacons, ici]);
  const aucunSitue = !IDS.some((id) => vue.flacons[id] !== undefined);
  const basculer = (id: string) =>
    setCoches((avant) => {
      const apres = new Set(avant);
      if (!apres.delete(id)) apres.add(id);
      return apres;
    });
  const enregistrer = () => {
    situerFlacons(changements);
    onFermer();
  };
  const rienAEnregistrer = Object.keys(changements).length === 0;

  return (
    <>
      <div className="mt-7 flex items-baseline justify-between gap-3">
        <p className="surtitre" aria-live="polite">
          {pluriel(coches.size, "flacon")} sur {IDS.length}
        </p>
        <button
          type="button"
          onClick={() => setCoches(coches.size === IDS.length ? new Set() : new Set(IDS))}
          className="-my-2 min-h-11 text-[13px] font-semibold text-texte-2 underline decoration-trait-fort underline-offset-4"
        >
          {coches.size === IDS.length ? "Tout décocher" : "Tout cocher"}
        </button>
      </div>
      <ul className="mt-1">
        {PAR_NOM.map((p) => {
          const coche = coches.has(p.id);
          const lieu = vue.flacons[p.id];
          return (
            <li key={p.id} className="border-b border-trait last:border-0">
              <button type="button" role="checkbox" aria-checked={coche} onClick={() => basculer(p.id)} className="presse flex w-full items-center gap-3.5 py-2.5 text-left">
                <Flacon parfum={p} vignette className={`size-[52px] shrink-0 rounded-[16px] transition-opacity duration-200 ${coche ? "" : "opacity-55 saturate-50"}`} />
                <span className="min-w-0 flex-1">
                  <span className="nom block text-[16px]">{p.nom}</span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-sourdine">
                    {p.marque}
                    {lieu && <> · noté {OU_EST_LE_FLACON[lieu]}</>}
                  </span>
                </span>
                <span
                  aria-hidden
                  className={`inline-flex size-[28px] shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
                    coche ? "bg-accent text-sur-encre" : "shadow-[inset_0_0_0_1.5px_var(--trait-fort)]"
                  }`}
                >
                  {coche && <IcCoche taille={15} strokeWidth={2.6} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-[12.5px] leading-snug text-sourdine">
        Un flacon coché est noté « {OU_EST_LE_FLACON[lieuSiCoche(ici)]} », un flacon non coché « {OU_EST_LE_FLACON[lieuSiDecoche(ici)]} ». Tu peux corriger sur
        chaque fiche.{aucunSitue && " Si tu ne coches rien, tous tes flacons restent proposés."}
      </p>

      <div className={`pied-feuille -mx-5 mt-5 bg-haut px-5 pt-3 ${premiere ? "grid grid-cols-[auto_1fr] gap-2.5" : ""}`}>
        {premiere && (
          <button type="button" onClick={onFermer} className="presse min-h-14 rounded-full bg-surface-2 px-6 text-[15px] font-bold">
            Plus tard
          </button>
        )}
        <button
          type="button"
          onClick={enregistrer}
          disabled={rienAEnregistrer}
          className="presse min-h-14 w-full rounded-full bg-encre text-[15.5px] font-bold text-sur-encre disabled:opacity-40"
        >
          Enregistrer
        </button>
      </div>
    </>
  );
}

/**
 * Sur la fiche : « Où est ce flacon ? ». Le bouton rapide « Je l'ai avec moi » d'abord (il me suit, je le propose
 * partout), puis les deux endroits où il peut être resté. Toucher le choix en cours l'efface : le flacon redevient
 * proposable partout.
 */
export function OuEstCeFlacon({ parfum }: { parfum: Parfum }) {
  const vue = usePerso();
  const ville = useVilleCourante();
  const ici = endroitDe(vue, ville);
  const lieu = vue.flacons[parfum.id];
  const choisir = (l: LieuFlacon) => situerFlacon(parfum.id, lieu === l ? null : l);
  const avecMoi = lieu === "avec_moi";
  const propose = estDisponible(lieu, ici);
  const reste = "presse inline-flex min-h-12 items-center justify-center rounded-full px-3 text-[14px] font-semibold transition-colors duration-200";

  return (
    <section className="mt-7" aria-label="Où est ce flacon ?">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="surtitre">Où est ce flacon ?</h2>
        <p className={`text-[13.5px] ${lieu ? `font-bold ${propose ? "text-accent-fort" : "text-mauvais"}` : "font-medium text-sourdine italic"}`}>
          {lieu ? majuscule(OU_EST_LE_FLACON[lieu]) : "pas encore dit"}
        </p>
      </div>
      <button
        type="button"
        aria-pressed={avecMoi}
        onClick={() => choisir("avec_moi")}
        className={`presse flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold transition-colors duration-200 ${
          avecMoi ? "bg-accent/16 text-accent-fort" : "bg-encre text-sur-encre"
        }`}
      >
        {avecMoi && <IcCoche taille={17} strokeWidth={2.4} />}
        Je l'ai avec moi
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Sinon, il est resté">
        {(["dubai", "france"] as const).map((l) => (
          <button key={l} type="button" aria-pressed={lieu === l} onClick={() => choisir(l)} className={`${reste} ${lieu === l ? "bg-surface-2 text-texte shadow-[inset_0_0_0_1.5px_var(--trait-fort)]" : "bg-surface text-texte-2"}`}>
            {lieu === l && <IcCoche taille={15} strokeWidth={2.4} className="mr-1.5" />}
            Resté {OU_EST_LE_FLACON[l]}
          </button>
        ))}
      </div>
      <p className="mt-2.5 text-[12px] leading-snug text-sourdine">
        {lieu === undefined
          ? "Tant que tu ne dis rien, je le propose partout."
          : avecMoi
            ? "Il te suit : je le propose où que tu sois. Touche de nouveau pour l'effacer."
            : propose
              ? `Tu es ${OU_JE_SUIS[ici]} (${ville.nom}) : je le propose.`
              : `Tu es ${OU_JE_SUIS[ici]} (${ville.nom}) : je ne le propose pas tant qu'il n'est pas avec toi.`}
      </p>
    </section>
  );
}

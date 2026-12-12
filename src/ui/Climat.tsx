/**
 * Mon ressenti du climat d'une ville. 25 °C à Dubaï ne se vivent pas comme 25 °C en France : on y est habitué
 * à la chaleur, et un parfum frais n'y devient juste que bien plus haut. Le réglage décale, pour cette ville,
 * les plages idéales des parfums et les bandes de « Mes goûts ». Il ne touche ni à la base ni aux effets
 * physiques de la chaleur sur un parfum.
 */
import { catalogue, parfumParId } from "../domaine/catalogue";
import { bandeDe, plageDuLieu } from "../domaine/reco";
import { nombre } from "../domaine/texte";
import { DECALAGE_MAX, DECALAGE_MIN, decalageDe, decalageDeDepart, oublierClimat, reglerClimat, usePerso } from "../etat/perso";
import { releves, type Ville } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Compteur } from "./Composants";
import { Feuille } from "./Feuille";

const BANDES = catalogue.regles_reco.bandes_temperature_c;
const SEUILS = catalogue.regles_reco.seuils;
/** La température qui sert de repère dans la phrase du réglage. */
const REPERE = 25;
/** Deux parfums pour voir l'effet : le plus estival de la collection, et un parfum de fraîcheur. */
const EXEMPLES = ["lv-afternoon-swim", "mfk-grand-soir"];

export function libelleDeBande(id: string): string {
  return (BANDES.find((b) => b.id === id) ?? BANDES[0]!).libelle;
}

/** Les limites d'une bande, dites en degrés du lieu. */
export function plageDeBande(id: string, decalage = 0): string {
  const b = BANDES.find((x) => x.id === id) ?? BANDES[0]!;
  if (b.min === undefined) return `moins de ${nombre(b.max! + decalage)} °C`;
  if (b.max === undefined) return `${nombre(b.min + decalage)} °C et plus`;
  return `de ${nombre(b.min + decalage)} à ${nombre(b.max + decalage)} °C`;
}

/** « 25 °C y comptent pour 17 °C », ou « le thermomètre, tel quel ». */
export function resumeDuClimat(decalage: number): string {
  return decalage === 0 ? "Le thermomètre, tel quel" : `${nombre(REPERE)} °C y comptent pour ${nombre(REPERE - decalage)} °C`;
}

export function ReglageClimat({ ville }: { ville: Ville }) {
  const perso = usePerso();
  const releve = useStock(releves)[ville.id];
  const d = decalageDe(perso, ville.id);
  const depart = decalageDeDepart(ville.id);
  const regleParMoi = ville.id in perso.climat;
  const ressenti = REPERE - d;
  const bandeDuJour = releve ? bandeDe(catalogue, releve.temperature - d) : null;
  const exemples = EXEMPLES.map(parfumParId).filter((p) => p !== undefined);

  return (
    <div>
      <p className="text-[14px] leading-snug text-texte-2">
        Le même thermomètre ne se vit pas pareil partout. Dis ce que {nombre(REPERE)} °C te font à {ville.nom} : les plages des parfums et tes goûts se
        décalent d'autant, pour cette ville seulement.
      </p>

      <div className="mt-5 rounded-[24px] bg-surface p-4">
        <p className="text-center text-[13.5px] font-semibold text-texte-2">
          {nombre(REPERE)} °C à {ville.nom} me font l'effet de
        </p>
        <div className="mt-3">
          <Compteur
            valeur={ressenti}
            min={REPERE - DECALAGE_MAX}
            max={REPERE - DECALAGE_MIN}
            onChange={(v) => reglerClimat(ville.id, REPERE - v)}
            libelle={`Ce que ${REPERE} degrés me font à ${ville.nom}`}
          >
            {nombre(ressenti)} °C <span className="text-[15px] font-semibold text-accent-fort">· {libelleDeBande(bandeDe(catalogue, ressenti)).toLowerCase()}</span>
          </Compteur>
        </div>
        <p className="mt-3 text-center text-[12px] leading-snug text-sourdine">
          {d === 0
            ? "Aucun décalage : les fiches se lisent telles quelles, comme en climat tempéré."
            : d > 0
              ? `Habitué à la chaleur : ${nombre(d)} °C de décalage par rapport à un climat tempéré.`
              : `Plus sensible à la chaleur ici : ${nombre(-d)} °C de décalage par rapport à un climat tempéré.`}
        </p>
      </div>

      <p className="surtitre mt-6">Pour moi, à {ville.nom}</p>
      <ul className="mt-2 overflow-hidden rounded-[22px] bg-surface text-[14px]">
        {BANDES.map((b) => (
          <li key={b.id} className={`mx-4 flex items-baseline justify-between gap-3 border-b border-trait py-2.5 last:border-0 ${b.id === bandeDuJour ? "font-bold text-texte" : "text-texte-2"}`}>
            <span className="min-w-0">
              {b.libelle}
              {b.id === bandeDuJour && releve && (
                <span className="block text-[12px] font-semibold text-accent-fort">{nombre(Math.round(releve.temperature))} °C en ce moment</span>
              )}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">{plageDeBande(b.id, d)}</span>
          </li>
        ))}
      </ul>

      {exemples.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-1 text-[13px] leading-snug text-texte-2">
          {exemples.map((p) => {
            const { min, max } = p.usage.temperature_ideale_c;
            return (
              <li key={p.id}>
                <span className="font-bold text-texte">{p.nom}</span> : {plageDuLieu(min, max, d)}
                {d !== 0 && <span className="text-sourdine"> ({plageDuLieu(min, max, 0)} sur sa fiche)</span>}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-5 text-[12px] leading-snug text-sourdine">
        Ce qui tient au parfum lui-même ne bouge pas : l'effet de la forte chaleur (à partir de {nombre(SEUILS.chaleur_c)} °C) et du froid, le dosage et tes règles
        se lisent toujours sur le vrai thermomètre.
      </p>
      <p className="mt-2 text-[12px] leading-snug text-sourdine">
        {regleParMoi
          ? "Réglé par toi."
          : depart !== 0
            ? "Réglage de départ, tiré de ce que tu as dit : à ajuster si besoin."
            : "Pas encore réglé pour cette ville."}
      </p>
      {regleParMoi && d !== depart && (
        <button type="button" onClick={() => oublierClimat(ville.id)} className="presse mt-3 min-h-12 w-full rounded-full bg-surface text-[14px] font-bold text-texte-2">
          {depart === 0 ? "Enlever le décalage" : `Revenir au réglage de départ (${nombre(REPERE - depart)} °C)`}
        </button>
      )}
    </div>
  );
}

export function FeuilleClimat({ ville, onFermer }: { ville: Ville; onFermer: () => void }) {
  return (
    <Feuille titre={`Mon ressenti à ${ville.nom}`} onFermer={onFermer}>
      <ReglageClimat ville={ville} />
      <button type="button" onClick={onFermer} className="presse mt-5 min-h-14 w-full rounded-full bg-encre text-[15.5px] font-bold text-sur-encre">
        Terminé
      </button>
    </Feuille>
  );
}

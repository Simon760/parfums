/**
 * Ce que je saisis moi-même sur un parfum : mon appréciation, mon impression sur ma peau, mes règles.
 * Ces composants servent sur la fiche, dans le Journal et dans le parcours de premier lancement.
 */
import { useState, type CSSProperties } from "react";
import { catalogue } from "../domaine/catalogue";
import { APPRECIATIONS } from "../domaine/listes";
import { notesPeauDe } from "../domaine/notes";
import { conditionsEnClair, MALUS_PENALISER, questionDeLaRegle } from "../domaine/regles";
import type { Appreciation, Conditions, NiveauVent, Parfum, ReglePeau } from "../domaine/schema";
import { demiPoint, nombre } from "../domaine/texte";
import { enregistrerImpression, retirerImpression, usePerso } from "../etat/perso";
import { dateLocale } from "../etat/reglages";
import { Compteur, Segmente } from "./Composants";
import { Feuille } from "./Feuille";
import { IcCoeur, IcCroix } from "./Icones";
import { dateEnClair } from "./outils";

export function libelleAppreciation(n: Appreciation): string {
  return catalogue.echelles.appreciation[String(n) as "1" | "2" | "3" | "4" | "5"];
}

/** Mon appréciation, de 1 à 5, en un appui. Retoucher la note choisie la retire. */
export function ChoixAppreciation({
  valeur,
  onChange,
  grand = false,
}: {
  valeur: Appreciation | null;
  onChange: (n: Appreciation) => void;
  grand?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Mon appréciation, de 1 à 5" className="grid grid-cols-5 gap-1.5">
      {APPRECIATIONS.map((n) => {
        const choisi = valeur === n;
        const rempli = valeur !== null && n <= valeur;
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={choisi}
            aria-label={`${n} sur 5 : ${libelleAppreciation(n)}`}
            onClick={() => onChange(n)}
            className={`presse inline-flex items-center justify-center rounded-full font-bold tabular-nums transition-colors duration-200 ${
              grand ? "min-h-14 text-[19px]" : "min-h-11 text-[16px]"
            } ${choisi ? "bg-encre text-sur-encre" : rempli ? "bg-accent/16 text-accent-fort" : "bg-surface-2 text-texte-2"}`}
          >
            {n === 5 ? <IcCoeur plein={rempli} taille={grand ? 21 : 18} /> : n}
          </button>
        );
      })}
    </div>
  );
}

// ——— Mon impression sur ma peau ———

const CRITERES = [
  {
    cle: "tenue",
    libelle: "Tenue",
    question: "Combien de temps je le sens.",
    aide: "6 = 4 à 5 h ; 7 = 6 à 8 h ; 8,5 = 8 à 10 h ; 9 et plus = 12 h et plus.",
  },
  {
    cle: "projection",
    libelle: "Projection",
    question: "À quelle distance on le sent autour de moi, les premières heures.",
    aide: "5 = collé à la peau ; 6,5 = à un bras ; 8 = dans la pièce.",
  },
  {
    cle: "sillage",
    libelle: "Sillage",
    question: "La trace que je laisse en passant.",
    aide: "5 = aucune ; 6,5 = légère ; 8 = nette ; 9,5 = énorme.",
  },
] as const;

function NoteCurseur({
  libelle,
  question,
  aide,
  valeur,
  onChange,
}: {
  libelle: string;
  question: string;
  aide: string;
  valeur: number | null;
  onChange: (v: number | null) => void;
}) {
  return (
    <div className="mt-7">
      <div className="flex items-baseline justify-between gap-3">
        <p className="nom text-[20px]">{libelle}</p>
        <p className="text-[16px] font-bold tabular-nums">
          {valeur === null ? (
            <span className="text-[14px] font-medium text-sourdine italic">pas noté</span>
          ) : (
            <>
              {demiPoint(valeur)} <span className="text-[13px] font-medium text-sourdine">/ 10</span>
            </>
          )}
        </p>
      </div>
      <p className="mt-1 text-[13px] leading-snug text-texte-2">{question}</p>
      <input
        type="range"
        aria-label={`${libelle}, sur 10`}
        min={0}
        max={10}
        step={0.5}
        value={valeur ?? 5}
        onPointerDown={(e) => {
          // Un réglage vide se note dès le premier appui, même sans déplacer le curseur.
          if (valeur === null) onChange(Number(e.currentTarget.value));
        }}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`curseur mt-3 ${valeur === null ? "opacity-45" : ""}`}
        style={{ "--part": `${valeur === null ? 0 : valeur * 10}%` } as CSSProperties}
      />
      <div className="mt-1.5 flex items-start justify-between gap-4">
        <p className="text-[12px] leading-snug text-sourdine">{aide}</p>
        {valeur !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="-my-2 min-h-11 shrink-0 text-[12.5px] font-semibold text-sourdine underline decoration-trait-fort underline-offset-4"
          >
            Effacer
          </button>
        )}
      </div>
    </div>
  );
}

/** Le jour auquel une impression se rapporte : celui du port dans le Journal, sinon aujourd'hui. */
export interface JourImpression {
  /** AAAA-MM-JJ ; aujourd'hui par défaut. */
  date?: string;
  ville: string | null;
  temperature: number | null;
}

/**
 * « Mon impression » : trois notes sur 10 par demi-point, chacune facultative, et un champ libre.
 * Une fiche par parfum et par jour : rouvrir la feuille le même jour corrige l'impression du jour.
 */
export function FeuilleImpression({ parfum, jour, rappel, onFermer }: { parfum: Parfum; jour: JourImpression; /** Pourquoi la feuille s'ouvre, quand ce n'est pas moi qui l'ai demandée. */ rappel?: string; onFermer: () => void }) {
  const vue = usePerso();
  const date = jour.date ?? dateLocale();
  const duJour = vue.impressions[parfum.id]?.find((f) => f.noteeLe === date) ?? null;
  // On repart de mes notes actuelles : je ne corrige que ce qui a changé.
  const depart = duJour ?? notesPeauDe(parfum, vue.notes[parfum.id]);
  const [notes, setNotes] = useState({ tenue: depart?.tenue ?? null, projection: depart?.projection ?? null, sillage: depart?.sillage ?? null });
  const [commentaire, setCommentaire] = useState(duJour?.commentaire ?? "");

  const enregistrer = () => {
    const fiche = enregistrerImpression(parfum.id, { ...notes, commentaire }, { date, ville: jour.ville, temperature: jour.temperature });
    if (!fiche && duJour) retirerImpression(duJour.id);
    onFermer();
  };
  const contexte = [dateEnClair(date), jour.ville, jour.temperature !== null && `${nombre(Math.round(jour.temperature))} °C`].filter(Boolean).join(" · ");

  return (
    <Feuille titre="Mon impression" onFermer={onFermer}>
      <p className="text-[13.5px] leading-snug text-texte-2">
        <span className="font-bold text-texte">{parfum.nom}</span>, sur ma peau. Chaque note peut rester vide.
      </p>
      <p className="mt-1.5 text-[12.5px] text-sourdine">{contexte}</p>
      {rappel && <p className="mt-4 rounded-2xl bg-accent/12 px-3.5 py-3 text-[13px] leading-snug text-accent-fort">{rappel}</p>}

      {CRITERES.map((c) => (
        <NoteCurseur key={c.cle} libelle={c.libelle} question={c.question} aide={c.aide} valeur={notes[c.cle]} onChange={(v) => setNotes((n) => ({ ...n, [c.cle]: v }))} />
      ))}

      {parfum.perso.retour_peau.length > 0 && (
        <div className="mt-8">
          <p className="surtitre">Ce que j'en ai déjà dit</p>
          <ul className="mt-2.5 grid grid-cols-1 gap-2">
            {parfum.perso.retour_peau.map((r) => (
              <li key={r} className="citation text-[14.5px] text-texte-2">
                « {r} »
              </li>
            ))}
          </ul>
        </div>
      )}

      <label className="mt-7 block">
        <span className="nom block text-[20px]">Ce que ça donne sur moi</span>
        <textarea
          value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)}
          rows={3}
          placeholder="En quelques mots, si tu veux."
          className="mt-3 block w-full resize-none rounded-[22px] bg-surface p-4 text-[16px] leading-snug outline-none placeholder:text-sourdine"
        />
      </label>

      <div className="pied-feuille -mx-5 mt-6 bg-haut px-5 pt-3">
        <button type="button" onClick={enregistrer} className="presse min-h-14 w-full rounded-full bg-encre text-[15.5px] font-bold text-sur-encre">
          Enregistrer
        </button>
      </div>
    </Feuille>
  );
}

// ——— Mes règles ———

type ModeTemperature = "libre" | "max" | "min";
type ModeLieu = "partout" | "dehors" | "dedans";
type ModeVent = "libre" | Exclude<NiveauVent, "calme">;

/** Les réglages des conditions d'une règle : lieu, température, vent. Les autres conditions se retirent d'un appui. */
function Conditionneur({ si, onChange, temperatureParDefaut }: { si: Conditions; onChange: (si: Conditions) => void; temperatureParDefaut: number }) {
  const sans = (cles: (keyof Conditions)[]): Conditions => {
    const copie = { ...si };
    for (const c of cles) delete copie[c];
    return copie;
  };
  const modeT: ModeTemperature = si.temperature_max_c !== undefined ? "max" : si.temperature_min_c !== undefined ? "min" : "libre";
  const t = si.temperature_max_c ?? si.temperature_min_c ?? temperatureParDefaut;
  const poserT = (mode: ModeTemperature, valeur: number) => {
    const base = sans(["temperature_min_c", "temperature_max_c"]);
    onChange(mode === "libre" ? base : mode === "max" ? { ...base, temperature_max_c: valeur } : { ...base, temperature_min_c: valeur });
  };
  const autres: { cle: keyof Conditions; texte: string }[] = [];
  if (si.humidite_min_pct !== undefined) autres.push({ cle: "humidite_min_pct", texte: conditionsEnClair({ humidite_min_pct: si.humidite_min_pct }) });
  if (si.moment?.length) autres.push({ cle: "moment", texte: conditionsEnClair({ moment: si.moment }) });
  if (si.occasion?.length) autres.push({ cle: "occasion", texte: conditionsEnClair({ occasion: si.occasion }) });

  return (
    <div className="grid grid-cols-1 gap-5">
      <div>
        <p className="surtitre mb-2.5">Où</p>
        <Segmente<ModeLieu>
          libelle="Lieu"
          valeur={si.dehors === true ? "dehors" : si.dehors === false ? "dedans" : "partout"}
          onChange={(v) => onChange(v === "partout" ? sans(["dehors"]) : { ...si, dehors: v === "dehors" })}
          options={[
            { valeur: "partout", libelle: "Partout" },
            { valeur: "dehors", libelle: "Dehors" },
            { valeur: "dedans", libelle: "Dedans" },
          ]}
        />
      </div>
      <div>
        <p className="surtitre mb-2.5">Température dehors</p>
        <Segmente<ModeTemperature>
          libelle="Température"
          valeur={modeT}
          onChange={(v) => poserT(v, t)}
          options={[
            { valeur: "libre", libelle: "Peu importe" },
            { valeur: "max", libelle: "Jusqu'à" },
            { valeur: "min", libelle: "À partir de" },
          ]}
        />
        {modeT !== "libre" && (
          <div className="mt-3">
            <Compteur valeur={t} min={-10} max={46} onChange={(v) => poserT(modeT, v)} libelle="Température de la règle">
              {nombre(t)} °C
            </Compteur>
          </div>
        )}
      </div>
      <div>
        <p className="surtitre mb-2.5">Vent, au moins</p>
        <Segmente<ModeVent>
          libelle="Vent"
          valeur={si.vent_min ?? "libre"}
          onChange={(v) => onChange(v === "libre" ? sans(["vent_min"]) : { ...si, vent_min: v })}
          options={[
            { valeur: "libre", libelle: "Peu importe" },
            { valeur: "sensible", libelle: "Un peu" },
            { valeur: "fort", libelle: "Beaucoup" },
          ]}
        />
      </div>
      {autres.length > 0 && (
        <div>
          <p className="surtitre mb-2.5">Et aussi</p>
          <ul className="flex flex-wrap gap-2">
            {autres.map((a) => (
              <li key={a.cle}>
                <button
                  type="button"
                  onClick={() => onChange(sans([a.cle]))}
                  aria-label={`Retirer la condition : ${a.texte}`}
                  className="presse inline-flex min-h-11 items-center gap-2 rounded-full bg-surface pr-3 pl-4 text-[13.5px] font-semibold text-texte-2"
                >
                  {a.texte}
                  <IcCroix taille={14} className="text-sourdine" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const CHAMP = "mt-2.5 block w-full rounded-[22px] bg-surface p-4 text-[16px] leading-snug outline-none placeholder:text-sourdine";

/**
 * Une règle peau, proposée après un retour du Journal ou ouverte depuis « Mes règles ».
 * Rien n'est créé tant que je n'ai pas répondu oui : fermer la feuille ou répondre « Non » ne laisse aucune trace.
 */
export function FeuilleRegle({
  parfum,
  titre,
  intro,
  depart,
  mode,
  temperatureDuJour,
  onValider,
  onSupprimer,
  onFermer,
}: {
  parfum: Parfum;
  titre: string;
  intro?: string;
  depart: ReglePeau;
  /** « proposition » : l'app propose, je réponds oui ou non. « edition » : je règle moi-même l'effet. */
  mode: "proposition" | "edition";
  temperatureDuJour: number | null;
  onValider: (regle: ReglePeau) => void;
  onSupprimer?: () => void;
  onFermer: () => void;
}) {
  const [si, setSi] = useState<Conditions>(depart.si);
  const [effet, setEffet] = useState<ReglePeau["effet"]>(depart.effet);
  const [points, setPoints] = useState(depart.effet === "malus" ? depart.points : MALUS_PENALISER);
  const [dosage, setDosage] = useState(depart.effet === "dosage" ? depart.dosage : "");
  const [raison, setRaison] = useState(depart.raison);

  const texteRaison = raison.trim();
  const complet = texteRaison !== "" && (effet !== "dosage" || dosage.trim() !== "");
  const composer = (e: ReglePeau["effet"]): ReglePeau =>
    e === "ecarter"
      ? { si, effet: "ecarter", raison: texteRaison }
      : e === "malus"
        ? { si, effet: "malus", points, raison: texteRaison }
        : { si, effet: "dosage", dosage: dosage.trim(), raison: texteRaison };
  const valider = (e: ReglePeau["effet"]) => {
    if (!complet) return;
    onValider(composer(e));
    onFermer();
  };
  // En proposition, l'effet reste celui que l'app propose : écarter, doser, ou (« on ne me sentait pas ») pénaliser.
  const question = questionDeLaRegle(effet, si, dosage.trim() || undefined, points);
  // Proposée par l'app, la règle est une question ; réglée par moi, c'est une phrase.
  const phrase = mode === "edition" ? question.replace(/ \?$/, ".") : question;
  const principal = "presse min-h-14 w-full rounded-full bg-encre px-5 text-[15px] font-bold text-sur-encre disabled:opacity-40";
  const secondaire = "presse min-h-[52px] w-full rounded-full bg-surface-2 px-5 text-[14.5px] font-bold disabled:opacity-40";

  return (
    <Feuille titre={titre} onFermer={onFermer}>
      <p className="text-[13.5px] leading-snug text-texte-2">
        <span className="font-bold text-texte">{parfum.nom}.</span> {intro}
      </p>
      <p className="nom mt-4 rounded-[22px] bg-linear-to-br from-accent/20 to-accent/5 p-4 text-[18px] leading-snug shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_30%,transparent)]">
        {phrase}
      </p>

      {mode === "edition" && (
        <div className="mt-6">
          <p className="surtitre mb-2.5">Effet</p>
          <Segmente<ReglePeau["effet"]>
            libelle="Effet de la règle"
            valeur={effet}
            onChange={setEffet}
            options={[
              { valeur: "ecarter", libelle: "L'écarter" },
              { valeur: "malus", libelle: "Le pénaliser" },
              { valeur: "dosage", libelle: "Le doser" },
            ]}
          />
          {effet === "malus" && (
            <div className="mt-3">
              <Compteur valeur={points} min={-40} max={-5} pas={5} onChange={setPoints} libelle="Points retirés">
                {nombre(points)} points
              </Compteur>
            </div>
          )}
        </div>
      )}
      {effet === "dosage" && (
        <label className="mt-6 block">
          <span className="surtitre">Dosage dans ces conditions</span>
          <input value={dosage} onChange={(e) => setDosage(e.target.value)} placeholder="1 spray" className={CHAMP.replace("rounded-[22px]", "rounded-full px-5")} />
        </label>
      )}

      <div className="mt-6">
        <Conditionneur si={si} onChange={setSi} temperatureParDefaut={temperatureDuJour !== null ? Math.round(temperatureDuJour) : 24} />
      </div>

      <label className="mt-6 block">
        <span className="surtitre">Raison affichée</span>
        <textarea value={raison} onChange={(e) => setRaison(e.target.value)} rows={2} placeholder="Ce que j'ai constaté sur ma peau." className={`${CHAMP} resize-none`} />
      </label>

      {/* Le oui en grand ; les deux autres réponses côte à côte, pour laisser voir les conditions. */}
      <div className="pied-feuille -mx-5 mt-6 grid grid-cols-2 gap-2 bg-haut px-5 pt-3">
        {mode === "proposition" ? (
          depart.effet === "dosage" ? (
            <>
              <button type="button" disabled={!complet} onClick={() => valider("dosage")} className={`${principal} col-span-2`}>
                Oui, doser moins
              </button>
              <button type="button" onClick={onFermer} className={`${secondaire} col-span-2`}>
                Non
              </button>
            </>
          ) : depart.effet === "malus" ? (
            <>
              <button type="button" disabled={!complet} onClick={() => valider("malus")} className={`${principal} col-span-2`}>
                Oui, le pénaliser
              </button>
              <button type="button" disabled={!complet} onClick={() => valider("ecarter")} className={`${secondaire} px-3! text-[13px]! leading-tight`}>
                Plutôt l'écarter
                <span className="block text-[11.5px] font-medium text-sourdine">Il ne sera plus proposé</span>
              </button>
              <button type="button" onClick={onFermer} className={secondaire}>
                Non
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={!complet} onClick={() => valider("ecarter")} className={`${principal} col-span-2`}>
                Oui, l'écarter
              </button>
              <button type="button" disabled={!complet} onClick={() => valider("malus")} className={`${secondaire} px-3! text-[13px]! leading-tight`}>
                Seulement le pénaliser
                <span className="block text-[11.5px] font-medium text-sourdine">{nombre(MALUS_PENALISER)} points</span>
              </button>
              <button type="button" onClick={onFermer} className={secondaire}>
                Non
              </button>
            </>
          )
        ) : (
          <>
            <button type="button" disabled={!complet} onClick={() => valider(effet)} className={`${principal} col-span-2`}>
              Enregistrer la règle
            </button>
            {onSupprimer && (
              <button
                type="button"
                onClick={() => {
                  onSupprimer();
                  onFermer();
                }}
                className="presse col-span-2 min-h-12 w-full rounded-full text-[14.5px] font-bold text-mauvais"
              >
                Supprimer cette règle
              </button>
            )}
          </>
        )}
      </div>
    </Feuille>
  );
}

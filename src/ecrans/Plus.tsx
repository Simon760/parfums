import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { catalogue } from "../domaine/catalogue";
import { LIBELLE_ETRE_SENTI } from "../domaine/texte";
import { journal } from "../etat/journal";
import { endroitDe, usePerso } from "../etat/perso";
import { photosPerso } from "../etat/photos";
import { dateLocale, theme } from "../etat/reglages";
import { dernierExport, exporter, importer, type BilanImport } from "../etat/sauvegarde";
import { useStock } from "../etat/stock";
import { nuage, seConnecter, seDeconnecter, synchroLe } from "../nuage/nuage";
import { Lien } from "../routeur";
import { aUnePhoto } from "../ui/Flacon";
import { FeuilleFlacons, resumeDesFlacons, useVilleCourante } from "../ui/Flacons";
import { Segmente, Titre } from "../ui/Composants";
import { IcDroite, IcLune, IcSoleil } from "../ui/Icones";
import { dateEnClair, quand, useEnLigne } from "../ui/outils";

const A_VENIR = [
  "Wishlist et manques de la collection",
  "Test de doublon avant achat",
  "Dupes : les originaux à acheter",
  "Valise de voyage",
  "Calendrier des saisons",
];

export function Plus() {
  const t = useStock(theme);
  const mesPhotos = useStock(photosPerso);
  const meta = catalogue.meta;
  const avecPhoto = catalogue.parfums.filter((p) => mesPhotos[p.id] || aUnePhoto(p)).length;
  const perso = usePerso();
  const { gouts } = perso;
  const ville = useVilleCourante();
  const [feuilleFlacons, setFeuilleFlacons] = useState(false);
  return (
    <>
      <Titre sur="Réglages et base">Plus</Titre>
      <div className="px-5">
        <Bloc titre="Apparence">
          <div className="p-2">
            <Segmente
              libelle="Thème"
              valeur={t}
              onChange={(v) => theme.ecrire(v)}
              options={[
                {
                  valeur: "sombre",
                  libelle: (
                    <>
                      <IcLune taille={16} /> Sombre
                    </>
                  ),
                },
                {
                  valeur: "clair",
                  libelle: (
                    <>
                      <IcSoleil taille={16} /> Clair
                    </>
                  ),
                },
              ]}
            />
          </div>
        </Bloc>

        <Bloc titre="Que porter ?">
          <Lien vers="/plus/gouts" className="presse flex min-h-[64px] items-center gap-3 px-[18px] py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold">Mes goûts</span>
              <span className={`mt-0.5 block text-[12.5px] leading-snug ${gouts?.valideLe ? "text-sourdine" : "text-accent-fort"}`}>
                {gouts?.valideLe ? `Grille validée le ${dateEnClair(gouts.valideLe)}` : "Grille de départ, à valider"}
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-sourdine">
                Être senti : {LIBELLE_ETRE_SENTI[gouts?.etreSenti ?? catalogue.preferences.etre_senti.niveau].toLowerCase()}
              </span>
            </span>
            <IcDroite taille={16} className="shrink-0 text-sourdine" />
          </Lien>
          <button type="button" onClick={() => setFeuilleFlacons(true)} className="presse flex min-h-[64px] w-full items-center gap-3 border-t border-trait px-[18px] py-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold">Mes flacons ici</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-sourdine">{resumeDesFlacons(perso, endroitDe(perso, ville))}</span>
            </span>
            <IcDroite taille={16} className="shrink-0 text-sourdine" />
          </button>
        </Bloc>
        {feuilleFlacons && <FeuilleFlacons ville={ville} onFermer={() => setFeuilleFlacons(false)} />}
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
          Le poids de la projection (« être senti »), ce que tu as envie de porter selon la température (huit familles, cinq bandes, trois ajustements de
          contexte), ton ressenti du climat de chaque ville, et les flacons que tu as là où tu es : je ne propose que ceux-là.
        </p>

        <Synchronisation />

        <MesDonnees />

        <Bloc titre="La base">
          <dl>
            <Rang terme="Version">{meta.version}</Rang>
            <Rang terme="Mise à jour">{dateEnClair(meta.date)}</Rang>
            <Rang terme="Parfums">{meta.nombre_de_parfums}</Rang>
            <Rang terme="Layerings">{catalogue.layerings.combos.length}</Rang>
            <Rang terme="Flacons avec photo">
              {avecPhoto} sur {catalogue.parfums.length}
            </Rang>
          </dl>
        </Bloc>
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
          Un flacon sans photo s'affiche dessiné. Pour mettre la tienne : ouvre sa fiche, puis touche l'appareil photo en haut à
          droite.
        </p>

        <Bloc titre="Méthode">
          <ul className="grid grid-cols-1 gap-3 p-[18px] text-[13.5px] leading-snug text-texte-2">
            {meta.methode.map((m) => (
              <li key={m} className="flex gap-2.5">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                {m}
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="À venir">
          <ul>
            {A_VENIR.map((x) => (
              <li key={x} className="mx-[18px] border-b border-trait py-3.5 text-[14.5px] text-texte-2 last:border-0">
                {x}
              </li>
            ))}
          </ul>
        </Bloc>

        <p className="mt-9 text-center text-[12px] leading-snug text-sourdine">
          Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.
        </p>
      </div>
    </>
  );
}

/**
 * Export et import de mes données personnelles : journal, appréciations, impressions, règles, goûts, villes.
 * L'import ne supprime jamais rien : il ajoute ce qui manque, et garde la version la plus récente de chaque fiche.
 */
function MesDonnees() {
  const entrees = useStock(journal);
  const vue = usePerso();
  const le = useStock(dernierExport);
  const champ = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ texte: string; erreur?: boolean } | null>(null);
  const [lien, setLien] = useState<{ url: string; nom: string } | null>(null);

  const compte = (liste: Record<string, unknown[]>) => Object.values(liste).reduce((n, x) => n + x.length, 0);

  const exporterTout = async () => {
    const nom = `olfactotheque-donnees-${dateLocale()}.json`;
    const fichier = new File([JSON.stringify(exporter(), null, 2)], nom, { type: "application/json" });
    setMessage(null);
    // Sur iPhone, la feuille de partage est le moyen sûr d'enregistrer un fichier ; ailleurs, un téléchargement.
    try {
      if (navigator.canShare?.({ files: [fichier] })) {
        await navigator.share({ files: [fichier], title: "Mes données Olfactothèque" });
        setMessage({ texte: "Export prêt : enregistre le fichier où tu veux." });
        return;
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
    if (lien) URL.revokeObjectURL(lien.url);
    const url = URL.createObjectURL(fichier);
    setLien({ url, nom });
    const a = document.createElement("a");
    a.href = url;
    a.download = nom;
    a.click();
    setMessage({ texte: "Export téléchargé." });
  };

  const importerFichier = async (fichier: File | undefined) => {
    if (!fichier) return;
    let bilan: BilanImport | null = null;
    try {
      bilan = importer(JSON.parse(await fichier.text()));
    } catch {
      bilan = null;
    }
    if (champ.current) champ.current.value = "";
    if (!bilan) {
      setMessage({ texte: "Ce fichier n'est pas un export de l'Olfactothèque. Rien n'a été modifié.", erreur: true });
      return;
    }
    const ajouts = [
      bilan.ports > 0 && `${bilan.ports} port${bilan.ports > 1 ? "s" : ""} du journal`,
      bilan.fiches > 0 && `${bilan.fiches} note${bilan.fiches > 1 ? "s" : ""}, règle${bilan.fiches > 1 ? "s" : ""} ou réglage${bilan.fiches > 1 ? "s" : ""}`,
      bilan.villes > 0 && `${bilan.villes} ville${bilan.villes > 1 ? "s" : ""}`,
    ].filter(Boolean);
    setMessage({ texte: ajouts.length ? `Import terminé : ${ajouts.join(", ")} repris du fichier. Rien n'a été supprimé.` : "Import terminé : tout était déjà sur cet appareil." });
  };

  return (
    <>
      <Bloc titre="Mes données">
        <dl>
          <Rang terme="Ports dans le journal">{entrees.length}</Rang>
          <Rang terme="Appréciations">{Object.keys(vue.appreciation).length}</Rang>
          <Rang terme="Impressions sur ma peau">{compte(vue.impressions)}</Rang>
          <Rang terme="Règles acceptées">{compte(vue.regles)}</Rang>
          <Rang terme="Dernier export">{le ? quand(le) : "jamais"}</Rang>
        </dl>
        <div className="grid grid-cols-1 gap-2.5 p-3 pt-1">
          <button type="button" onClick={() => void exporterTout()} className="presse min-h-[52px] rounded-full bg-encre text-[14.5px] font-bold text-sur-encre">
            Exporter mes données
          </button>
          <button type="button" onClick={() => champ.current?.click()} className="presse min-h-[52px] rounded-full bg-surface-2 text-[14.5px] font-bold">
            Importer un fichier
          </button>
          <input
            ref={champ}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(ev) => void importerFichier(ev.target.files?.[0])}
          />
          {message && (
            <p role="status" className={`px-2 text-[13.5px] leading-snug font-semibold ${message.erreur ? "text-mauvais" : "text-bon"}`}>
              {message.texte}
              {lien && !message.erreur && (
                <>
                  {" "}
                  <a href={lien.url} download={lien.nom} className="underline underline-offset-4">
                    Télécharger à nouveau
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      </Bloc>
      <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
        Un seul fichier : journal, appréciations, impressions, règles, ressenti du climat et goûts. Il redit aussi tes règles et tes notes avec les champs de la base, pour
        demander leur intégration. Les photos des flacons n'y sont pas. Importer n'efface jamais rien.
      </p>
    </>
  );
}

/** Connexion à la base en ligne : le journal, mes données personnelles et les réglages y sont recopiés et suivis d'un appareil à l'autre. */
function Synchronisation() {
  const n = useStock(nuage);
  const le = useStock(synchroLe);
  const enLigne = useEnLigne();
  const [courriel, setCourriel] = useState("");
  const [motDePasse, setMotDePasse] = useState("");

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    if (courriel.trim() && motDePasse) void seConnecter(courriel, motDePasse).then(() => setMotDePasse(""));
  };

  const champ = "min-h-[52px] w-full rounded-full bg-surface-2 px-5 text-[16px] outline-none placeholder:text-sourdine";

  return (
    <>
      <Bloc titre="Synchronisation">
        {n.etat === "absent" && (
          <p className="p-[18px] text-[14px] leading-snug text-texte-2">Pas encore reliée à la base en ligne. Ton journal, tes notes et tes réglages restent sur cet appareil.</p>
        )}

        {n.etat === "demarrage" && <p className="p-[18px] text-[14px] text-sourdine">Vérification…</p>}

        {n.etat === "deconnecte" && (
          <form onSubmit={envoyer} className="grid gap-2.5 p-3">
            <input
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={courriel}
              onChange={(e) => setCourriel(e.target.value)}
              placeholder="E-mail"
              aria-label="E-mail"
              className={champ}
            />
            <input
              type="password"
              autoComplete="current-password"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              placeholder="Mot de passe"
              aria-label="Mot de passe"
              className={champ}
            />
            {n.erreur && (
              <p role="alert" className="px-2 text-[13.5px] leading-snug font-semibold text-mauvais">
                {n.erreur}
              </p>
            )}
            <button type="submit" disabled={n.enCours} className="presse min-h-[52px] rounded-full bg-encre text-[14.5px] font-bold text-sur-encre disabled:opacity-50">
              {n.enCours ? "Connexion…" : "Se connecter"}
            </button>
          </form>
        )}

        {n.etat === "connecte" && (
          <>
            <dl>
              <Rang terme="Compte">
                <span className="break-all">{n.courriel ?? "connecté"}</span>
              </Rang>
              <Rang terme="Dernière synchronisation">{le ? quand(le) : "en attente"}</Rang>
            </dl>
            {n.erreur && (
              <p role="alert" className="mx-[18px] pb-3 text-[13.5px] leading-snug font-semibold text-mauvais">
                {n.erreur}
              </p>
            )}
            <div className="p-3 pt-1">
              <button type="button" onClick={() => void seDeconnecter()} className="presse min-h-[52px] w-full rounded-full bg-surface-2 text-[14.5px] font-bold">
                Se déconnecter
              </button>
            </div>
          </>
        )}
      </Bloc>
      {n.etat === "deconnecte" && (
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
          Une fois connecté, ton journal, tes appréciations, tes impressions, tes règles, tes goûts et tes réglages sont enregistrés en ligne et suivis sur tes
          appareils. Sans connexion, tout reste sur ce téléphone.
        </p>
      )}
      {n.etat === "connecte" && (
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
          {enLigne
            ? "Ton journal, tes notes, tes règles, tes goûts et tes réglages sont enregistrés en ligne. Te déconnecter ne supprime rien sur ce téléphone."
            : "Hors ligne : tes changements sont gardés ici et partiront au retour du réseau."}
        </p>
      )}
    </>
  );
}

function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="surtitre px-1">{titre}</h2>
      <div className="mt-3 overflow-hidden rounded-[26px] bg-surface">{children}</div>
    </section>
  );
}

function Rang({ terme, children }: { terme: string; children: ReactNode }) {
  return (
    <div className="mx-[18px] flex items-baseline justify-between gap-4 border-b border-trait py-3.5 last:border-0">
      <dt className="text-[14.5px] text-texte-2">{terme}</dt>
      <dd className="text-right text-[14.5px] font-bold tabular-nums">{children}</dd>
    </div>
  );
}

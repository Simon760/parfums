import { useState, type FormEvent, type ReactNode } from "react";
import { catalogue } from "../domaine/catalogue";
import { photosPerso } from "../etat/photos";
import { theme } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { nuage, seConnecter, seDeconnecter, synchroLe } from "../nuage/nuage";
import { aUnePhoto } from "../ui/Flacon";
import { Segmente, Titre } from "../ui/Composants";
import { IcLune, IcSoleil } from "../ui/Icones";
import { dateEnClair, quand, useEnLigne } from "../ui/outils";

const A_VENIR = [
  "Wishlist et manques de la collection",
  "Test de doublon avant achat",
  "Dupes : les originaux à acheter",
  "Valise de voyage",
  "Calendrier des saisons",
  "Export et import des données",
];

export function Plus() {
  const t = useStock(theme);
  const mesPhotos = useStock(photosPerso);
  const meta = catalogue.meta;
  const avecPhoto = catalogue.parfums.filter((p) => mesPhotos[p.id] || aUnePhoto(p)).length;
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

        <Synchronisation />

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

/** Connexion à la base en ligne : le journal et les réglages y sont recopiés et suivis d'un appareil à l'autre. */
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
          <p className="p-[18px] text-[14px] leading-snug text-texte-2">Pas encore reliée à la base en ligne. Ton journal et tes réglages restent sur cet appareil.</p>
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
          Une fois connecté, ton journal et tes réglages sont enregistrés en ligne et suivis sur tes appareils. Sans connexion, tout reste sur ce téléphone.
        </p>
      )}
      {n.etat === "connecte" && (
        <p className="mt-3 px-1 text-[12.5px] leading-snug text-sourdine">
          {enLigne
            ? "Ton journal et tes réglages sont enregistrés en ligne. Te déconnecter ne supprime rien sur ce téléphone."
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

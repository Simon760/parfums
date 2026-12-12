import type { ReactNode } from "react";
import { catalogue } from "../domaine/catalogue";
import { photosPerso } from "../etat/photos";
import { theme } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { aUnePhoto } from "../ui/Flacon";
import { Segmente, Titre } from "../ui/Composants";
import { IcLune, IcSoleil } from "../ui/Icones";
import { dateEnClair } from "../ui/outils";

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

import { catalogue } from "../domaine/catalogue";
import { theme } from "../etat/reglages";
import { useStock } from "../etat/stock";
import { Section, Segmente, Titre } from "../ui/Composants";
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
  const meta = catalogue.meta;
  return (
    <>
      <Titre>Plus</Titre>
      <div className="px-5">
        <Section titre="Apparence">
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
        </Section>

        <Section titre="La base">
          <dl className="grid grid-cols-1 gap-2 text-[14px]">
            <div className="flex justify-between gap-3">
              <dt className="text-sourdine">Version</dt>
              <dd className="font-medium">{meta.version}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-sourdine">Mise à jour</dt>
              <dd className="font-medium">{dateEnClair(meta.date)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-sourdine">Parfums</dt>
              <dd className="font-medium">{meta.nombre_de_parfums}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-sourdine">Layerings</dt>
              <dd className="font-medium">{catalogue.layerings.combos.length}</dd>
            </div>
          </dl>
          <h3 className="surtitre mt-5">Méthode</h3>
          <ul className="mt-2 grid grid-cols-1 gap-2 text-[13.5px] leading-snug text-texte-2">
            {meta.methode.map((m) => (
              <li key={m} className="flex gap-2">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                {m}
              </li>
            ))}
          </ul>
        </Section>

        <Section titre="À venir">
          <ul className="grid grid-cols-1 gap-2.5 text-[14px] text-texte-2">
            {A_VENIR.map((x) => (
              <li key={x} className="flex gap-2">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-trait" />
                {x}
              </li>
            ))}
          </ul>
        </Section>

        <p className="mt-8 text-center text-[12px] leading-snug text-sourdine">
          Usage strictement personnel. Les visuels des flacons appartiennent à leurs marques.
        </p>
      </div>
    </>
  );
}

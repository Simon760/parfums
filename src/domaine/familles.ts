/**
 * Les sept grandes familles de la direction visuelle (une couleur chacune) et le
 * rattachement de chaque parfum à l'une d'elles.
 *
 * Le champ `famille` du catalogue est trop fin pour ça : 35 valeurs pour 38 parfums.
 * Ce rattachement sert à la couleur, aux filtres et à la règle de diversité du moteur.
 * C'est une classification d'usage, pas un fait sourcé : `npm run valider` échoue
 * si un parfum du catalogue n'y figure pas.
 */
export const GROUPES = [
  { id: "frais", libelle: "Frais", couleur: "#5fc9c0" },
  { id: "boise", libelle: "Boisé", couleur: "#9bbb6c" },
  { id: "floral", libelle: "Floral", couleur: "#ee9bbb" },
  { id: "fruite", libelle: "Fruité", couleur: "#f57f62" },
  { id: "ambre", libelle: "Ambré", couleur: "#f0b24c" },
  { id: "gourmand", libelle: "Gourmand", couleur: "#ead9b1" },
  { id: "oud", libelle: "Oud", couleur: "#9a93e0" },
] as const;

export type GroupeId = (typeof GROUPES)[number]["id"];
export type Groupe = (typeof GROUPES)[number];

export const GROUPE_PAR_PARFUM: Record<string, GroupeId> = {
  "lv-afternoon-swim": "frais",
  "lv-pacific-chill": "frais",
  "lv-imagination": "frais",
  "heritage-berbere-fleurs-de-neroli": "frais",
  "ibraq-dor-tresor": "frais",
  "asaq-qurashi-blend-blue": "frais",
  "huile-white-musk": "frais",

  "ysl-myslf-edp": "boise",
  "essential-parfums-bois-imperial": "boise",
  "saff-maleali": "boise",
  "saff-solaris": "boise",
  "asaq-safari-extreme": "boise",

  "hm-silk-stone": "floral",
  "lv-attrape-reves": "floral",
  "xerjoff-purple-accento": "floral",
  "crivelli-musc-nurasana": "floral",

  "hsa-al-badr": "fruite",
  "xerjoff-erba-pura": "fruite",
  "tiziana-terenzi-kirke": "fruite",
  "saff-ostara": "fruite",

  "prada-paradigme-edp": "ambre",
  "mfk-grand-soir": "ambre",
  "lep-ambre-supermassive": "ambre",
  "ysl-babycat": "ambre",
  "saff-rae-nira": "ambre",
  "ojar-encens-cuivre": "ambre",
  "ibraq-mexican-tobacco": "ambre",
  "ibraq-elixir-de-bronze": "ambre",
  "reef-33": "ambre",
  "huile-amber-oud": "ambre",

  "matiere-premiere-vanilla-powder": "gourmand",
  "french-avenue-liquid-brun": "gourmand",

  "tom-ford-oud-voyager": "oud",
  "armani-prive-oud-royal": "oud",
  "reef-arab-abaya": "oud",
  "le-bonheur-kayan": "oud",
  "huile-oud-merauke": "oud",
  "huile-oud-al-haramain": "oud",
};

const PAR_ID = new Map<string, Groupe>(GROUPES.map((g) => [g.id, g]));
const NEUTRE: Groupe = GROUPES[1];

export function groupeDe(idParfum: string): Groupe {
  const g = GROUPE_PAR_PARFUM[idParfum];
  return (g && PAR_ID.get(g)) || NEUTRE;
}

/** Repérage du visuel principal dans le code d'une page produit. Sans réseau : testable. */

function decoder(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/gi, "/")
    .replace(/&#39;/g, "'")
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/");
}

function absolue(url: string, base: string): string | null {
  try {
    const u = new URL(decoder(url.trim()), base);
    if (u.protocol === "http:") u.protocol = "https:";
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Les images d'un nœud de données structurées (texte, liste, ou objet { url }). */
function imagesDe(noeud: unknown): string[] {
  if (typeof noeud === "string") return [noeud];
  if (Array.isArray(noeud)) return noeud.flatMap(imagesDe);
  if (noeud && typeof noeud === "object") {
    const o = noeud as Record<string, unknown>;
    return imagesDe(o.url ?? o.contentUrl ?? []);
  }
  return [];
}

function produits(noeud: unknown, trouves: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(noeud)) {
    for (const n of noeud) produits(n, trouves);
  } else if (noeud && typeof noeud === "object") {
    const o = noeud as Record<string, unknown>;
    const type = o["@type"];
    if (type === "Product" || type === "ProductGroup" || (Array.isArray(type) && type.includes("Product"))) trouves.push(o);
    for (const v of Object.values(o)) if (v && typeof v === "object") produits(v, trouves);
  }
  return trouves;
}

/** Les visuels candidats d'une page produit, du plus fiable au moins fiable. */
export function candidats(html: string, page: string): string[] {
  const trouves: string[] = [];

  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      for (const p of produits(JSON.parse(m[1]!.trim()))) trouves.push(...imagesDe(p.image));
    } catch {
      // Bloc de données structurées illisible : on passe aux balises de partage.
    }
  }

  for (const cle of ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]) {
    const balises = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${cle}["'][^>]*>`, "gi")) ?? [];
    for (const b of balises) {
      const contenu = b.match(/content=["']([^"']+)["']/i)?.[1];
      if (contenu) trouves.push(contenu);
    }
  }
  const lien = html.match(/<link[^>]+rel=["']image_src["'][^>]*>/i)?.[0].match(/href=["']([^"']+)["']/i)?.[1];
  if (lien) trouves.push(lien);

  const uniques = new Set<string>();
  for (const t of trouves) {
    const u = absolue(t, page);
    if (u) uniques.add(u);
  }
  return [...uniques];
}

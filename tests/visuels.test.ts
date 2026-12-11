import { describe, expect, it } from "vitest";
import { candidats } from "../scripts/visuels";

const PAGE = "https://boutique.example/products/flacon";

describe("repérage du visuel d'une page produit", () => {
  it("préfère l'image des données structurées du produit à la balise de partage", () => {
    const html = `
      <meta property="og:image" content="https://cdn.example/partage.jpg">
      <script type="application/ld+json">
        {"@context":"https://schema.org","@type":"Product","name":"Flacon","image":["https://cdn.example/flacon.jpg"]}
      </script>`;
    expect(candidats(html, PAGE)).toEqual(["https://cdn.example/flacon.jpg", "https://cdn.example/partage.jpg"]);
  });

  it("trouve le produit rangé dans un @graph et une image décrite par un objet", () => {
    const html = `<script type="application/ld+json">
      {"@graph":[{"@type":"WebPage"},{"@type":["Product","Thing"],"image":{"@type":"ImageObject","url":"/media/flacon.png"}}]}
    </script>`;
    expect(candidats(html, PAGE)).toEqual(["https://boutique.example/media/flacon.png"]);
  });

  it("lit la balise de partage quel que soit l'ordre des attributs, et décode l'adresse", () => {
    const html = `<meta content="//cdn.example/a.jpg?v=1&amp;width=1200" property="og:image">`;
    expect(candidats(html, PAGE)).toEqual(["https://cdn.example/a.jpg?v=1&width=1200"]);
  });

  it("ne garde que des adresses https, sans doublon", () => {
    const html = `
      <meta property="og:image" content="http://cdn.example/a.jpg">
      <meta name="twitter:image" content="https://cdn.example/a.jpg">
      <meta property="og:image" content="data:image/png;base64,AAAA">`;
    expect(candidats(html, PAGE)).toEqual(["https://cdn.example/a.jpg"]);
  });

  it("survit à des données structurées illisibles et à une page sans visuel", () => {
    expect(candidats(`<script type="application/ld+json">{ pas du json</script>`, PAGE)).toEqual([]);
    expect(candidats("<html><body>Accès refusé</body></html>", PAGE)).toEqual([]);
  });
});

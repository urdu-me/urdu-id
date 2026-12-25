import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Urdu ID — Ponto eletrônico",
    short_name: "Urdu ID",
    description:
      "Registro de ponto pelo celular com mapa facial vetorial (sem fotos), cerca virtual por GPS e horário oficial do servidor. Por Urdume — Ateliê de Software.",
    start_url: "/ponto",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "pt-BR",
    background_color: "#efece4",
    theme_color: "#141612",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

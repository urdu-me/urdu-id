import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SwRegister } from "@/components/sw-register";

/* Fontes oficiais da Urdume, servidas pela própria aplicação (woff2 latin, sem CDN em runtime). */
const syne = localFont({
  src: [
    { path: "./fonts/syne-700.woff2", weight: "700", style: "normal" },
    { path: "./fonts/syne-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-syne",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const spaceGrotesk = localFont({
  src: [
    { path: "./fonts/space-grotesk-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/space-grotesk-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/space-grotesk-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/space-grotesk-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-space-grotesk",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const spaceMono = localFont({
  src: [
    { path: "./fonts/space-mono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/space-mono-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-space-mono",
  display: "swap",
  fallback: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  title: {
    default: "Urdu ID — Ponto eletrônico com mapa facial vetorial",
    template: "%s · Urdu ID",
  },
  description:
    "Urdu ID: registro de ponto pelo celular com mapa facial vetorial (sem fotos), cerca virtual por GPS e horário oficial do servidor. Um produto da Urdume — Ateliê de Software.",
  applicationName: "Urdu ID",
  authors: [{ name: "Urdume — Ateliê de Software" }],
  creator: "Urdume — Ateliê de Software",
  publisher: "Urdume — Ateliê de Software",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Urdu ID",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/apple-touch-icon.png",
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#141612",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="pt-BR"
      data-scroll-behavior="smooth"
      className={`${syne.variable} ${spaceGrotesk.variable} ${spaceMono.variable}`}
    >
      <body className="min-h-dvh font-sans">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}

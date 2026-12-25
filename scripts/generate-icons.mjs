// Gera os ícones do PWA (PWA + favicon) a partir do símbolo do Urdu ID (U + ponto).
// Símbolo: U em sálvia #a3b86c e o ponto em terracota #d96b43 sobre a base de tinta #141612.
// Uso: node scripts/generate-icons.mjs
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Símbolo do Urdu ID (viewBox 0 0 64 64), o mesmo de src/components/logo.tsx. */
const MARK = `
  <path d="M16 15.5v19.5a16 16 0 0 0 32 0V15.5" fill="none" stroke="#a3b86c" stroke-width="11" stroke-linecap="round"/>
  <circle cx="32" cy="28.5" r="6.4" fill="#d96b43"/>`;

function svg({ rounded = true, size = 512, scale = 1 }) {
  const r = rounded ? 12 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${r}" fill="#141612"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${MARK}
  </g>
</svg>`;
}

const targets = [
  { file: "public/icons/icon-192.png", size: 192, rounded: true, scale: 1 },
  { file: "public/icons/icon-512.png", size: 512, rounded: true, scale: 1 },
  { file: "public/icons/icon-maskable-512.png", size: 512, rounded: false, scale: 0.78 },
  { file: "public/apple-touch-icon.png", size: 180, rounded: false, scale: 0.92 },
  { file: "src/app/icon.png", size: 64, rounded: true, scale: 1 },
];

for (const t of targets) {
  const out = join(root, t.file);
  mkdirSync(dirname(out), { recursive: true });
  const buf = Buffer.from(svg({ rounded: t.rounded, size: t.size, scale: t.scale }));
  await sharp(buf).png().toFile(out);
  console.log("gerado", t.file);
}

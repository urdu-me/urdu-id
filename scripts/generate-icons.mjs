// Gera os ícones do PWA (PWA + favicon) a partir do símbolo oficial da Urdume.
// Identidade Urdume: tinta #141612, trama em papel #efece4, urdidura em sálvia #a3b86c e o fio em terracota #d96b43.
// Uso: node scripts/generate-icons.mjs
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Símbolo oficial da Urdume (viewBox 0 0 64 64), o mesmo de src/components/logo.tsx. */
const MARK = `
  <g fill="#efece4">
    <rect x="8" y="8" width="48" height="10"/>
    <rect x="8" y="27" width="48" height="10"/>
    <rect x="8" y="46" width="48" height="10"/>
  </g>
  <g fill="#a3b86c">
    <rect x="8" y="8" width="10" height="19"/>
    <rect x="8" y="37" width="10" height="19"/>
    <rect x="27" y="18" width="10" height="28"/>
    <rect x="46" y="8" width="10" height="19"/>
    <rect x="46" y="37" width="10" height="19"/>
  </g>
  <path d="M53 32C58 32 60 26 59 18" fill="none" stroke="#d96b43" stroke-width="5" stroke-linecap="round"/>
  <circle cx="59" cy="13.4" r="3.4" fill="none" stroke="#d96b43" stroke-width="2.4"/>`;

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

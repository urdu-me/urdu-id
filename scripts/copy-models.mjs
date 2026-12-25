// Copia os modelos de reconhecimento facial para public/models.
// Assim o app não depende de CDN externo (funciona no Brasil e é mais seguro).
import { copyFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules", "@vladmandic", "face-api", "model");
const target = join(root, "public", "models");

const files = [
  "tiny_face_detector_model-weights_manifest.json",
  "tiny_face_detector_model.bin",
  "face_landmark_68_model-weights_manifest.json",
  "face_landmark_68_model.bin",
  "face_recognition_model-weights_manifest.json",
  "face_recognition_model.bin",
];

if (!existsSync(source)) {
  console.error("Pacote @vladmandic/face-api não encontrado. Rode `npm install` primeiro.");
  process.exit(1);
}

mkdirSync(target, { recursive: true });
let total = 0;
for (const file of files) {
  const from = join(source, file);
  if (!existsSync(from)) {
    console.error(`Modelo ausente: ${file}`);
    process.exit(1);
  }
  copyFileSync(from, join(target, file));
  total += statSync(from).size;
}
console.log(`Modelos copiados para public/models (${(total / 1024 / 1024).toFixed(1)} MB).`);

import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "fs";
import path from "path";

const rootDir = process.cwd();
const srcWasmDir = path.join(
  rootDir,
  "node_modules",
  "@mediapipe",
  "tasks-vision",
  "wasm"
);
const destWasmDir = path.join(rootDir, "public", "mediapipe", "wasm");
const destModelsDir = path.join(rootDir, "public", "mediapipe", "models");

const MODELS = [
  {
    fileName: "pose_landmarker_lite.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  },
  {
    fileName: "pose_landmarker_full.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  },
];

function syncWasmFiles() {
  if (!existsSync(srcWasmDir)) {
    console.warn(
      "[MediaPipe Sync] node_modules/@mediapipe/tasks-vision/wasm bulunamadı; kopyalama atlandı."
    );
    return;
  }

  mkdirSync(destWasmDir, { recursive: true });
  const files = readdirSync(srcWasmDir).filter(
    (name) => name.endsWith(".js") || name.endsWith(".wasm")
  );

  let copiedCount = 0;
  for (const name of files) {
    const srcPath = path.join(srcWasmDir, name);
    const destPath = path.join(destWasmDir, name);
    if (!existsSync(destPath) || statSync(srcPath).size !== statSync(destPath).size) {
      copyFileSync(srcPath, destPath);
      copiedCount += 1;
    }
  }
  console.log(
    `[MediaPipe Sync] WASM dosyaları hazır (${files.length} dosya kontrol edildi, ${copiedCount} güncellendi).`
  );
}

async function syncModelFiles() {
  mkdirSync(destModelsDir, { recursive: true });

  for (const model of MODELS) {
    const destPath = path.join(destModelsDir, model.fileName);
    if (existsSync(destPath) && statSync(destPath).size > 100_000) {
      console.log(
        `[MediaPipe Sync] Yerel model mevcut: ${model.fileName} (${statSync(destPath).size} bayt)`
      );
      continue;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      const res = await fetch(model.url, { signal: controller.signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length < 100_000) {
        throw new Error("İndirilen model dosyası beklenenden küçük.");
      }
      writeFileSync(destPath, buffer);
      console.log(
        `[MediaPipe Sync] Model indirildi: ${model.fileName} (${buffer.length} bayt)`
      );
    } catch (err) {
      console.warn(
        `[MediaPipe Sync] ${model.fileName} indirilemedi (çalışma zamanında CDN fallback kullanılacak): ${
          err instanceof Error ? err.message : "bilinmeyen hata"
        }`
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

async function main() {
  syncWasmFiles();
  await syncModelFiles();
}

main().catch((err) => {
  console.warn(
    "[MediaPipe Sync] Hazırlık uyarısı:",
    err instanceof Error ? err.message : "bilinmeyen hata"
  );
});

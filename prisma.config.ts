import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";

type LoadEnvProcess = NodeJS.Process & {
  loadEnvFile?: (filePath?: string) => void;
};

// Prisma config dosyası mevcut olduğunda .env.local öncelikli otomatik .env yüklemesini koru
const loadEnvFile = (process as LoadEnvProcess).loadEnvFile;
if (typeof loadEnvFile === "function") {
  for (const envFile of [".env.local", ".env"]) {
    const envPath = path.join(process.cwd(), envFile);
    if (fs.existsSync(envPath)) {
      try {
        loadEnvFile(envPath);
      } catch {
        // İsteğe bağlı ortam dosyası okunamazsa sessizce devam et
      }
    }
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
});

import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __mizanPrisma?: PrismaClient;
};

export function isPostgresConfigured(): boolean {
  if (process.env.MIZAN_FORCE_LOCAL_STORE === "1") {
    return false;
  }
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.__mizanPrisma) {
    globalForPrisma.__mizanPrisma = new PrismaClient({
      log:
        process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    });
  }
  return globalForPrisma.__mizanPrisma;
}

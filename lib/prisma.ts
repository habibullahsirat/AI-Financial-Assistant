import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getRequiredServerEnv } from "@/lib/env";

const globalForPrisma = globalThis as typeof globalThis & {
  fintrackPrisma?: PrismaClient;
};

/** Creates the database client only when a server module first requests it. */
export function getPrismaClient(): PrismaClient {
  if (globalForPrisma.fintrackPrisma) {
    return globalForPrisma.fintrackPrisma;
  }

  const adapter = new PrismaPg({
    connectionString: getRequiredServerEnv("DATABASE_URL"),
  });
  const client = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.fintrackPrisma = client;
  }

  return client;
}

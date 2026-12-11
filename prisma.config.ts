import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  // An empty fallback keeps offline schema validation and client generation
  // available before a Supabase project has been configured.
  datasource: {
    url: process.env.DIRECT_URL ?? "",
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});

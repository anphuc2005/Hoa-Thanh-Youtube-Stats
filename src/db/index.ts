import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  var __postgresClient: postgres.Sql | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function createClient(): postgres.Sql {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }
  return postgres(url, {
    prepare: false, // Required for Supabase Transaction Pooler (port 6543)
    fetch_types: false, // Skip extra type-lookup round trip on every new connection
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
}

export function getDb() {
  if (!globalThis.__postgresClient) {
    globalThis.__postgresClient = createClient();
  }
  return drizzle(globalThis.__postgresClient, { schema });
}

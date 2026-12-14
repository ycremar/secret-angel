import postgres from "postgres";
import type { PGlite } from "@electric-sql/pglite";

interface Connection {
  query<T>(statement: string, params?: unknown[]): Promise<T[]>;
}

interface Database extends Connection {
  transaction<T>(callback: (connection: Connection) => Promise<T>): Promise<T>;
}

const schema = [
  `CREATE TABLE IF NOT EXISTS angel_groups (
    id text PRIMARY KEY,
    state jsonb NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS angel_photos (
    group_id text REFERENCES angel_groups(id) ON DELETE CASCADE,
    member_id text NOT NULL,
    jpeg bytea NOT NULL,
    PRIMARY KEY (group_id, member_id)
  )`,
];

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20 });
    const connection = (client: typeof sql | postgres.TransactionSql): Connection => ({
      async query<T>(statement: string, params: unknown[] = []) {
        return [...await client.unsafe(statement, params as postgres.ParameterOrJSON<never>[])] as T[];
      },
    });
    return {
      ...connection(sql),
      async transaction<T>(callback: (db: Connection) => Promise<T>): Promise<T> {
        const [result] = await sql.begin(async tx => [await callback(connection(tx))] as const);
        return result as T;
      },
    };
  }
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is required.");
  const { PGlite } = await import("@electric-sql/pglite");
  const sql = new PGlite(".local-db");
  const connection = (client: Pick<PGlite, "query">): Connection => ({
    async query<T>(statement: string, params: unknown[] = []) {
      return (await client.query<T>(statement, params)).rows;
    },
  });
  return {
    ...connection(sql),
    transaction: callback => sql.transaction(tx => callback(connection(tx))),
  };
}

const runtime = globalThis as typeof globalThis & { angelDb?: Promise<Database> };

export function database(): Promise<Database> {
  runtime.angelDb ??= (async () => {
    const db = await connect();
    await db.transaction(async tx => {
      if (process.env.DATABASE_URL) await tx.query("SELECT pg_advisory_xact_lock(1274936802)");
      for (const statement of schema) await tx.query(statement);
    });
    return db;
  })().catch(error => {
    delete runtime.angelDb;
    throw error;
  });
  return runtime.angelDb;
}

import { getDatabaseConfig } from "demos-shared-library/database";
import { Pool } from "pg";

let poolPromise: Promise<Pool> | undefined;

export function getDbPool(): Promise<Pool> {
  if (!poolPromise) {
    poolPromise = getDatabaseConfig(process.env.DATABASE_SECRET_ARN, { max: 2 })
      .then((config) => new Pool(config))
      .catch((error: unknown) => {
        poolPromise = undefined;
        throw error;
      });
  }
  return poolPromise;
}

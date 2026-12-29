import { closeSync, openSync, readSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const REQUIRED_OPTIONS = ["archive", "database", "port", "user", "confirm"];
const DATABASE_PATTERN = /^demos_renewal_restore_[a-z0-9_]+$/;
const USER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function parseOptions(args) {
  if (args.length === 1 && args[0] === "--help") return null;

  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];
    const name = option?.startsWith("--") ? option.slice(2) : "";
    if (!REQUIRED_OPTIONS.includes(name) || !value || value.startsWith("--") || options[name]) {
      throw new Error("Each required option must be supplied exactly once with a value.");
    }
    options[name] = value;
  }

  if (REQUIRED_OPTIONS.some((name) => !options[name])) {
    throw new Error("Missing required options; run with --help for usage.");
  }
  if (!DATABASE_PATTERN.test(options.database) || options.database.length > 63) {
    throw new Error(
      "Database name must be at most 63 characters and start with demos_renewal_restore_."
    );
  }
  if (options.confirm !== `RESTORE:${options.database}`) {
    throw new Error("Confirmation must exactly match RESTORE:<database>.");
  }
  if (!/^[0-9]+$/.test(options.port) || Number(options.port) < 1 || Number(options.port) > 65535) {
    throw new Error("Port must be a number from 1 to 65535.");
  }
  if (!USER_PATTERN.test(options.user) || options.user.length > 63) {
    throw new Error("User must be a simple PostgreSQL role name.");
  }
  options.archive = resolve(options.archive);
  return options;
}

export function localEnvironment(source, options) {
  const environment = { ...source };
  for (const name of Object.keys(environment)) {
    if (name.startsWith("PG") && name !== "PGPASSWORD" && name !== "PGPASSFILE") {
      delete environment[name];
    }
  }
  delete environment.DATABASE_URL;
  return {
    ...environment,
    PGHOST: "127.0.0.1",
    PGHOSTADDR: "127.0.0.1",
    PGPORT: options.port,
    PGUSER: options.user,
    PGDATABASE: "postgres",
    PGCONNECT_TIMEOUT: "5",
  };
}

export function validateArchive(path) {
  let descriptor;
  try {
    if (!statSync(path).isFile()) throw new Error();
    descriptor = openSync(path, "r");
    const header = Buffer.alloc(5);
    if (readSync(descriptor, header, 0, header.length, 0) !== 5 || header.toString() !== "PGDMP") {
      throw new Error();
    }
  } catch {
    throw new Error(
      "Archive must be a readable custom-format PostgreSQL dump created with pg_dump -Fc."
    );
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function run(command, args, environment) {
  const result = spawnSync(command, args, {
    env: environment,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      `${command} failed; no command output is displayed because it may contain backup data.`
    );
  }
  return result.stdout.trim();
}

const VERIFY_RESTORE = `
SELECT CASE WHEN
  to_regclass('demos_app.application') IS NOT NULL
  AND to_regclass('demos_app.application_type') IS NOT NULL
  AND to_regclass('demos_app._prisma_migrations') IS NOT NULL
  AND (
    (to_regclass('demos_app.extension') IS NOT NULL AND to_regclass('demos_app.extension_history') IS NOT NULL
      AND to_regclass('demos_app.renewal') IS NULL
      AND to_regprocedure('demos_app.log_changes_extension()') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('demos_app.extension')
        AND tgname = 'log_changes_extension' AND NOT tgisinternal AND tgenabled IN ('O', 'A')))
    OR
    (to_regclass('demos_app.renewal') IS NOT NULL AND to_regclass('demos_app.renewal_history') IS NOT NULL
      AND to_regclass('demos_app.extension') IS NULL
      AND to_regprocedure('demos_app.log_changes_renewal()') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('demos_app.renewal')
        AND tgname = 'log_changes_renewal' AND NOT tgisinternal AND tgenabled IN ('O', 'A')))
  )
  AND to_regprocedure('demos_app.check_application_type_record_exists()') IS NOT NULL
  AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = to_regclass('demos_app.application')
    AND tgname = 'check_application_type_record_exists' AND NOT tgisinternal AND tgenabled IN ('O', 'A'))
  THEN 'ok' ELSE 'invalid' END;
`;

export function restore(options) {
  validateArchive(options.archive);
  const environment = localEnvironment(process.env, options);
  run("pg_restore", ["--list", options.archive], environment);

  console.log(`Creating a new local database: ${options.database} on 127.0.0.1:${options.port}`);
  try {
    run(
      "createdb",
      ["--no-password", "--maintenance-db=postgres", "--template=template0", options.database],
      environment
    );
  } catch {
    throw new Error(
      "Could not create the target database. It must not exist, and the role must have CREATEDB."
    );
  }

  try {
    run(
      "psql",
      [
        "--no-psqlrc",
        "--no-password",
        "--set=ON_ERROR_STOP=1",
        `--dbname=${options.database}`,
        "--command",
        "CREATE SCHEMA demos_app;",
      ],
      environment
    );
    run(
      "pg_restore",
      [
        "--no-password",
        "--exit-on-error",
        "--single-transaction",
        "--no-owner",
        "--no-acl",
        "--schema=demos_app",
        `--dbname=${options.database}`,
        options.archive,
      ],
      environment
    );
    const result = run(
      "psql",
      [
        "--no-psqlrc",
        "--no-password",
        "--set=ON_ERROR_STOP=1",
        "--tuples-only",
        "--no-align",
        `--dbname=${options.database}`,
        "--command",
        VERIFY_RESTORE,
      ],
      environment
    );
    if (result !== "ok")
      throw new Error("Required DEMOS tables, metadata, or enabled triggers are missing.");
  } catch (error) {
    throw new Error(
      `Restore or verification failed. The new database ${options.database} was not removed. ${error.message}`
    );
  }

  console.log(
    `DEMOS schema restored in ${options.database}; basic checks passed. The original database was not changed.`
  );
}

function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options === null) {
    console.log(
      "Usage: node restore-local.js --archive /secure/path/backup.dump --database demos_renewal_restore_NAME --port PORT --user USER --confirm RESTORE:demos_renewal_restore_NAME"
    );
    return;
  }
  restore(options);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

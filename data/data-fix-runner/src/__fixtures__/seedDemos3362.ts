import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { disposableDatabaseConfig } from "./dataFix.integrationTarget.js";

const FIXTURES = [
  {
    id: "eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8",
    start: "2026-01-06 00:00:00-05",
    end: "2026-02-05 23:59:59.999-05",
  },
  {
    id: "637b363c-aafd-4210-8a9f-0baa98bec921",
    start: "2024-12-03 00:00:00-05",
    end: "2025-01-01 23:59:59.999-05",
  },
  {
    id: "7bf7ab51-40a2-4475-b154-5b77c1761385",
    start: "2025-11-14 00:00:00-05",
    end: "2025-12-14 23:59:59.999-05",
  },
  {
    id: "f6d5c893-e594-476b-a907-6b3d0b93af21",
    start: "2026-10-06 00:00:00-04",
    end: "2026-11-05 23:59:59.999-05",
  },
] as const;

export async function seedDemos3362(): Promise<void> {
  const client = new Client(disposableDatabaseConfig(process.env));
  await client.connect();
  try {
    await client.query("BEGIN");
    const personId = randomUUID();
    await client.query(
      `INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
       VALUES ($1, 'demos-cms-user', $2, 'Synthetic', 'Integration', CURRENT_TIMESTAMP)`,
      [personId, `demos-3362-${personId}@example.invalid`],
    );
    for (const [index, fixture] of FIXTURES.entries()) {
      await client.query(
        `INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
         VALUES ($1, 'Demonstration', false)`,
        [fixture.id],
      );
      await client.query(
        `INSERT INTO demos_app.demonstration
           (id, application_type_id, signature_level_id, name, status_id, current_phase_id, state_id, updated_at)
         VALUES ($1, 'Demonstration', 'OA', $2, 'Pre-Submission', 'Concept', 'AL', CURRENT_TIMESTAMP)`,
        [fixture.id, `Synthetic DEMOS-3362 demonstration ${index + 1}`],
      );
      await client.query(
        `INSERT INTO demos_app.demonstration_role_assignment
           (person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
         VALUES ($1, $2, 'Project Officer', 'AL', 'demos-cms-user', 'Demonstration')`,
        [personId, fixture.id],
      );
      await client.query(
        `INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
         VALUES ($1, $2, 'Project Officer')`,
        [personId, fixture.id],
      );
      await client.query(
        `INSERT INTO demos_app.application_date
           (application_id, date_type_id, date_value, created_at, updated_at, is_migrated_from_pmda)
         VALUES
           ($1, 'Federal Comment Period Start Date', $2::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false),
           ($1, 'Federal Comment Period End Date', $3::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false)`,
        [fixture.id, fixture.start, fixture.end],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDemos3362().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Failed to seed DEMOS-3362 fixtures.");
    process.exitCode = 1;
  });
}

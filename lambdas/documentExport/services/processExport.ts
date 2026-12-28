import type { PoolClient } from "pg";

import { getDbPool } from "../database/pool";
import type { DocumentExportMessage } from "../message";
import { exportArchive } from "./exportArchive";

async function markFailed(client: PoolClient, id: string): Promise<void> {
  const result = await client.query(
    `UPDATE demos_app.document_export
     SET status_id = 'Failed', s3_path = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1::uuid AND status_id = 'Pending'`,
    [id]
  );
  if (result.rowCount !== 1) {
    throw new Error("Could not mark the pending document export as failed.");
  }
}

function logFailure(id: string, error: unknown): void {
  console.error("Document export failed.", {
    documentExportId: id,
    errorType: error instanceof Error ? error.name : "UnknownError",
  });
}

async function processPendingExport(
  client: PoolClient,
  message: DocumentExportMessage
): Promise<void> {
  const result = await client.query<{ status_id: string }>(
    `SELECT status_id FROM demos_app.document_export WHERE id = $1::uuid`,
    [message.documentExportId]
  );
  if (result.rows.length !== 1) {
    throw new Error("Document export not found.");
  }

  const status = result.rows[0].status_id;
  if (status === "Succeeded" || status === "Failed") {
    return;
  }
  if (status !== "Pending") {
    throw new Error("Document export has an unexpected status.");
  }

  try {
    await exportArchive(message);
  } catch (error) {
    try {
      await markFailed(client, message.documentExportId);
    } catch (updateError) {
      throw new AggregateError([error, updateError], "Could not record failed document export.");
    }
    logFailure(message.documentExportId, error);
    return;
  }

  await client.query("BEGIN");
  try {
    const updated = await client.query(
      `UPDATE demos_app.document_export
       SET status_id = 'Succeeded', s3_path = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1::uuid AND status_id = 'Pending'`,
      [message.documentExportId, message.s3Path]
    );
    if (updated.rowCount !== 1) {
      throw new Error("Could not update the pending document export.");
    }
    await client.query(
      `INSERT INTO demos_app.document_export_document
         (document_export_id, document_export_status_id, document_id)
       SELECT $1::uuid, 'Succeeded', document_id
       FROM unnest($2::uuid[]) AS document_id`,
      [message.documentExportId, message.documents.map((document) => document.id)]
    );
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], "Could not roll back document export.");
    }
    try {
      await markFailed(client, message.documentExportId);
    } catch (updateError) {
      throw new AggregateError([error, updateError], "Could not mark document export as failed.");
    }
    logFailure(message.documentExportId, error);
    return;
  }

  try {
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], "Could not roll back document export.");
    }
    throw error;
  }
}

export async function processExport(message: DocumentExportMessage): Promise<void> {
  const client = await (await getDbPool()).connect();

  try {
    await processPendingExport(client, message);
  } catch (error) {
    client.release(true);
    throw error;
  }
  client.release();
}

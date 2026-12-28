# Document export Lambda

This Lambda consumes the SQS messages produced by
[`enqueueDocumentExport`](../../server/src/services/documentExportQueue.ts).
It reads documents from `CLEAN_BUCKET` sequentially and streams them into a ZIP
uploaded to the message's `s3Path` in that bucket. ZIP entry names are document
UUIDs; invalid or duplicate IDs are rejected.
Multipart uploads use 5 MiB parts and are aborted on processing errors.
The fixed part size limits an archive to 10,000 parts (about 48.8 GiB).

`database/pool.ts` provides a reusable PostgreSQL pool using
`DATABASE_SECRET_ARN`; `services/s3.ts` provides a reusable S3 client. Both use
the existing AWS environment configuration, including `AWS_ENDPOINT_URL` for
local services. The worker checks the export status before uploading; after
uploading, it updates the export status and path and inserts its document links
in one short transaction. Concurrent duplicate SQS deliveries can both upload
to the same S3 key.

Archive or database-write errors mark the export `Failed` when the database
update succeeds; the handler then acknowledges the message. Errors that prevent
recording a result, malformed messages, crashes, and timeouts still fail the
invocation and may be redelivered by SQS. If the ZIP upload succeeds but the
database update fails, the ZIP can remain in S3 without an associated successful
export. Before deployment, configure the queue, dead-letter behavior, database
networking and secret access, and least-privilege S3 permissions. Configure an
S3 lifecycle rule to abort incomplete multipart uploads after crashes or timeouts.

The devcontainer LocalStack setup creates `document-export-queue` and its
dead-letter queue, then builds and connects the `documentexport` Lambda to the
queue. It uses `clean-bucket` for both source documents and ZIPs and connects
to the local database using `database-secret`. Testing through the queue
requires the database migrations and a pending export with existing document
rows; the server mutation creates the required export and message.

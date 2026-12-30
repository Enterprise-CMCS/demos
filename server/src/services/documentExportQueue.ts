import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { PRIMARY_AWS_REGION } from "../constants";
import { log } from "../log";

export type DocumentExportQueueMessage = {
  documentExportId: string;
  s3Path: string;
  deliverables: {
    id: string;
    name: string;
    documents: { id: string; name: string; s3Path: string }[];
  }[];
};

const sqsClient = new SQSClient({
  region: PRIMARY_AWS_REGION,
  endpoint: process.env.AWS_ENDPOINT_URL,
});

export async function enqueueDocumentExport(message: DocumentExportQueueMessage): Promise<string> {
  const queueUrl = process.env.DOCUMENT_EXPORT_QUEUE_URL;
  if (!queueUrl) {
    throw new Error("DOCUMENT_EXPORT_QUEUE_URL is not configured.");
  }

  const response = await sqsClient.send(
    new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify(message),
    })
  );
  if (!response.MessageId) {
    throw new Error("Failed to enqueue document export: SQS did not return a message ID.");
  }

  log.info(
    {
      documentExportId: message.documentExportId,
      messageId: response.MessageId,
    },
    "Document export queued"
  );
  return response.MessageId;
}

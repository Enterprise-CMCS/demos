import type { SQSEvent } from "aws-lambda";
import { parseMessage } from "./message";
import { processExport } from "./services/processExport";

export const handler = async (event: SQSEvent): Promise<void> => {
  for (const record of event.Records) {
    await processExport(parseMessage(record.body));
  }
};

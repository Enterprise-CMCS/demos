import type { SQSRecord } from "aws-lambda";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./services/processExport", () => ({ processExport: vi.fn() }));

import { handler } from "./index";
import { processExport } from "./services/processExport";

const message = {
  documentExportId: "export-1",
  s3Path: "exports/export-1",
  documents: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", s3Path: "documents/document-1" }],
};

function record(body: string): SQSRecord {
  return {
    messageId: "message-1",
    receiptHandle: "receipt",
    body,
    attributes: {
      ApproximateReceiveCount: "1",
      SentTimestamp: "0",
      SenderId: "sender",
      ApproximateFirstReceiveTimestamp: "0",
    },
    messageAttributes: {},
    md5OfBody: "md5",
    eventSource: "aws:sqs",
    eventSourceARN: "arn:aws:sqs:us-east-1:123456789012:queue",
    awsRegion: "us-east-1",
  };
}

describe("document export handler", () => {
  beforeEach(() => vi.resetAllMocks());

  it("processes every SQS record", async () => {
    const second = { ...message, documentExportId: "export-2", s3Path: "exports/export-2" };
    await handler({ Records: [record(JSON.stringify(message)), record(JSON.stringify(second))] });
    expect(processExport).toHaveBeenNthCalledWith(1, message);
    expect(processExport).toHaveBeenNthCalledWith(2, second);
  });

  it("accepts different document IDs with the same S3 key basename", async () => {
    const input = {
      ...message,
      documents: [
        { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", s3Path: "one/name" },
        { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", s3Path: "two/name" },
      ],
    };
    await handler({ Records: [record(JSON.stringify(input))] });
    expect(processExport).toHaveBeenCalledWith(input);
  });

  it.each([
    ["invalid JSON", "{"],
    ["empty documents", JSON.stringify({ ...message, documents: [] })],
    ["missing document path", JSON.stringify({ ...message, documents: [{ id: message.documents[0].id }] })],
    ["duplicate document IDs", JSON.stringify({
      ...message,
      documents: [
        { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", s3Path: "one/name" },
        { id: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA", s3Path: "two/name" },
      ],
    })],
    ["unsafe document ID", JSON.stringify({
      ...message,
      documents: [{ id: "../unsafe", s3Path: "folder/document" }],
    })],
    ["output overwriting an input", JSON.stringify({
      ...message,
      documents: [{ id: message.documents[0].id, s3Path: message.s3Path }],
    })],
  ])("rejects %s without starting an upload", async (_description, body) => {
    await expect(handler({ Records: [record(body)] })).rejects.toThrow();
    expect(processExport).not.toHaveBeenCalled();
  });

  it("propagates errors when processing cannot persist a result", async () => {
    vi.mocked(processExport).mockRejectedValueOnce(new Error("Database unavailable"));
    await expect(handler({ Records: [record(JSON.stringify(message))] }))
      .rejects.toThrow("Database unavailable");
  });
});

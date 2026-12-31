import { SendMessageCommand } from "@aws-sdk/client-sqs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));
vi.mock("@aws-sdk/client-sqs", async (importOriginal) => {
  const original = await importOriginal<typeof import("@aws-sdk/client-sqs")>();
  return {
    ...original,
    SQSClient: class {
      send = sendMock;
    },
  };
});

const message = {
  documentExportId: "archive-1",
  s3Path: "exports/archive-1",
  deliverables: [
    {
      id: "deliverable-1",
      name: "Deliverable",
      documents: [
        { id: "document-1", name: "One", s3Path: "documents/document-1" },
        { id: "document-2", name: "Two", s3Path: "documents/document-2" },
      ],
    },
  ],
};

describe("enqueueDocumentExport", () => {
  beforeEach(() => {
    vi.resetModules();
    sendMock.mockReset();
    vi.stubEnv("DOCUMENT_EXPORT_QUEUE_URL", "https://sqs.example.com/document-export-queue");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sends the event contract to the configured queue and returns its message ID", async () => {
    sendMock.mockResolvedValue({ MessageId: "message-1" });
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await expect(enqueueDocumentExport(message)).resolves.toBe("message-1");
    expect(sendMock).toHaveBeenCalledOnce();
    expect(sendMock).toHaveBeenCalledWith(expect.any(SendMessageCommand));
    expect(sendMock.mock.calls[0][0].input).toEqual({
      QueueUrl: "https://sqs.example.com/document-export-queue",
      MessageBody: JSON.stringify(message),
    });
  });

  it("uses the current queue URL when the environment changes", async () => {
    sendMock.mockResolvedValue({ MessageId: "message-1" });
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await enqueueDocumentExport(message);
    vi.stubEnv("DOCUMENT_EXPORT_QUEUE_URL", "https://sqs.example.com/second");
    await enqueueDocumentExport(message);

    expect(sendMock.mock.calls[0][0].input.QueueUrl).toBe(
      "https://sqs.example.com/document-export-queue"
    );
    expect(sendMock.mock.calls[1][0].input.QueueUrl).toBe("https://sqs.example.com/second");
  });

  it.each(["", undefined])("fails if the queue URL is not configured: %s", async (queueUrl) => {
    vi.stubEnv("DOCUMENT_EXPORT_QUEUE_URL", queueUrl);
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await expect(enqueueDocumentExport(message)).rejects.toThrow(
      "DOCUMENT_EXPORT_QUEUE_URL is not configured."
    );
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("fails explicitly if SQS returns no message ID", async () => {
    sendMock.mockResolvedValue({});
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await expect(enqueueDocumentExport(message)).rejects.toThrow(
      "SQS did not return a message ID"
    );
  });

  it("propagates SQS errors", async () => {
    sendMock.mockRejectedValue(new Error("SQS unavailable"));
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await expect(enqueueDocumentExport(message)).rejects.toThrow("SQS unavailable");
  });
});

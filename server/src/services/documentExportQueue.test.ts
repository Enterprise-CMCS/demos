import { GetQueueUrlCommand, SendMessageCommand } from "@aws-sdk/client-sqs";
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
    vi.stubEnv("DOCUMENT_EXPORT_QUEUE_NAME", "");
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

  it.each(["", "custom-export-queue"])(
    "resolves and caches the queue URL by name: %s",
    async (queueName) => {
      vi.stubEnv("DOCUMENT_EXPORT_QUEUE_URL", "");
      vi.stubEnv("DOCUMENT_EXPORT_QUEUE_NAME", queueName);
      sendMock
        .mockResolvedValueOnce({ QueueUrl: "https://sqs.example.com/resolved" })
        .mockResolvedValue({ MessageId: "message-1" });
      const { enqueueDocumentExport } = await import("./documentExportQueue");

      await enqueueDocumentExport(message);
      await enqueueDocumentExport(message);

      expect(sendMock).toHaveBeenCalledTimes(3);
      expect(sendMock).toHaveBeenNthCalledWith(1, expect.any(GetQueueUrlCommand));
      expect(sendMock.mock.calls[0][0].input).toEqual({
        QueueName: queueName || "document-export-queue",
      });
      expect(sendMock.mock.calls[1][0].input.QueueUrl).toBe(
        "https://sqs.example.com/resolved"
      );
      expect(sendMock.mock.calls[2][0].input.QueueUrl).toBe(
        "https://sqs.example.com/resolved"
      );
    }
  );

  it("fails explicitly if queue resolution returns no URL", async () => {
    vi.stubEnv("DOCUMENT_EXPORT_QUEUE_URL", "");
    sendMock.mockResolvedValue({});
    const { enqueueDocumentExport } = await import("./documentExportQueue");

    await expect(enqueueDocumentExport(message)).rejects.toThrow(
      "Failed to resolve document export queue URL"
    );
    expect(sendMock).toHaveBeenCalledOnce();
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

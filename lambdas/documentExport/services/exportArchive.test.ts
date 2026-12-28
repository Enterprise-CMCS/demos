import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { sdkStreamMixin } from "@smithy/util-stream";
import { mockClient } from "aws-sdk-client-mock";
import { unzipSync, strFromU8 } from "fflate";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { exportArchive } from "./exportArchive";

const s3Mock = mockClient(S3Client);
const originalBucket = process.env.CLEAN_BUCKET;
const message = {
  documentExportId: "export-1",
  s3Path: "exports/export-1",
  documents: [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", s3Path: "documents/first" },
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", s3Path: "documents/second" },
  ],
};

beforeEach(() => {
  process.env.CLEAN_BUCKET = "clean-bucket";
  s3Mock.reset();
  s3Mock.on(CreateMultipartUploadCommand).resolves({ UploadId: "upload-1" });
  s3Mock.on(UploadPartCommand).resolves({ ETag: "part-etag" });
  s3Mock.on(CompleteMultipartUploadCommand).resolves({});
  s3Mock.on(AbortMultipartUploadCommand).resolves({});
});

afterEach(() => {
  if (originalBucket === undefined) delete process.env.CLEAN_BUCKET;
  else process.env.CLEAN_BUCKET = originalBucket;
});

describe("exportArchive", () => {
  it("streams documents into a ZIP at the requested key", async () => {
    const data = randomBytes(6 * 1024 * 1024);
    const uploaded: Buffer[] = [];
    s3Mock.on(GetObjectCommand).callsFake(async ({ Key }) => ({
      Body: sdkStreamMixin(Readable.from([Key === "documents/first" ? data : Buffer.from("second")])),
    }));
    s3Mock.on(UploadPartCommand).callsFake(async ({ Body, PartNumber }) => {
      if (!Buffer.isBuffer(Body)) throw new Error("Expected a buffered multipart chunk");
      uploaded.push(Buffer.from(Body));
      return { ETag: `etag-${PartNumber}` };
    });

    await exportArchive(message);

    expect(s3Mock.commandCalls(CreateMultipartUploadCommand)[0].args[0].input).toEqual({
      Bucket: "clean-bucket", Key: "exports/export-1", ContentType: "application/zip",
    });
    expect(s3Mock.commandCalls(GetObjectCommand).map((call) => call.args[0].input)).toEqual([
      { Bucket: "clean-bucket", Key: "documents/first" },
      { Bucket: "clean-bucket", Key: "documents/second" },
    ]);
    expect(uploaded.length).toBeGreaterThan(1);
    expect(uploaded[0].length).toBe(5 * 1024 * 1024);
    const zip = unzipSync(Buffer.concat(uploaded));
    expect(Object.keys(zip)).toEqual(message.documents.map((document) => document.id));
    expect(Buffer.from(zip[message.documents[0].id]).equals(data)).toBe(true);
    expect(strFromU8(zip[message.documents[1].id])).toBe("second");
    expect(s3Mock.commandCalls(CompleteMultipartUploadCommand)[0].args[0].input).toEqual({
      Bucket: "clean-bucket",
      Key: "exports/export-1",
      UploadId: "upload-1",
      MultipartUpload: { Parts: [
        { ETag: "etag-1", PartNumber: 1 },
        { ETag: "etag-2", PartNumber: 2 },
      ] },
    });
    expect(s3Mock.commandCalls(AbortMultipartUploadCommand)).toHaveLength(0);
  });

  it("applies backpressure while an upload part is in flight", async () => {
    const data = randomBytes(12 * 1024 * 1024);
    let bytesRead = 0;
    let notifyStarted: () => void = () => {};
    let releaseUpload: () => void = () => {};
    const started = new Promise<void>((resolve) => { notifyStarted = resolve; });
    const released = new Promise<void>((resolve) => { releaseUpload = resolve; });
    async function* document() {
      for (let offset = 0; offset < data.length; offset += 64 * 1024) {
        const chunk = data.subarray(offset, offset + 64 * 1024);
        bytesRead += chunk.length;
        yield chunk;
      }
    }
    s3Mock.on(GetObjectCommand).callsFake(async () => ({
      Body: sdkStreamMixin(Readable.from(document())),
    }));
    s3Mock.on(UploadPartCommand).callsFake(async ({ PartNumber }) => {
      if (PartNumber === 1) {
        notifyStarted();
        await released;
      }
      return { ETag: `etag-${PartNumber}` };
    });

    const operation = exportArchive({ ...message, documents: [message.documents[0]] });
    try {
      await started;
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(bytesRead).toBeLessThan(8 * 1024 * 1024);
    } finally {
      releaseUpload();
      await operation;
    }
  });

  it("aborts uploaded parts if a document stream fails", async () => {
    let releasePart: () => void = () => {};
    const partUploaded = new Promise<void>((resolve) => { releasePart = resolve; });
    s3Mock.on(UploadPartCommand).callsFake(async () => {
      releasePart();
      return { ETag: "part-etag" };
    });
    async function* brokenDocument() {
      yield randomBytes(6 * 1024 * 1024);
      await partUploaded;
      throw new Error("Download failed");
    }
    s3Mock.on(GetObjectCommand).callsFake(async () => ({
      Body: sdkStreamMixin(Readable.from(brokenDocument())),
    }));

    await expect(exportArchive(message)).rejects.toThrow("Download failed");
    expect(s3Mock.commandCalls(UploadPartCommand)).toHaveLength(1);
    expect(s3Mock.commandCalls(AbortMultipartUploadCommand)[0].args[0].input).toEqual({
      Bucket: "clean-bucket", Key: "exports/export-1", UploadId: "upload-1",
    });
    expect(s3Mock.commandCalls(CompleteMultipartUploadCommand)).toHaveLength(0);
  });

  it("aborts previously uploaded parts when S3 rejects a later part", async () => {
    s3Mock.on(GetObjectCommand).callsFake(async () => ({
      Body: sdkStreamMixin(Readable.from([randomBytes(11 * 1024 * 1024)])),
    }));
    s3Mock.on(UploadPartCommand).callsFake(async ({ PartNumber }) => {
      if (PartNumber === 2) throw new Error("Upload failed");
      return { ETag: "part-etag" };
    });

    await expect(exportArchive(message)).rejects.toThrow("Upload failed");
    expect(s3Mock.commandCalls(UploadPartCommand)).toHaveLength(2);
    expect(s3Mock.commandCalls(AbortMultipartUploadCommand)).toHaveLength(1);
    expect(s3Mock.commandCalls(CompleteMultipartUploadCommand)).toHaveLength(0);
  });

  it("aborts when multipart completion fails", async () => {
    s3Mock.on(GetObjectCommand).callsFake(async () => ({
      Body: sdkStreamMixin(Readable.from([Buffer.from("document")])),
    }));
    s3Mock.on(CompleteMultipartUploadCommand).rejects(new Error("Completion failed"));

    await expect(exportArchive(message)).rejects.toThrow("Completion failed");
    expect(s3Mock.commandCalls(AbortMultipartUploadCommand)).toHaveLength(1);
  });

  it("reports an abort failure along with the original error", async () => {
    s3Mock.on(GetObjectCommand).rejects(new Error("Download failed"));
    s3Mock.on(AbortMultipartUploadCommand).rejects(new Error("Abort failed"));

    const error = await exportArchive(message).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(AggregateError);
    if (!(error instanceof AggregateError)) throw new Error("Expected an AggregateError");
    expect(error.errors.map((cause: Error) => cause.message)).toEqual(["Download failed", "Abort failed"]);
  });

  it("requires a bucket before creating an upload", async () => {
    delete process.env.CLEAN_BUCKET;
    await expect(exportArchive(message)).rejects.toThrow("CLEAN_BUCKET is required");
    expect(s3Mock.commandCalls(CreateMultipartUploadCommand)).toHaveLength(0);
  });
});

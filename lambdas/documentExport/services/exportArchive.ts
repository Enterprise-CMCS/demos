import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import type { CompletedPart } from "@aws-sdk/client-s3";
import archiver from "archiver";
import { once } from "node:events";
import { Readable } from "node:stream";

import type { DocumentExportMessage } from "../message";
import { s3 } from "./s3";

const PART_SIZE = 5 * 1024 * 1024;
const MAX_PARTS = 10_000;

async function addDocuments(
  archive: archiver.Archiver,
  bucket: string,
  message: DocumentExportMessage,
  signal: AbortSignal
): Promise<void> {
  for (const document of message.documents) {
    const response = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: document.s3Path }),
      { abortSignal: signal }
    );
    if (!(response.Body instanceof Readable)) {
      throw new Error("S3 returned a document without a readable body.");
    }

    const body = response.Body;
    const onError = (error: Error) => archive.destroy(error);
    body.once("error", onError);
    try {
      const entry = once(archive, "entry");
      archive.append(body, { name: document.id });
      await entry;
    } finally {
      body.off("error", onError);
      body.destroy();
    }
  }
  await archive.finalize();
}

async function uploadParts(
  archive: Readable,
  bucket: string,
  key: string,
  uploadId: string,
  signal: AbortSignal
): Promise<CompletedPart[]> {
  const parts: CompletedPart[] = [];
  let buffer = Buffer.allocUnsafe(PART_SIZE);
  let length = 0;

  async function uploadPart(): Promise<void> {
    if (parts.length === MAX_PARTS) {
      throw new Error("Document export exceeds the S3 multipart upload part limit.");
    }
    const partNumber = parts.length + 1;
    const response = await s3.send(
      new UploadPartCommand({
        Bucket: bucket,
        Key: key,
        UploadId: uploadId,
        PartNumber: partNumber,
        Body: buffer.subarray(0, length),
      }),
      { abortSignal: signal }
    );
    if (!response.ETag) {
      throw new Error("S3 did not return an ETag for an export part.");
    }
    parts.push({ ETag: response.ETag, PartNumber: partNumber });
    buffer = Buffer.allocUnsafe(PART_SIZE);
    length = 0;
  }

  for await (const chunk of archive) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    let offset = 0;
    while (offset < bytes.length) {
      const copied = bytes.copy(buffer, length, offset, offset + PART_SIZE - length);
      length += copied;
      offset += copied;
      if (length === PART_SIZE) {
        await uploadPart();
      }
    }
  }
  if (length > 0) {
    await uploadPart();
  }
  return parts;
}

export async function exportArchive(message: DocumentExportMessage): Promise<void> {
  const bucket = process.env.CLEAN_BUCKET?.trim();
  if (!bucket) {
    throw new Error("CLEAN_BUCKET is required for document exports.");
  }

  const { UploadId: uploadId } = await s3.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: message.s3Path,
      ContentType: "application/zip",
    })
  );
  if (!uploadId) {
    throw new Error("S3 did not return a multipart upload ID.");
  }

  const archive = archiver("zip");
  const controller = new AbortController();
  archive.on("warning", (error) => archive.destroy(error));

  const fail = (error: unknown): never => {
    controller.abort();
    archive.destroy(error instanceof Error ? error : new Error("Document export stream failed."));
    throw error;
  };

  const partsPromise = uploadParts(archive, bucket, message.s3Path, uploadId, controller.signal)
    .catch(fail);
  const archivePromise = addDocuments(archive, bucket, message, controller.signal).catch(fail);

  try {
    const [parts] = await Promise.all([partsPromise, archivePromise]);
    await s3.send(new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: message.s3Path,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts },
    }));
  } catch (error) {
    await Promise.allSettled([partsPromise, archivePromise]);
    try {
      await s3.send(new AbortMultipartUploadCommand({
        Bucket: bucket,
        Key: message.s3Path,
        UploadId: uploadId,
      }));
    } catch (abortError) {
      throw new AggregateError([error, abortError], "Document export failed and multipart upload could not be aborted.");
    }
    throw error;
  }
}

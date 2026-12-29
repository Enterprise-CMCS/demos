import { PrismaTransactionClient } from "../../prismaClient";
import { createAWSS3Adapter } from "./AwsS3Adapter";
import { createLocalS3Adapter } from "./LocalS3Adapter";
import { Prisma, DocumentPendingUpload as PrismaDocumentPendingUpload } from "@prisma/client";
export interface GetPresignedDownloadUrlOptions {
  /** Content-Disposition type. Defaults to "inline" (renders previews); use "attachment" to force download. */
  disposition?: "inline" | "attachment";
}

export interface S3Adapter {
  getPresignedUploadUrl(key: string): Promise<string>;
  getPresignedDownloadUrl(
    key: string,
    fileName?: string,
    options?: GetPresignedDownloadUrlOptions
  ): Promise<string>;
  /** The sanitized name (with extension) a download of this object should be saved as. */
  getDownloadFileName(key: string, fileName: string): Promise<string>;
  moveDocumentFromCleanToDeleted(key: string): Promise<void>;
  deleteDocumentExport(key: string): Promise<void>;
  uploadDocument(
    documentData: Prisma.DocumentPendingUploadCreateArgs["data"],
    tx?: PrismaTransactionClient
  ): Promise<PrismaDocumentPendingUpload>;
  uploadOnDemandReport(reportId: string, reportFileData: Buffer): Promise<string>;
  deleteOnDemandReport(reportId: string): Promise<string>;
}

let s3AdapterInstance: S3Adapter | null = null;

export function getS3Adapter(): S3Adapter {
  if (s3AdapterInstance === null) {
    if (process.env.LOCAL_SIMPLE_UPLOAD === "true") {
      s3AdapterInstance = createLocalS3Adapter();
    } else {
      s3AdapterInstance = createAWSS3Adapter();
    }
  }
  return s3AdapterInstance;
}

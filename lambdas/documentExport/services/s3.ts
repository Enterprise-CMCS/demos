import { S3Client } from "@aws-sdk/client-s3";

const endpoint = process.env.AWS_ENDPOINT_URL;

export const s3 = new S3Client({
  region: process.env.AWS_REGION,
  endpoint,
  ...(endpoint ? { forcePathStyle: true } : {}),
});

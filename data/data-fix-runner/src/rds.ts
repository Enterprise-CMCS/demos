import https from "node:https";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";

export const RDS_CA_BUNDLE_URL = "https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem";

const client = new SecretsManagerClient({ region: "us-east-1" });

export async function getSecret(secretId: string) {
  console.log("getting secret:", secretId);
  const command = new GetSecretValueCommand({ SecretId: secretId });
  const data = await client.send(command);
  return data.SecretString;
}

export function fetchCACert(url: string): Promise<string> {
  return new Promise((res, rej) => {
    https
      .get(url, (resp) => {
        if (resp.statusCode !== 200) {
          rej(new Error(`Failed to fetch: ${resp.statusCode}`));
          return;
        }

        let data = "";
        resp.on("data", (chunk) => (data += chunk));
        resp.on("end", () => res(data));
      })
      .on("error", rej);
  });
}

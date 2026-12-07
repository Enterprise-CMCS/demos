import { prisma, PrismaTransactionClient } from "../../../prismaClient";
import { GraphQLError } from "graphql";
import { ApplicationType } from "../../../types";
import {
  Demonstration as PrismaDemonstration,
  Amendment as PrismaAmendment,
  Extension as PrismaExtension
} from "@prisma/client";
import { PrismaApplication } from "..";
import { selectDemonstration } from "../../demonstration/queries/selectDemonstration";
import { selectAmendment } from "../../amendment/queries/selectAmendment";
import { selectExtension } from "../../extension/queries/selectExtension";

export async function getApplication(
  applicationId: string,
  options: { applicationTypeId: "Demonstration"; tx?: PrismaTransactionClient }
): Promise<PrismaDemonstration>;

export async function getApplication(
  applicationId: string,
  options: { applicationTypeId: "Amendment"; tx?: PrismaTransactionClient }
): Promise<PrismaAmendment>;

export async function getApplication(
  applicationId: string,
  options: { applicationTypeId: "Extension"; tx?: PrismaTransactionClient }
): Promise<PrismaExtension>;

export async function getApplication(
  applicationId: string,
  options: { applicationTypeId: ApplicationType; tx?: PrismaTransactionClient }
): Promise<PrismaApplication>;

export async function getApplication(
  applicationId: string,
  options?: { tx?: PrismaTransactionClient }
): Promise<PrismaApplication>;

export async function getApplication(
  applicationId: string,
  options?: {
    applicationTypeId?: ApplicationType;
    tx?: PrismaTransactionClient;
  }
): Promise<PrismaApplication> {
  const tx = options?.tx;
  let applicationTypeId: string | undefined = options?.applicationTypeId;
  if (!applicationTypeId) {
    const prismaClient = tx ?? prisma();
    const application = await prismaClient.application.findUnique({
      where: { id: applicationId },
      select: { applicationTypeId: true }
    });
    applicationTypeId = application?.applicationTypeId;
  }

  let result: PrismaApplication | null = null;
  switch (applicationTypeId) {
    case "Demonstration":
      result = await selectDemonstration({ id: applicationId }, tx);
      break;
    case "Amendment":
      result = await selectAmendment({ id: applicationId }, tx);
      break;
    case "Extension":
      result = await selectExtension({ id: applicationId }, tx);
      break;
    case undefined:
      break;
    default:
      throw new Error(
        `Unknown application type ${applicationTypeId} for application ${applicationId}`
      );
  }

  if (!result) {
    throw new GraphQLError(
      options?.applicationTypeId
        ? `Application of type ${options.applicationTypeId} with ID ${applicationId} not found`
        : `Application with ID ${applicationId} not found`,
      {
        extensions: {
          code: "APPLICATION_ID_NOT_FOUND"
        }
      }
    );
  }

  return result;
}

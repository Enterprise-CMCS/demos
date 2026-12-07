import { PrismaTransactionClient } from "../../../prismaClient";
import { ApplicationType } from "../../../types";
import {
  Demonstration as PrismaDemonstration,
  Amendment as PrismaAmendment,
  Extension as PrismaExtension
} from "@prisma/client";
import { PrismaApplication } from "..";
import { selectManyDemonstrations } from "../../demonstration/queries/selectManyDemonstrations";
import { selectManyAmendments } from "../../amendment/queries/selectManyAmendments";
import { selectManyExtensions } from "../../extension/queries/selectManyExtensions";

export async function getManyApplications(
  applicationTypeId: "Demonstration",
  tx?: PrismaTransactionClient
): Promise<PrismaDemonstration[]>;

export async function getManyApplications(
  applicationTypeId: "Amendment",
  tx?: PrismaTransactionClient
): Promise<PrismaAmendment[]>;

export async function getManyApplications(
  applicationTypeId: "Extension",
  tx?: PrismaTransactionClient
): Promise<PrismaExtension[]>;

export async function getManyApplications(
  applicationTypeId: ApplicationType,
  tx?: PrismaTransactionClient
): Promise<PrismaApplication[]>;

export async function getManyApplications(
  applicationTypeId: ApplicationType,
  tx?: PrismaTransactionClient
): Promise<PrismaApplication[]> {
  switch (applicationTypeId) {
    case "Demonstration":
      return selectManyDemonstrations({}, tx);
    case "Amendment":
      return selectManyAmendments({}, tx);
    case "Extension":
      return selectManyExtensions({}, tx);
    default:
      throw new Error(`Unknown application type ${applicationTypeId}`);
  }
}

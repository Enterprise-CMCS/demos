import { Amendment as PrismaAmendment, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";
import { ApplicationStatus, ApplicationType, PhaseName } from "../../../types";

const amendmentApplicationType: ApplicationType = "Amendment";
const conceptPhaseName: PhaseName = "Concept";
const newApplicationStatusId: ApplicationStatus = "Pre-Submission";

export type InsertAmendmentInput = Pick<
  Prisma.AmendmentUncheckedCreateInput,
  "demonstrationId" | "name" | "description" | "signatureLevelId"
>;

export async function insertAmendment(
  data: InsertAmendmentInput,
  tx?: PrismaTransactionClient
): Promise<PrismaAmendment> {
  const insertInTransaction = async (transaction: PrismaTransactionClient) => {
    const application = await transaction.application.create({
      data: {
        applicationTypeId: amendmentApplicationType,
      },
    });

    return await transaction.amendment.create({
      data: {
        ...data,
        id: application.id,
        applicationTypeId: amendmentApplicationType,
        demonstrationStatusId: "Approved" satisfies ApplicationStatus,
        statusId: newApplicationStatusId,
        currentPhaseId: conceptPhaseName,
      },
    });
  };

  return tx ? await insertInTransaction(tx) : await prisma().$transaction(insertInTransaction);
}

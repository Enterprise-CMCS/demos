import { Prisma, Renewal as PrismaRenewal } from "@prisma/client";
import { prisma } from "../../prismaClient";
import { validateCreateRenewalInput } from ".";
import { ApplicationStatus, ApplicationType, PhaseName } from "../../types";

const renewalApplicationType: ApplicationType = "Renewal";
const conceptPhaseName: PhaseName = "Concept";
const newApplicationStatusId: ApplicationStatus = "Pre-Submission";

export async function createRenewal(
  data: Pick<
    Prisma.RenewalUncheckedCreateInput,
    "demonstrationId" | "name" | "description" | "signatureLevelId"
  >
): Promise<PrismaRenewal> {
  return await prisma().$transaction(async (tx) => {
    await validateCreateRenewalInput(data, tx);

    const application = await tx.application.create({
      data: {
        applicationTypeId: renewalApplicationType,
      },
    });

    return await tx.renewal.create({
      data: {
        ...data,
        id: application.id,
        applicationTypeId: renewalApplicationType,
        demonstrationStatusId: "Approved" satisfies ApplicationStatus,
        statusId: newApplicationStatusId,
        currentPhaseId: conceptPhaseName,
      },
    });
  });
}

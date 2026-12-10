import { Amendment as PrismaAmendment } from "@prisma/client";
import { ContextUser } from "../../auth";
import { checkOptionalNotNullFields } from "../../errors/checkOptionalNotNullFields";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { prisma } from "../../prismaClient";
import { UpdateAmendmentInput } from "../../types";
import { parseAndValidateEffectiveAndExpirationDates } from "../applicationDate";
import { getAmendmentDataSource } from "./amendmentData";

export async function updateAmendment(
  id: string,
  input: UpdateAmendmentInput,
  user: ContextUser
): Promise<PrismaAmendment> {
  const { effectiveDate } = parseAndValidateEffectiveAndExpirationDates(input);
  checkOptionalNotNullFields(["name"], input);
  try {
    return await prisma().$transaction((tx) =>
      getAmendmentDataSource(user).editAmendment(
        id,
        {
          name: input.name,
          description: input.description,
          effectiveDate: effectiveDate,
          signatureLevelId: input.signatureLevel,
        },
        tx
      )
    );
  } catch (error) {
    handlePrismaError(error);
  }
}

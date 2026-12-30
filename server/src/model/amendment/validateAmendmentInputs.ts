import { ContextUser } from "../../auth";
import { cleanErrorsAndThrow } from "../../errors/cleanErrorsAndThrow";
import { PrismaTransactionClient } from "../../prismaClient";
import { checkDemonstrationStatus, getDemonstration } from "../demonstration";

export async function validateCreateAmendmentInput(
  input: { demonstrationId: string },
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<void> {
  const demonstration = await getDemonstration({ id: input.demonstrationId }, user, tx);

  const errors: (string | undefined)[] = [];
  errors.push(checkDemonstrationStatus(demonstration, "amendment"));
  cleanErrorsAndThrow(errors, "createAmendment", "CREATE_AMENDMENT_VALIDATION_FAILED");
}

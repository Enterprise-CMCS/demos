import { Amendment as PrismaAmendment } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function deleteAmendmentById(
  id: string,
  tx?: PrismaTransactionClient
): Promise<PrismaAmendment> {
  const deleteInTransaction = async (transaction: PrismaTransactionClient) => {
    // The application row must go first; a DB trigger blocks deleting the amendment while it exists
    await transaction.application.delete({ where: { id } });
    return await transaction.amendment.delete({ where: { id } });
  };

  return tx ? await deleteInTransaction(tx) : await prisma().$transaction(deleteInTransaction);
}

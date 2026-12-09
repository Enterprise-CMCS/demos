import { Amendment as PrismaAmendment, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function updateAmendmentById(
  id: string,
  data: Prisma.AmendmentUncheckedUpdateInput,
  tx?: PrismaTransactionClient
): Promise<PrismaAmendment> {
  const prismaClient = tx ?? prisma();
  return await prismaClient.amendment.update({ where: { id }, data });
}

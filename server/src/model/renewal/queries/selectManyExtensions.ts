import { Renewal as PrismaExtension, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function selectManyExtensions(
  where: Prisma.RenewalWhereInput,
  tx?: PrismaTransactionClient
): Promise<PrismaExtension[]> {
  const prismaClient = tx ?? prisma();
  return await prismaClient.renewal.findMany({ where });
}

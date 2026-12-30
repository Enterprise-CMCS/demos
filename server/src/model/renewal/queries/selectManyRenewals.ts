import { Renewal as PrismaRenewal, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function selectManyRenewals(
  where: Prisma.RenewalWhereInput,
  tx?: PrismaTransactionClient
): Promise<PrismaRenewal[]> {
  const prismaClient = tx ?? prisma();
  return await prismaClient.renewal.findMany({ where });
}

import { Renewal as PrismaRenewal, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function selectRenewal(
  where: Prisma.RenewalWhereInput,
  tx?: PrismaTransactionClient
): Promise<PrismaRenewal | null> {
  const prismaClient = tx ?? prisma();
  return prismaClient.renewal.findAtMostOne({ where });
}

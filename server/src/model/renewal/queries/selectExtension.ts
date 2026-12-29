import { Renewal as PrismaExtension, Prisma } from "@prisma/client";
import { prisma, PrismaTransactionClient } from "../../../prismaClient";

export async function selectExtension(
  where: Prisma.RenewalWhereInput,
  tx?: PrismaTransactionClient
): Promise<PrismaExtension | null> {
  const prismaClient = tx ?? prisma();
  return prismaClient.renewal.findAtMostOne({ where });
}

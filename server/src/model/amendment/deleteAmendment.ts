import { Amendment as PrismaAmendment } from "@prisma/client";
import { ContextUser } from "../../auth";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { prisma } from "../../prismaClient";
import { getAmendmentDataSource } from "./amendmentData";

export async function deleteAmendment(id: string, user: ContextUser): Promise<PrismaAmendment> {
  try {
    return await prisma().$transaction((tx) => getAmendmentDataSource(user).removeAmendment(id, tx));
  } catch (error) {
    handlePrismaError(error);
  }
}

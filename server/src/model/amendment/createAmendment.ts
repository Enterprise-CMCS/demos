import { Amendment as PrismaAmendment } from "@prisma/client";
import { ContextUser } from "../../auth";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { prisma } from "../../prismaClient";
import { getAmendmentDataSource } from "./amendmentData";
import { InsertAmendmentInput } from "./queries";

export async function createAmendment(
  data: InsertAmendmentInput,
  user: ContextUser
): Promise<PrismaAmendment> {
  try {
    return await prisma().$transaction((tx) => getAmendmentDataSource(user).addAmendment(data, tx));
  } catch (error) {
    handlePrismaError(error);
  }
}

import { Prisma, Amendment as PrismaAmendment } from "@prisma/client";
import { GraphQLError } from "graphql";
import { buildAuthorizationFilter, PermissionFilters, ContextUser } from "../../auth";
import {
  deleteAmendmentById,
  insertAmendment,
  InsertAmendmentInput,
  selectAmendment,
  selectManyAmendments,
  updateAmendmentById,
} from "./queries";
import { PrismaTransactionClient } from "../../prismaClient";
import { isAStatePointOfContactAssociatedWithDemonstration } from "../demonstration/demonstrationData";
import { validateCreateAmendmentInput } from "./validateAmendmentInputs";
import { log } from "../../log";

export const isAStatePointOfContactAssociatedWithAmendment = (
  userId: string
): Prisma.AmendmentWhereInput => ({
  demonstration: isAStatePointOfContactAssociatedWithDemonstration(userId),
});

const getPermissionFilters = (userId: string) =>
  ({
    "View All Amendments": {
      NOT: {
        id: {
          in: [],
        },
      },
    },
    "View Amendments on Assigned Demonstrations":
      isAStatePointOfContactAssociatedWithAmendment(userId),
  }) satisfies PermissionFilters<Prisma.AmendmentWhereInput>;

const AMENDMENT_ACCESS_ERROR =
  "Requested Amendment not found or User does not have Permission to access it.";

export function getAmendmentDataSource(user: ContextUser) {
  async function selectAuthorizedAmendment(
    where: Prisma.AmendmentWhereInput,
    tx?: PrismaTransactionClient
  ): Promise<PrismaAmendment> {
    const authFilter = buildAuthorizationFilter<Prisma.AmendmentWhereInput>(
      user,
      getPermissionFilters
    );

    if (authFilter !== null) {
      const authorizedAmendment = await selectAmendment({ AND: [where, authFilter] }, tx);
      if (authorizedAmendment) {
        return authorizedAmendment;
      }
    }

    const amendment = await selectAmendment(where, tx);
    if (amendment) {
      log.warn(
        `User ${user.id} attempted to access Amendment ${amendment.id} without sufficient permissions.`
      );
    }

    throw new GraphQLError(AMENDMENT_ACCESS_ERROR, {
      extensions: {
        code: "AMENDMENT_NOT_FOUND_OR_FORBIDDEN",
      },
    });
  }

  return {
    getAmendment: (where: Prisma.AmendmentWhereInput, tx?: PrismaTransactionClient) =>
      selectAuthorizedAmendment(where, tx),
    getManyAmendments: async (
      where: Prisma.AmendmentWhereInput,
      tx?: PrismaTransactionClient
    ): Promise<PrismaAmendment[]> => {
      const authFilter = buildAuthorizationFilter<Prisma.AmendmentWhereInput>(
        user,
        getPermissionFilters
      );

      if (authFilter === null) {
        return [];
      }
      return await selectManyAmendments({ AND: [where, authFilter] }, tx);
    },
    addAmendment: async (
      data: InsertAmendmentInput,
      tx?: PrismaTransactionClient
    ): Promise<PrismaAmendment> => {
      await validateCreateAmendmentInput(data, user, tx);
      return await insertAmendment(data, tx);
    },
    editAmendment: async (
      id: string,
      data: Prisma.AmendmentUncheckedUpdateInput,
      tx?: PrismaTransactionClient
    ): Promise<PrismaAmendment> => {
      const amendment = await selectAuthorizedAmendment({ id }, tx);
      return await updateAmendmentById(amendment.id, data, tx);
    },
    removeAmendment: async (id: string, tx?: PrismaTransactionClient): Promise<PrismaAmendment> => {
      const amendment = await selectAuthorizedAmendment({ id }, tx);
      return await deleteAmendmentById(amendment.id, tx);
    },
  };
}

export type AmendmentDataSource = ReturnType<typeof getAmendmentDataSource>;

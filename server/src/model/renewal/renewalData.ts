import { Prisma, Renewal as PrismaRenewal } from "@prisma/client";
import { buildAuthorizationFilter, PermissionFilters, ContextUser } from "../../auth";
import { selectRenewal, selectManyRenewals } from "./queries";
import { PrismaTransactionClient } from "../../prismaClient";
import { isAStatePointOfContactAssociatedWithDemonstration } from "../demonstration/demonstrationData";
import { log } from "../../log";

export const isAStatePointOfContactAssociatedWithRenewal = (
  userId: string
): Prisma.RenewalWhereInput => ({
  demonstration: isAStatePointOfContactAssociatedWithDemonstration(userId),
});

const getPermissionFilters = (userId: string) =>
  ({
    "View All Renewals": {
      NOT: {
        id: {
          in: [],
        },
      },
    },
    "View Renewals on Assigned Demonstrations":
      isAStatePointOfContactAssociatedWithRenewal(userId),
  }) satisfies PermissionFilters<Prisma.RenewalWhereInput>;

export async function getRenewal(
  where: Prisma.RenewalWhereInput,
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<PrismaRenewal> {
  const authFilter = buildAuthorizationFilter<Prisma.RenewalWhereInput>(user, getPermissionFilters);

  if (authFilter !== null) {
    const authorizedRenewal = await selectRenewal(
      {
        AND: [where, authFilter],
      },
      tx
    );

    if (authorizedRenewal) {
      return authorizedRenewal;
    }
  }

  const renewal = await selectRenewal(where, tx);
  if (renewal) {
    log.warn(
      `User ${user.id} attempted to access Renewal ${renewal.id} without sufficient permissions.`
    );
  }

  throw new Error("Requested Renewal not found or User does not have Permission to view it.");
}
export async function getManyRenewals(
  where: Prisma.RenewalWhereInput,
  user: ContextUser,
  tx?: PrismaTransactionClient
): Promise<PrismaRenewal[]> {
  const authFilter = buildAuthorizationFilter<Prisma.RenewalWhereInput>(user, getPermissionFilters);

  if (authFilter === null) {
    return [];
  }
  return await selectManyRenewals(
    {
      AND: [where, authFilter],
    },
    tx
  );
}

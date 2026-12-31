import { Renewal as PrismaRenewal, Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthorizationFilter, ContextUser } from "../../auth";
import { buildAuthorizationFilter as buildRealAuthorizationFilter } from "../../auth/buildAuthorizationFilter";
import { getRenewal, getManyRenewals } from "./renewalData";
import { selectRenewal, selectManyRenewals } from "./queries";
import { log } from "../../log";

vi.mock("../../auth", () => ({
  buildAuthorizationFilter: vi.fn(),
}));

vi.mock("../../log", () => ({
  log: {
    warn: vi.fn(),
  },
}));

vi.mock("./queries", () => ({
  selectRenewal: vi.fn(),
  selectManyRenewals: vi.fn(),
}));

describe("renewalData", () => {
  const user: ContextUser = {
    id: "user-1",
    cognitoSubject: "sub-1",
    personTypeId: "demos-state-user",
    permissions: ["View Renewals on Assigned Demonstrations"],
  };

  const where: Prisma.RenewalWhereInput = {
    id: "renewal-1",
  };

  const authorizedWhereClause: Prisma.RenewalWhereInput = {
    demonstration: {
      demonstrationRoleAssignments: {
        some: {
          personId: user.id,
          roleId: "State Point of Contact",
        },
      },
    },
  };

  const authFilter = {
    OR: [authorizedWhereClause],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getRenewal", () => {
    it("throws not found error when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);
      vi.mocked(selectRenewal).mockResolvedValueOnce(null);

      await expect(getRenewal(where, user)).rejects.toThrow(
        "Requested Renewal not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectRenewal).toHaveBeenCalledExactlyOnceWith(where, undefined);
    });

    it("throws not found error when renewal is not found even if auth filter is applied", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectRenewal).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(getRenewal(where, user)).rejects.toThrow(
        "Requested Renewal not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledExactlyOnceWith(user, expect.any(Function));

      expect(selectRenewal).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectRenewal).toHaveBeenNthCalledWith(2, where, undefined);
    });

    it("logs a warning and throws not found error when renewal is found but user does not have permission to view it", async () => {
      const renewal = { id: "renewal-1" } as PrismaRenewal;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectRenewal).mockResolvedValueOnce(null).mockResolvedValueOnce(renewal);

      await expect(getRenewal(where, user)).rejects.toThrow(
        "Requested Renewal not found or User does not have Permission to view it."
      );

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectRenewal).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectRenewal).toHaveBeenNthCalledWith(2, where, undefined);
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to access Renewal ${renewal.id} without sufficient permissions.`
      );
    });

    it("returns the renewal when found and user has permission to view it", async () => {
      const renewal = { id: "renewal-1" } as PrismaRenewal;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectRenewal).mockResolvedValueOnce(renewal);

      const result = await getRenewal(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectRenewal).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(renewal);
    });

    it("passes transaction client to selectRenewal if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      const renewal = { id: "renewal-1" } as PrismaRenewal;
      vi.mocked(selectRenewal).mockResolvedValueOnce(renewal);

      await getRenewal(where, user, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectRenewal).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });

  describe("getManyRenewals", () => {
    it("uses the renamed all-renewals permission for unrestricted access", async () => {
      vi.mocked(buildAuthorizationFilter).mockImplementation(buildRealAuthorizationFilter);
      vi.mocked(selectManyRenewals).mockResolvedValueOnce([]);

      await getManyRenewals(where, { ...user, permissions: ["View All Renewals"] });

      expect(selectManyRenewals).toHaveBeenCalledExactlyOnceWith(
        { AND: [where, { OR: [{ NOT: { id: { in: [] } } }] }] },
        undefined
      );
    });

    it("limits the renamed assigned-renewals permission to the user's demonstrations", async () => {
      vi.mocked(buildAuthorizationFilter).mockImplementation(buildRealAuthorizationFilter);
      vi.mocked(selectManyRenewals).mockResolvedValueOnce([]);

      await getManyRenewals(where, user);

      expect(selectManyRenewals).toHaveBeenCalledExactlyOnceWith(
        { AND: [where, { OR: [authorizedWhereClause] }] },
        undefined
      );
    });

    it("does not query renewals when the user has no renewal permission", async () => {
      vi.mocked(buildAuthorizationFilter).mockImplementation(buildRealAuthorizationFilter);

      await expect(getManyRenewals(where, { ...user, permissions: [] })).resolves.toEqual([]);
      expect(selectManyRenewals).not.toHaveBeenCalled();
    });

    it("returns an empty array when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);

      const result = await getManyRenewals(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyRenewals).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("queries for many renewals with the authorization filter applied", async () => {
      const renewals = [{ id: "renewal-1" }, { id: "renewal-2" }] as PrismaRenewal[];
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectManyRenewals).mockResolvedValueOnce(renewals);

      const result = await getManyRenewals(where, user);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectManyRenewals).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(renewals);
    });

    it("passes transaction client to selectManyRenewals if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);

      await getManyRenewals(where, user, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyRenewals).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });
});

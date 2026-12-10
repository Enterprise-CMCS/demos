import { Amendment as PrismaAmendment, Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildAuthorizationFilter, ContextUser } from "../../auth";
import { getAmendmentDataSource } from "./amendmentData";
import {
  deleteAmendmentById,
  insertAmendment,
  selectAmendment,
  selectManyAmendments,
  updateAmendmentById,
} from "./queries";
import { validateCreateAmendmentInput } from "./validateAmendmentInputs";
import { log } from "../../log";

vi.mock("../../auth", () => ({
  buildAuthorizationFilter: vi.fn(),
}));

vi.mock("../../log", () => ({
  log: {
    warn: vi.fn(),
  },
}));

vi.mock("../demonstration/demonstrationData", () => ({
  isAStatePointOfContactAssociatedWithDemonstration: vi.fn(),
}));

vi.mock("./validateAmendmentInputs", () => ({
  validateCreateAmendmentInput: vi.fn(),
}));

vi.mock("./queries", () => ({
  selectAmendment: vi.fn(),
  selectManyAmendments: vi.fn(),
  insertAmendment: vi.fn(),
  updateAmendmentById: vi.fn(),
  deleteAmendmentById: vi.fn(),
}));

const ACCESS_ERROR = "Requested Amendment not found or User does not have Permission to access it.";

describe("amendmentData", () => {
  const user: ContextUser = {
    id: "user-1",
    cognitoSubject: "sub-1",
    personTypeId: "demos-state-user",
    permissions: ["View Amendments on Assigned Demonstrations"],
  };
  const { getAmendment, getManyAmendments, addAmendment, editAmendment, removeAmendment } =
    getAmendmentDataSource(user);

  const where: Prisma.AmendmentWhereInput = {
    id: "amendment-1",
  };

  const authorizedWhereClause: Prisma.AmendmentWhereInput = {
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

  it("binds each data source to its own user and forwards the transaction", async () => {
    const otherUser: ContextUser = { ...user, id: "user-2" };
    const first = getAmendmentDataSource(user);
    const second = getAmendmentDataSource(otherUser);
    const tx = {} as Parameters<typeof first.getManyAmendments>[1];
    vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
    vi.mocked(selectManyAmendments).mockResolvedValue([]);

    await first.getManyAmendments(where, tx);
    await second.getManyAmendments(where);

    expect(buildAuthorizationFilter).toHaveBeenNthCalledWith(1, user, expect.any(Function));
    expect(buildAuthorizationFilter).toHaveBeenNthCalledWith(2, otherUser, expect.any(Function));
    expect(selectManyAmendments).toHaveBeenNthCalledWith(1, { AND: [where, authFilter] }, tx);
    expect(selectManyAmendments).toHaveBeenNthCalledWith(2, { AND: [where, authFilter] }, undefined);
  });

  describe("getAmendment", () => {
    it("throws not found error when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);
      vi.mocked(selectAmendment).mockResolvedValueOnce(null);

      await expect(getAmendment(where)).rejects.toThrow(ACCESS_ERROR);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectAmendment).toHaveBeenCalledExactlyOnceWith(where, undefined);
    });

    it("throws not found error when amendment is not found even if auth filter is applied", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValueOnce(null).mockResolvedValueOnce(null);

      await expect(getAmendment(where)).rejects.toThrow(ACCESS_ERROR);

      expect(buildAuthorizationFilter).toHaveBeenCalledExactlyOnceWith(user, expect.any(Function));

      expect(selectAmendment).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectAmendment).toHaveBeenNthCalledWith(2, where, undefined);
    });

    it("throws a GraphQLError with the same code whether the amendment is missing or forbidden", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValue(authFilter);
      const expectedError = {
        message: ACCESS_ERROR,
        extensions: { code: "AMENDMENT_NOT_FOUND_OR_FORBIDDEN" },
      };

      vi.mocked(selectAmendment).mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      await expect(getAmendment(where)).rejects.toMatchObject(expectedError);

      vi.mocked(selectAmendment)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "amendment-1" } as PrismaAmendment);
      await expect(getAmendment(where)).rejects.toMatchObject(expectedError);
    });

    it("logs a warning and throws not found error when amendment is found but user does not have permission to view it", async () => {
      const amendment = { id: "amendment-1" } as PrismaAmendment;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValueOnce(null).mockResolvedValueOnce(amendment);

      await expect(getAmendment(where)).rejects.toThrow(ACCESS_ERROR);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectAmendment).toHaveBeenNthCalledWith(
        1,
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(selectAmendment).toHaveBeenNthCalledWith(2, where, undefined);
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to access Amendment ${amendment.id} without sufficient permissions.`
      );
    });

    it("returns the amendment when found and user has permission to view it", async () => {
      const amendment = { id: "amendment-1" } as PrismaAmendment;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValueOnce(amendment);

      const result = await getAmendment(where);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectAmendment).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(amendment);
    });

    it("passes transaction client to selectAmendment if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      const amendment = { id: "amendment-1" } as PrismaAmendment;
      vi.mocked(selectAmendment).mockResolvedValueOnce(amendment);

      await getAmendment(where, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectAmendment).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });

  describe("getManyAmendments", () => {
    it("returns an empty array when authorization filter returns null", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(null);

      const result = await getManyAmendments(where);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyAmendments).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it("queries for many amendments with the authorization filter applied", async () => {
      const amendments = [{ id: "amendment-1" }, { id: "amendment-2" }] as PrismaAmendment[];
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectManyAmendments).mockResolvedValueOnce(amendments);

      const result = await getManyAmendments(where);

      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(buildAuthorizationFilter).toHaveBeenCalledWith(user, expect.any(Function));
      expect(selectManyAmendments).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        undefined
      );
      expect(result).toBe(amendments);
    });

    it("passes transaction client to selectManyAmendments if provided", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);

      await getManyAmendments(where, mockTransactionClient);
      expect(buildAuthorizationFilter).toHaveBeenCalledOnce();
      expect(selectManyAmendments).toHaveBeenCalledExactlyOnceWith(
        {
          AND: [where, authFilter],
        },
        mockTransactionClient
      );
    });
  });

  describe("addAmendment", () => {
    const data = {
      demonstrationId: "demonstration-1",
      name: "New amendment",
    };

    it("validates for the user and then inserts, in that order", async () => {
      const inserted = { id: "amendment-1" } as PrismaAmendment;
      vi.mocked(insertAmendment).mockResolvedValueOnce(inserted);

      const result = await addAmendment(data);

      expect(validateCreateAmendmentInput).toHaveBeenCalledExactlyOnceWith(data, user, undefined);
      expect(insertAmendment).toHaveBeenCalledExactlyOnceWith(data, undefined);
      expect(result).toBe(inserted);
      expect(vi.mocked(validateCreateAmendmentInput).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(insertAmendment).mock.invocationCallOrder[0]
      );
    });

    it("passes the transaction client to the validation and the insert", async () => {
      const mockTransactionClient = {} as any;

      await addAmendment(data, mockTransactionClient);

      expect(validateCreateAmendmentInput).toHaveBeenCalledExactlyOnceWith(
        data,
        user,
        mockTransactionClient
      );
      expect(insertAmendment).toHaveBeenCalledExactlyOnceWith(data, mockTransactionClient);
    });

    it("does not insert if validation fails, including if the user cannot access the parent", async () => {
      const validationError = new Error("Not accessible or not approved");
      vi.mocked(validateCreateAmendmentInput).mockRejectedValueOnce(validationError);

      await expect(addAmendment(data)).rejects.toThrow(validationError);

      expect(insertAmendment).not.toHaveBeenCalled();
    });
  });

  describe.each([
    {
      name: "editAmendment",
      run: (tx?: any) => editAmendment("amendment-1", { name: "New name" }, tx),
      write: updateAmendmentById,
      expectedWriteArgs: (tx?: any) => ["amendment-1", { name: "New name" }, tx],
    },
    {
      name: "removeAmendment",
      run: (tx?: any) => removeAmendment("amendment-1", tx),
      write: deleteAmendmentById,
      expectedWriteArgs: (tx?: any) => ["amendment-1", tx],
    },
  ])("$name", ({ run, write, expectedWriteArgs }) => {
    it("performs the write on the amendment the user is authorized for", async () => {
      const amendment = { id: "amendment-1" } as PrismaAmendment;
      const written = { id: "amendment-1", name: "result" } as PrismaAmendment;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValueOnce(amendment);
      vi.mocked(write).mockResolvedValueOnce(written);

      const result = await run();

      expect(selectAmendment).toHaveBeenCalledExactlyOnceWith(
        { AND: [{ id: "amendment-1" }, authFilter] },
        undefined
      );
      expect(write).toHaveBeenCalledExactlyOnceWith(...expectedWriteArgs());
      expect(result).toBe(written);
    });

    it("passes the transaction client to the select and the write", async () => {
      const mockTransactionClient = {} as any;
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValueOnce({ id: "amendment-1" } as PrismaAmendment);

      await run(mockTransactionClient);

      expect(selectAmendment).toHaveBeenCalledExactlyOnceWith(
        { AND: [{ id: "amendment-1" }, authFilter] },
        mockTransactionClient
      );
      expect(write).toHaveBeenCalledExactlyOnceWith(...expectedWriteArgs(mockTransactionClient));
    });

    it("does not write and logs a warning if the amendment exists but the user is not authorized", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: "amendment-1" } as PrismaAmendment);

      await expect(run()).rejects.toThrow(ACCESS_ERROR);

      expect(write).not.toHaveBeenCalled();
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        `User ${user.id} attempted to access Amendment amendment-1 without sufficient permissions.`
      );
    });

    it("does not write or log if the amendment does not exist", async () => {
      vi.mocked(buildAuthorizationFilter).mockReturnValueOnce(authFilter);
      vi.mocked(selectAmendment).mockResolvedValue(null);

      await expect(run()).rejects.toThrow(ACCESS_ERROR);

      expect(write).not.toHaveBeenCalled();
      expect(log.warn).not.toHaveBeenCalled();
    });
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "../../../prismaClient";
import { selectDemonstration } from "../../demonstration/queries/selectDemonstration";
import { selectAmendment } from "../../amendment/queries/selectAmendment";
import { selectExtension } from "../../extension/queries/selectExtension";
import { getApplication } from "./getApplication";

vi.mock("../../../prismaClient", () => ({ prisma: vi.fn() }));
vi.mock("../../demonstration/queries/selectDemonstration", () => ({
  selectDemonstration: vi.fn()
}));
vi.mock("../../amendment/queries/selectAmendment", () => ({
  selectAmendment: vi.fn()
}));
vi.mock("../../extension/queries/selectExtension", () => ({
  selectExtension: vi.fn()
}));

describe("getApplication", () => {
  const applicationId = "8167c039-9c08-4203-b7d2-9e35ec156993";
  const client = { application: { findUnique: vi.fn() } };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(client as never);
  });

  it.each([
    ["Demonstration", selectDemonstration],
    ["Amendment", selectAmendment],
    ["Extension", selectExtension]
  ] as const)("dispatches a known %s type without a type lookup", async (type, select) => {
    const record = { id: applicationId };
    vi.mocked(select).mockResolvedValue(record as never);
    const result = await getApplication(applicationId, {
      applicationTypeId: type
    });
    expect(result).toBe(record);
    expect(select).toHaveBeenCalledExactlyOnceWith({ id: applicationId }, undefined);
    expect(client.application.findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ["Demonstration", selectDemonstration],
    ["Amendment", selectAmendment],
    ["Extension", selectExtension]
  ] as const)(
    "looks up and dispatches an unknown %s type using the transaction",
    async (type, select) => {
      const transaction = {
        application: {
          findUnique: vi.fn().mockResolvedValue({ applicationTypeId: type })
        }
      };
      const record = { id: applicationId };
      vi.mocked(select).mockResolvedValue(record as never);
      const result = await getApplication(applicationId, {
        tx: transaction as never
      });
      expect(result).toBe(record);
      expect(transaction.application.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { id: applicationId },
        select: { applicationTypeId: true }
      });
      expect(select).toHaveBeenCalledExactlyOnceWith({ id: applicationId }, transaction);
      expect(client.application.findUnique).not.toHaveBeenCalled();
    }
  );

  it("reports an unavailable subtype as not found", async () => {
    vi.mocked(selectAmendment).mockResolvedValue(null);
    await expect(getApplication(applicationId, { applicationTypeId: "Amendment" })).rejects.toThrow(
      `Application of type Amendment with ID ${applicationId} not found`
    );
  });

  it("passes the transaction when the type is known", async () => {
    const transaction = {};
    const record = { id: applicationId };
    vi.mocked(selectDemonstration).mockResolvedValue(record as never);
    expect(
      await getApplication(applicationId, {
        applicationTypeId: "Demonstration",
        tx: transaction as never
      })
    ).toBe(record);
    expect(selectDemonstration).toHaveBeenCalledExactlyOnceWith({ id: applicationId }, transaction);
  });

  it("reports a missing application without a type-specific error", async () => {
    client.application.findUnique.mockResolvedValue(null);
    await expect(getApplication(applicationId)).rejects.toThrow(
      `Application with ID ${applicationId} not found`
    );
  });

  it("reports an unsupported stored application type", async () => {
    client.application.findUnique.mockResolvedValue({
      applicationTypeId: "Unexpected"
    });
    await expect(getApplication(applicationId)).rejects.toThrow(
      "Unknown application type Unexpected"
    );
  });
});

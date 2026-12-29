import { describe, it, expect, vi, beforeEach } from "vitest";
import { PrismaApplication } from ".";
import { ApplicationType } from "../../types";
import { applicationResolvers } from "./applicationResolvers";

vi.mock("../../prismaClient.js", () => ({
  prisma: vi.fn(),
}));

const testHandlePrismaError = new Error("Test handlePrismaError!");
vi.mock("../../errors/handlePrismaError.js", () => ({
  handlePrismaError: vi.fn(() => {
    throw testHandlePrismaError;
  }),
}));

vi.mock("../applicationPhase", () => ({
  getFinishedApplicationPhaseIds: vi.fn(),
}));

describe("applicationResolvers", () => {
  const testDemonstrationApplicationTypeId: ApplicationType = "Demonstration";

  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe("application.__resolveType", () => {
    it("should resolve the application type", async () => {
      const input: Partial<PrismaApplication> = {
        applicationTypeId: testDemonstrationApplicationTypeId,
      };
      const result = applicationResolvers.Application.__resolveType(input as PrismaApplication);
      expect(result).toBe(testDemonstrationApplicationTypeId);
    });

    it("resolves the stored extension discriminator as Renewal", () => {
      const input = { applicationTypeId: "Extension" } as PrismaApplication;
      expect(applicationResolvers.Application.__resolveType(input)).toBe("Renewal");
    });

    it("resolves the renewal discriminator as Renewal", () => {
      const input = { applicationTypeId: "Renewal" } as PrismaApplication;
      expect(applicationResolvers.Application.__resolveType(input)).toBe("Renewal");
    });
  });
});

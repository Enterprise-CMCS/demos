import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  __createDemonstration,
  __updateDemonstration,
  deleteDemonstration,
  demonstrationResolvers,
} from "./demonstrationResolvers";
import {
  ApplicationStatus,
  ApplicationType,
  ClearanceLevel,
  CreateDemonstrationInput,
  GrantLevel,
  PersonType,
  PhaseName,
  Role,
  SdgDivision,
  SignatureLevel,
  UpdateDemonstrationInput,
} from "../../types";
import {
  Amendment as PrismaAmendment,
  ApplicationPhase as PrismaApplicationPhase,
  ApplicationTagSuggestion as PrismaApplicationTagSuggestion,
  Demonstration as PrismaDemonstration,
  Document as PrismaDocument,
  Extension as PrismaExtension,
  Person as PrismaPerson,
  State as PrismaState,
} from "@prisma/client";
import { TZDate } from "@date-fns/tz";

// Mock imports
import { prisma } from "../../prismaClient";
import { checkOptionalNotNullFields } from "../../errors/checkOptionalNotNullFields";
import { handlePrismaError } from "../../errors/handlePrismaError";
import {
  checkInputDateIsStartOfDay,
  checkInputDateIsEndOfDay,
} from "../applicationDate/checkInputDateFunctions";
import {
  deleteApplication,
  getApplication,
  // None of these are tested but need to be exported to avoid mocking issues
} from "../application";
import {
  parseLocalDateToEasternTZDate,
  EasternTZDate,
  formatDateToPlainDate,
} from "../../dateUtilities";
import { getDemonstration, getManyDemonstrations } from "./demonstrationData";
import { ContextUser, GraphQLContext } from "../../auth";
import { createDataSources } from "../../context";
import { Loaders } from "../../loaders";
import { ApplicationTagAssignmentQueryResult } from "../applicationTagAssignment/queries";
import { DemonstrationTypeTagAssignmentQueryResult } from "../demonstrationTypeTagAssignment/queries";
import { DemonstrationRoleAssignmentQueryResult } from "../demonstrationRoleAssignment/queries";
import { checkPersonEligibleForDemonstrationRole } from "../demonstrationRoleAssignment/checkPersonEligibleForDemonstrationRole";

vi.mock("../../prismaClient", () => ({
  prisma: vi.fn(),
}));

vi.mock("./demonstrationData", () => ({
  getDemonstration: vi.fn(),
  getManyDemonstrations: vi.fn(),
}));

vi.mock("../application", () => ({
  getApplication: vi.fn(),
  deleteApplication: vi.fn(),
}));

vi.mock("../../errors/checkOptionalNotNullFields", () => ({
  checkOptionalNotNullFields: vi.fn(),
}));

const testHandlePrismaError = new Error("Test handlePrismaError!");
vi.mock("../../errors/handlePrismaError", () => ({
  handlePrismaError: vi.fn(() => {
    throw testHandlePrismaError;
  }),
}));

vi.mock("../applicationDate/checkInputDateFunctions", () => ({
  checkInputDateIsStartOfDay: vi.fn(),
  checkInputDateIsEndOfDay: vi.fn(),
}));

vi.mock("../../dateUtilities", () => ({
  parseLocalDateToEasternTZDate: vi.fn(),
  formatDateToPlainDate: vi.fn(),
}));

vi.mock("./determineDemonstrationTypeStatus", () => ({
  determineDemonstrationTypeStatus: vi.fn(),
}));

vi.mock("../demonstrationRoleAssignment/checkPersonEligibleForDemonstrationRole", () => ({
  checkPersonEligibleForDemonstrationRole: vi.fn(),
}));

describe("demonstrationResolvers", () => {
  const regularMocks = {
    primaryDemonstrationRoleAssignment: {
      findUniqueOrThrow: vi.fn(),
    },
  };
  const transactionMocks = {
    application: {
      create: vi.fn(),
    },
    demonstration: {
      create: vi.fn(),
      update: vi.fn(),
    },
    person: {
      findUnique: vi.fn(),
    },
    demonstrationRoleAssignment: {
      create: vi.fn(),
      upsert: vi.fn(),
    },
    primaryDemonstrationRoleAssignment: {
      create: vi.fn(),
      upsert: vi.fn(),
    },
  };
  const mockTransaction = {
    application: {
      create: transactionMocks.application.create,
    },
    demonstration: {
      create: transactionMocks.demonstration.create,
      update: transactionMocks.demonstration.update,
    },
    person: {
      findUnique: transactionMocks.person.findUnique,
    },
    demonstrationRoleAssignment: {
      create: transactionMocks.demonstrationRoleAssignment.create,
      upsert: transactionMocks.demonstrationRoleAssignment.upsert,
    },
    primaryDemonstrationRoleAssignment: {
      create: transactionMocks.primaryDemonstrationRoleAssignment.create,
      upsert: transactionMocks.primaryDemonstrationRoleAssignment.upsert,
    },
  };
  const mockPrismaClient = {
    $transaction: vi.fn((callback) => callback(mockTransaction)),
    primaryDemonstrationRoleAssignment: {
      findUniqueOrThrow: regularMocks.primaryDemonstrationRoleAssignment.findUniqueOrThrow,
    },
  };
  const mockUser = {} as unknown as ContextUser;
  const mockLoaders = {
    stateById: { load: vi.fn() },
    personById: { load: vi.fn() },
    deliverablesByDemonstrationId: { load: vi.fn() },
    documentsByApplicationId: { load: vi.fn() },
    amendmentsByDemonstrationId: { load: vi.fn() },
    extensionsByDemonstrationId: { load: vi.fn() },
    phasesByApplicationId: { load: vi.fn() },
    rolesByDemonstrationId: { load: vi.fn() },
    primaryProjectOfficerAssignmentsByDemonstrationId: { load: vi.fn() },
    tagAssignmentsByApplicationId: { load: vi.fn() },
    suggestedTagsByApplicationId: { load: vi.fn() },
    demonstrationTypeAssignmentsByDemonstrationId: { load: vi.fn() },
  } as unknown as Loaders;
  const mockContext: GraphQLContext = {
    user: mockUser,
    loaders: mockLoaders,
    dataSources: createDataSources(mockUser),
  };

  type TestValues = {
    demonstrationId: string;
    userId: string;
    stateId: string;
    applicationTypeId: ApplicationType;
    demonstrationName: string;
    demonstrationDescription: string;
    sdgDivisionId: SdgDivision;
    signatureLevelId: SignatureLevel;
    personTypeId: PersonType;
    newApplicationStatusId: ApplicationStatus;
    newApplicationPhaseId: PhaseName;
    projectOfficerRole: Role;
    demonstrationGrantLevelId: GrantLevel;
    plainDate: string;
    easternTZDate: EasternTZDate;
  };
  const testValues: TestValues = {
    demonstrationId: "8167c039-9c08-4203-b7d2-9e35ec156993",
    userId: "e382a1de-ada0-4432-8f8a-4600b9e6373a",
    stateId: "OH",
    applicationTypeId: "Demonstration",
    demonstrationName: "The Demonstration",
    demonstrationDescription: "A description of a demonstration",
    sdgDivisionId: "Division of Eligibility and Coverage Demonstrations",
    signatureLevelId: "OA",
    personTypeId: "demos-cms-user",
    newApplicationStatusId: "Pre-Submission",
    newApplicationPhaseId: "Concept",
    projectOfficerRole: "Project Officer",
    demonstrationGrantLevelId: "Demonstration",
    plainDate: "2025-01-01",
    easternTZDate: {
      isEasternTZDate: true,
      easternTZDate: new TZDate(2025, 1, 1, 0, 0, 0, 0, "America/New_York"),
    },
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(prisma).mockReturnValue(mockPrismaClient as any);
    // Note: this line is necessary because resetAllMocks() clears the implementation each time
    mockPrismaClient.$transaction.mockImplementation((callback) => callback(mockTransaction));
  });

  describe("Query.demonstration", () => {
    it("delegates to `demonstrationData.getDemonstration`", async () => {
      await demonstrationResolvers.Query.demonstration(undefined, { id: "abc123" }, mockContext);
      expect(getDemonstration).toHaveBeenCalledExactlyOnceWith({ id: "abc123" }, mockUser);
    });
  });

  describe("Query.demonstrations", () => {
    it("delegates to `demonstrationData.getManyDemonstrations`", async () => {
      await demonstrationResolvers.Query.demonstrations(undefined, {}, mockContext);
      expect(getManyDemonstrations).toHaveBeenCalledExactlyOnceWith({}, mockUser);
    });
  });

  describe("Demonstration.documents", () => {
    it("delegates to the documentsByApplicationId loader", async () => {
      const documents = [{ id: "doc1" }] as PrismaDocument[];
      vi.mocked(mockLoaders.documentsByApplicationId.load).mockResolvedValue(documents);
      const result = await demonstrationResolvers.Demonstration.documents(
        { id: "abc123" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.documentsByApplicationId.load).toHaveBeenCalledExactlyOnceWith("abc123");
      expect(result).toBe(documents);
    });
  });

  describe("Demonstration.amendments", () => {
    it("delegates to the amendmentsByDemonstrationId loader", async () => {
      const amendments = [{ id: "amendment1" }] as PrismaAmendment[];
      vi.mocked(mockLoaders.amendmentsByDemonstrationId.load).mockResolvedValue(amendments);
      const result = await demonstrationResolvers.Demonstration.amendments(
        { id: "demonstrationId" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.amendmentsByDemonstrationId.load).toHaveBeenCalledExactlyOnceWith(
        "demonstrationId"
      );
      expect(result).toBe(amendments);
    });
  });

  describe("Demonstration.extensions", () => {
    it("delegates to the extensionsByDemonstrationId loader", async () => {
      const extensions = [{ id: "extension1" }] as PrismaExtension[];
      vi.mocked(mockLoaders.extensionsByDemonstrationId.load).mockResolvedValue(extensions);
      const result = await demonstrationResolvers.Demonstration.extensions(
        { id: "demonstrationId" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.extensionsByDemonstrationId.load).toHaveBeenCalledExactlyOnceWith(
        "demonstrationId"
      );
      expect(result).toBe(extensions);
    });
  });

  describe("Demonstration.phases", () => {
    it("delegates to the phasesByApplicationId loader", async () => {
      const phases = [{ phaseId: "phase1" }] as unknown as PrismaApplicationPhase[];
      vi.mocked(mockLoaders.phasesByApplicationId.load).mockResolvedValue(phases);
      const result = await demonstrationResolvers.Demonstration.phases(
        { id: "demonstrationId" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.phasesByApplicationId.load).toHaveBeenCalledExactlyOnceWith(
        "demonstrationId"
      );
      expect(result).toBe(phases);
    });
  });

  describe("Demonstration.effectivePlainDate", () => {
    it("defers to formatDateToPlainDate", () => {
      const demonstration = {
        effectiveDate: new Date("2026-09-24 00:00:00.000 -0400"),
      } as Partial<PrismaDemonstration>;

      demonstrationResolvers.Demonstration.effectivePlainDate(demonstration as PrismaDemonstration);
      expect(formatDateToPlainDate).toHaveBeenCalledWith(demonstration.effectiveDate);
    });

    it("returns null when effectiveDate is null", () => {
      const demonstration = {
        effectiveDate: null,
      } as Partial<PrismaDemonstration>;
      const result = demonstrationResolvers.Demonstration.effectivePlainDate(
        demonstration as PrismaDemonstration
      );
      expect(result).toBeNull();
    });
  });

  describe("Demonstration.expirationPlainDate", () => {
    it("defers to formatDateToPlainDate", () => {
      const demonstration = {
        expirationDate: new Date("2026-09-24 23:59:59.999 -0400"),
      } as Partial<PrismaDemonstration>;

      demonstrationResolvers.Demonstration.expirationPlainDate(
        demonstration as PrismaDemonstration
      );
      expect(formatDateToPlainDate).toHaveBeenCalledWith(demonstration.expirationDate);
    });

    it("returns null when expirationDate is null", () => {
      const demonstration = {
        expirationDate: null,
      } as Partial<PrismaDemonstration>;
      const result = demonstrationResolvers.Demonstration.expirationPlainDate(
        demonstration as PrismaDemonstration
      );
      expect(result).toBeNull();
    });
  });

  describe("Demonstration.tags", () => {
    it("maps the tagAssignmentsByApplicationId loader result", async () => {
      vi.mocked(mockLoaders.tagAssignmentsByApplicationId.load).mockResolvedValue([
        {
          tag: {
            tagNameId: "Tag1",
            statusId: "Approved",
          },
        },
        {
          tag: {
            tagNameId: "Tag2",
            statusId: "Unapproved",
          },
        },
      ] as ApplicationTagAssignmentQueryResult[]);

      const result = await demonstrationResolvers.Demonstration.tags(
        { id: "abc123" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.tagAssignmentsByApplicationId.load).toHaveBeenCalledExactlyOnceWith(
        "abc123"
      );
      expect(result).toEqual([
        {
          tagName: "Tag1",
          approvalStatus: "Approved",
        },
        {
          tagName: "Tag2",
          approvalStatus: "Unapproved",
        },
      ]);
    });
  });

  describe("Demonstration.applicationTagSuggestions", () => {
    it("maps the suggestedTagsByApplicationId loader result", async () => {
      vi.mocked(mockLoaders.suggestedTagsByApplicationId.load).mockResolvedValue([
        {
          value: "Suggestion1",
        },
        {
          value: "Suggestion2",
        },
      ] as PrismaApplicationTagSuggestion[]);

      const result = await demonstrationResolvers.Demonstration.suggestedApplicationTags(
        { id: "abc123" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.suggestedTagsByApplicationId.load).toHaveBeenCalledExactlyOnceWith(
        "abc123"
      );
      expect(result).toEqual(["Suggestion1", "Suggestion2"]);
    });
  });

  describe("Demonstration.demonstrationTypes", () => {
    it("maps the demonstrationTypeAssignmentsByDemonstrationId loader result", async () => {
      vi.mocked(mockLoaders.demonstrationTypeAssignmentsByDemonstrationId.load).mockResolvedValue([
        {
          tagNameId: "Tag1",
          tag: {
            statusId: "Approved",
          },
          effectiveDate: new Date("2026-09-24 00:00:00.000 -0400"),
          expirationDate: new Date("2027-09-24 23:59:59.000 -0400"),
        },
        {
          tagNameId: "Tag2",
          tag: {
            statusId: "Unapproved",
          },
          effectiveDate: new Date("2026-09-25 00:00:00.000 -0400"),
          expirationDate: new Date("2027-09-25 23:59:59.999 -0400"),
        },
      ] as DemonstrationTypeTagAssignmentQueryResult[]);

      vi.mocked(formatDateToPlainDate)
        .mockReturnValueOnce("2026-09-24")
        .mockReturnValueOnce("2027-09-24")
        .mockReturnValueOnce("2026-09-25")
        .mockReturnValueOnce("2027-09-25");

      const result = await demonstrationResolvers.Demonstration.demonstrationTypes(
        { id: "abc123" } as PrismaDemonstration,
        undefined,
        mockContext
      );

      expect(
        mockLoaders.demonstrationTypeAssignmentsByDemonstrationId.load
      ).toHaveBeenCalledExactlyOnceWith("abc123");

      expect(formatDateToPlainDate).toHaveBeenNthCalledWith(
        1,
        new Date("2026-09-24 00:00:00.000 -0400")
      );
      expect(formatDateToPlainDate).toHaveBeenNthCalledWith(
        2,
        new Date("2027-09-24 23:59:59.000 -0400")
      );
      expect(formatDateToPlainDate).toHaveBeenNthCalledWith(
        3,
        new Date("2026-09-25 00:00:00.000 -0400")
      );
      expect(formatDateToPlainDate).toHaveBeenNthCalledWith(
        4,
        new Date("2027-09-25 23:59:59.999 -0400")
      );

      expect(result).toEqual([
        {
          demonstrationTypeName: "Tag1",
          approvalStatus: "Approved",
          effectiveDate: new Date("2026-09-24 00:00:00.000 -0400"),
          effectivePlainDate: "2026-09-24",
          expirationDate: new Date("2027-09-24 23:59:59.000 -0400"),
          expirationPlainDate: "2027-09-24",
        },
        {
          demonstrationTypeName: "Tag2",
          approvalStatus: "Unapproved",
          effectiveDate: new Date("2026-09-25 00:00:00.000 -0400"),
          effectivePlainDate: "2026-09-25",
          expirationDate: new Date("2027-09-25 23:59:59.999 -0400"),
          expirationPlainDate: "2027-09-25",
        },
      ]);
    });
  });

  describe("Demonstration.roles", () => {
    it("delegates to the rolesByDemonstrationId loader", async () => {
      const roles = [
        { demonstrationId: "demonstrationId" },
      ] as DemonstrationRoleAssignmentQueryResult[];
      vi.mocked(mockLoaders.rolesByDemonstrationId.load).mockResolvedValue(roles);
      const result = await demonstrationResolvers.Demonstration.roles(
        { id: "demonstrationId" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.rolesByDemonstrationId.load).toHaveBeenCalledExactlyOnceWith(
        "demonstrationId"
      );
      expect(result).toBe(roles);
    });
  });

  describe("Demonstration.primaryProjectOfficer", () => {
    it("loads the primary project officer assignment then the person via loaders", async () => {
      vi.mocked(
        mockLoaders.primaryProjectOfficerAssignmentsByDemonstrationId.load
      ).mockResolvedValue([{ personId: "personId" }] as DemonstrationRoleAssignmentQueryResult[]);
      const person = { id: "personId" } as PrismaPerson;
      vi.mocked(mockLoaders.personById.load).mockResolvedValue(person);

      const result = await demonstrationResolvers.Demonstration.primaryProjectOfficer(
        { id: "demonstrationId" } as PrismaDemonstration,
        undefined,
        mockContext
      );

      expect(
        mockLoaders.primaryProjectOfficerAssignmentsByDemonstrationId.load
      ).toHaveBeenCalledExactlyOnceWith("demonstrationId");
      expect(mockLoaders.personById.load).toHaveBeenCalledExactlyOnceWith("personId");
      expect(result).toBe(person);
    });
  });

  describe("Demonstration.state", () => {
    it("delegates to the stateById loader", async () => {
      const mockState = { id: "NC" } as PrismaState;
      vi.mocked(mockLoaders.stateById.load).mockResolvedValue(mockState);
      const result = await demonstrationResolvers.Demonstration.state(
        { stateId: "NC" } as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(mockLoaders.stateById.load).toHaveBeenCalledExactlyOnceWith("NC");
      expect(result).toBe(mockState);
    });
  });

  describe("Demonstration.currentPhaseName", () => {
    it("returns currentPhaseId", () => {
      const demonstration = {
        currentPhaseId: "Application Intake" satisfies PhaseName,
      } as PrismaDemonstration;

      const result = demonstrationResolvers.Demonstration.currentPhaseName(demonstration);
      expect(result).toBe(demonstration.currentPhaseId);
    });
  });

  describe("Demonstration.signatureLevel", () => {
    it("returns signatureLevelId", () => {
      const demonstration = {
        signatureLevelId: "OA" satisfies SignatureLevel,
      } as PrismaDemonstration;

      const result = demonstrationResolvers.Demonstration.signatureLevel(demonstration);
      expect(result).toBe(demonstration.signatureLevelId);
    });
  });

  describe("Demonstration.sdgDivision", () => {
    it("returns sdgDivisionId", () => {
      const demonstration = {
        sdgDivisionId: "Division of Eligibility and Coverage Demonstrations" satisfies SdgDivision,
      } as PrismaDemonstration;

      const result = demonstrationResolvers.Demonstration.sdgDivision(demonstration);
      expect(result).toBe(demonstration.sdgDivisionId);
    });
  });

  describe("Demonstration.status", () => {
    it("return statusId", () => {
      const demonstration = {
        statusId: "Pre-Submission" satisfies ApplicationStatus,
      } as PrismaDemonstration;

      const result = demonstrationResolvers.Demonstration.status(demonstration);
      expect(result).toBe(demonstration.statusId);
    });
  });

  describe("Demonstration.clearanceLevel", () => {
    it("returns clearanceLevelId", () => {
      const demonstration = {
        clearanceLevelId: "COMMs" satisfies ClearanceLevel,
      } as PrismaDemonstration;

      const result = demonstrationResolvers.Demonstration.clearanceLevel(demonstration);
      expect(result).toBe(demonstration.clearanceLevelId);
    });
  });

  describe("Demonstration.chipId", () => {
    it("returns null if no CHIP demonstration type is present", async () => {
      vi.mocked(mockLoaders.demonstrationTypeAssignmentsByDemonstrationId.load).mockResolvedValue(
        []
      );
      const demonstration: Partial<PrismaDemonstration> = {
        id: testValues.demonstrationId,
        chipId: "21-W-99999/10",
      };

      const result = await demonstrationResolvers.Demonstration.chipId(
        demonstration as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(
        mockLoaders.demonstrationTypeAssignmentsByDemonstrationId.load
      ).toHaveBeenCalledExactlyOnceWith(testValues.demonstrationId);
      expect(result).toBeNull();
    });

    it("returns the CHIP ID if a CHIP demonstration type is present", async () => {
      vi.mocked(mockLoaders.demonstrationTypeAssignmentsByDemonstrationId.load).mockResolvedValue([
        {
          demonstrationId: testValues.demonstrationId,
          tagNameId: "Children's Health Insurance Program (CHIP)",
        },
      ] as DemonstrationTypeTagAssignmentQueryResult[]);
      const demonstration: Partial<PrismaDemonstration> = {
        id: testValues.demonstrationId,
        chipId: "21-W-99999/10",
      };

      const result = await demonstrationResolvers.Demonstration.chipId(
        demonstration as PrismaDemonstration,
        undefined,
        mockContext
      );
      expect(result).toBe(demonstration.chipId);
    });
  });

  describe("__createDemonstration", () => {
    it("should create a new application and demonstration in a transaction", async () => {
      transactionMocks.application.create.mockResolvedValueOnce({
        id: testValues.demonstrationId,
        applicationTypeId: testValues.applicationTypeId,
      });
      transactionMocks.person.findUnique.mockResolvedValueOnce({
        personTypeId: testValues.personTypeId,
      });

      const testInput: { input: CreateDemonstrationInput } = {
        input: {
          name: testValues.demonstrationName,
          projectOfficerUserId: testValues.userId,
          stateId: testValues.stateId,
          description: testValues.demonstrationDescription,
          sdgDivision: testValues.sdgDivisionId,
        },
      };

      const expectedCalls = [
        {
          data: {
            applicationTypeId: testValues.applicationTypeId,
          },
        },
        {
          data: {
            id: testValues.demonstrationId,
            applicationTypeId: testValues.applicationTypeId,
            name: testValues.demonstrationName,
            description: testValues.demonstrationDescription,
            sdgDivisionId: testValues.sdgDivisionId,
            statusId: testValues.newApplicationStatusId,
            signatureLevelId: testValues.signatureLevelId,
            stateId: testValues.stateId,
            currentPhaseId: testValues.newApplicationPhaseId,
          },
        },
        {
          where: {
            id: testValues.userId,
          },
          select: {
            personTypeId: true,
          },
        },
        {
          data: {
            demonstrationId: testValues.demonstrationId,
            personId: testValues.userId,
            personTypeId: testValues.personTypeId,
            roleId: testValues.projectOfficerRole,
            stateId: testValues.stateId,
            grantLevelId: testValues.demonstrationGrantLevelId,
          },
        },
        {
          data: {
            demonstrationId: testValues.demonstrationId,
            personId: testValues.userId,
            roleId: testValues.projectOfficerRole,
          },
        },
      ];
      await __createDemonstration(undefined, testInput);
      expect(transactionMocks.application.create).toHaveBeenCalledExactlyOnceWith(expectedCalls[0]);
      expect(transactionMocks.demonstration.create).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[1]
      );
      expect(transactionMocks.person.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCalls[2]);
      expect(transactionMocks.demonstrationRoleAssignment.create).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[3]
      );
      expect(
        transactionMocks.primaryDemonstrationRoleAssignment.create
      ).toHaveBeenCalledExactlyOnceWith(expectedCalls[4]);
      expect(getApplication).toHaveBeenCalledExactlyOnceWith(testValues.demonstrationId, {
        applicationTypeId: testValues.applicationTypeId,
      });
      expect(handlePrismaError).not.toHaveBeenCalled();
      expect(checkPersonEligibleForDemonstrationRole).toHaveBeenCalledExactlyOnceWith(
        testValues.userId,
        testValues.projectOfficerRole,
        mockTransaction
      );
    });

    it("should trim the demonstration name and description when creating", async () => {
      transactionMocks.application.create.mockResolvedValueOnce({
        id: testValues.demonstrationId,
        applicationTypeId: testValues.applicationTypeId,
      });
      transactionMocks.person.findUnique.mockResolvedValueOnce({
        personTypeId: testValues.personTypeId,
      });

      const testInput: { input: CreateDemonstrationInput } = {
        input: {
          name: `  ${testValues.demonstrationName}  `,
          projectOfficerUserId: testValues.userId,
          stateId: testValues.stateId,
          description: `  ${testValues.demonstrationDescription}  `,
          sdgDivision: testValues.sdgDivisionId,
        },
      };

      await __createDemonstration(undefined, testInput);

      expect(transactionMocks.demonstration.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: testValues.demonstrationName,
            description: testValues.demonstrationDescription,
          }),
        })
      );
    });

    it("should throw if the requested person does not exist", async () => {
      transactionMocks.application.create.mockResolvedValueOnce({
        id: testValues.demonstrationId,
        applicationTypeId: testValues.applicationTypeId,
      });
      transactionMocks.person.findUnique.mockResolvedValueOnce(null);

      const testInput: { input: CreateDemonstrationInput } = {
        input: {
          name: testValues.demonstrationName,
          projectOfficerUserId: testValues.userId,
          stateId: testValues.stateId,
          description: testValues.demonstrationDescription,
          sdgDivision: testValues.sdgDivisionId,
        },
      };

      const expectedCalls = [
        {
          data: {
            applicationTypeId: testValues.applicationTypeId,
          },
        },
        {
          data: {
            id: testValues.demonstrationId,
            applicationTypeId: testValues.applicationTypeId,
            name: testValues.demonstrationName,
            description: testValues.demonstrationDescription,
            sdgDivisionId: testValues.sdgDivisionId,
            signatureLevelId: testValues.signatureLevelId,
            statusId: testValues.newApplicationStatusId,
            stateId: testValues.stateId,
            currentPhaseId: testValues.newApplicationPhaseId,
          },
        },
        {
          where: {
            id: testValues.userId,
          },
          select: {
            personTypeId: true,
          },
        },
      ];
      await expect(__createDemonstration(undefined, testInput)).rejects.toThrowError(
        testHandlePrismaError
      );
      expect(transactionMocks.application.create).toHaveBeenCalledExactlyOnceWith(expectedCalls[0]);
      expect(transactionMocks.demonstration.create).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[1]
      );
      expect(transactionMocks.person.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCalls[2]);
      expect(transactionMocks.demonstrationRoleAssignment.create).not.toHaveBeenCalled();
      expect(transactionMocks.primaryDemonstrationRoleAssignment.create).not.toHaveBeenCalled();
      expect(getApplication).not.toHaveBeenCalled();
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(
        new Error(`Person with id ${testValues.userId} not found.`)
      );
    });
  });

  describe("__updateDemonstration", () => {
    const testInput: { id: string; input: UpdateDemonstrationInput } = {
      id: testValues.demonstrationId,
      input: {
        name: testValues.demonstrationName,
      },
    };
    const expectedCheckOptionalNotNullFieldList = ["name", "projectOfficerUserId"];

    it("should call update on the demonstration in a transaction", async () => {
      const expectedCall = {
        where: {
          id: testValues.demonstrationId,
        },
        data: {
          name: testValues.demonstrationName,
        },
      };

      await __updateDemonstration(undefined, testInput);

      expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
        expectedCheckOptionalNotNullFieldList,
        testInput.input
      );
      expect(transactionMocks.demonstration.update).toHaveBeenCalledExactlyOnceWith(expectedCall);
      expect(handlePrismaError).not.toHaveBeenCalled();
    });

    it("should trim the demonstration name and description when updating", async () => {
      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          name: `  ${testValues.demonstrationName}  `,
          description: `  ${testValues.demonstrationDescription}  `,
        },
      };

      await __updateDemonstration(undefined, testInput);

      expect(transactionMocks.demonstration.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: testValues.demonstrationName,
            description: testValues.demonstrationDescription,
          }),
        })
      );
    });

    it("should not touch the person tables if no update to project officer is requested", async () => {
      await __updateDemonstration(undefined, testInput);

      expect(transactionMocks.person.findUnique).not.toHaveBeenCalled();
      expect(transactionMocks.demonstrationRoleAssignment.upsert).not.toHaveBeenCalled();
      expect(transactionMocks.primaryDemonstrationRoleAssignment.upsert).not.toHaveBeenCalled();
      expect(checkPersonEligibleForDemonstrationRole).not.toHaveBeenCalled();
    });

    it("should update the project officer in a transaction if included", async () => {
      transactionMocks.demonstration.update.mockResolvedValueOnce({
        stateId: testValues.stateId,
      });
      transactionMocks.person.findUnique.mockResolvedValueOnce({
        personTypeId: testValues.personTypeId,
      });

      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          projectOfficerUserId: testValues.userId,
        },
      };

      const expectedCalls = [
        {
          where: {
            id: testValues.demonstrationId,
          },
          data: {
            undefined,
          },
        },
        {
          where: {
            id: testValues.userId,
          },
          select: {
            personTypeId: true,
          },
        },
        {
          where: {
            personId_demonstrationId_roleId: {
              demonstrationId: testValues.demonstrationId,
              personId: testValues.userId,
              roleId: testValues.projectOfficerRole,
            },
          },
          update: {},
          create: {
            demonstrationId: testValues.demonstrationId,
            personId: testValues.userId,
            personTypeId: testValues.personTypeId,
            roleId: testValues.projectOfficerRole,
            stateId: testValues.stateId,
            grantLevelId: testValues.demonstrationGrantLevelId,
          },
        },
        {
          where: {
            demonstrationId_roleId: {
              demonstrationId: testValues.demonstrationId,
              roleId: testValues.projectOfficerRole,
            },
          },
          update: {
            personId: testValues.userId,
          },
          create: {
            demonstrationId: testValues.demonstrationId,
            personId: testValues.userId,
            roleId: testValues.projectOfficerRole,
          },
        },
      ];

      await __updateDemonstration(undefined, testInput);

      expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
        expectedCheckOptionalNotNullFieldList,
        testInput.input
      );
      expect(transactionMocks.demonstration.update).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[0]
      );
      expect(transactionMocks.person.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCalls[1]);
      expect(transactionMocks.demonstrationRoleAssignment.upsert).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[2]
      );
      expect(
        transactionMocks.primaryDemonstrationRoleAssignment.upsert
      ).toHaveBeenCalledExactlyOnceWith(expectedCalls[3]);
      expect(handlePrismaError).not.toHaveBeenCalled();
      expect(checkPersonEligibleForDemonstrationRole).toHaveBeenCalledExactlyOnceWith(
        testValues.userId,
        testValues.projectOfficerRole,
        mockTransaction
      );
    });

    it("should throw if the requested person does not exist", async () => {
      transactionMocks.demonstration.update.mockResolvedValueOnce({
        stateId: testValues.stateId,
      });
      transactionMocks.person.findUnique.mockResolvedValueOnce(null);

      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          projectOfficerUserId: testValues.userId,
        },
      };

      const expectedCalls = [
        {
          where: {
            id: testValues.demonstrationId,
          },
          data: {
            undefined,
          },
        },
        {
          where: {
            id: testValues.userId,
          },
          select: {
            personTypeId: true,
          },
        },
      ];

      await expect(__updateDemonstration(undefined, testInput)).rejects.toThrowError(
        testHandlePrismaError
      );

      expect(transactionMocks.demonstration.update).toHaveBeenCalledExactlyOnceWith(
        expectedCalls[0]
      );
      expect(transactionMocks.person.findUnique).toHaveBeenCalledExactlyOnceWith(expectedCalls[1]);
      expect(transactionMocks.demonstrationRoleAssignment.upsert).not.toHaveBeenCalled();
      expect(transactionMocks.primaryDemonstrationRoleAssignment.upsert).not.toHaveBeenCalled();
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(
        new Error(`Person with id ${testValues.userId} not found.`)
      );
    });

    it("should not parse or check input dates if they don't exist", async () => {
      await __updateDemonstration(undefined, testInput);

      expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
      expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
    });

    it("should not parse or check input dates if they are null, but should pass them through", async () => {
      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          name: testValues.demonstrationName,
          effectivePlainDate: null,
          expirationPlainDate: null,
        },
      };
      const expectedCall = {
        where: {
          id: testValues.demonstrationId,
        },
        data: {
          name: testValues.demonstrationName,
          effectiveDate: null,
          expirationDate: null,
        },
      };

      await __updateDemonstration(undefined, testInput);
      expect(checkOptionalNotNullFields).toHaveBeenCalledExactlyOnceWith(
        expectedCheckOptionalNotNullFieldList,
        testInput.input
      );
      expect(transactionMocks.demonstration.update).toHaveBeenCalledExactlyOnceWith(expectedCall);
      expect(parseLocalDateToEasternTZDate).not.toHaveBeenCalled();
      expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
      expect(handlePrismaError).not.toHaveBeenCalled();
    });

    it("should parse and check effective date if it is provided", async () => {
      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          effectivePlainDate: testValues.plainDate,
        },
      };
      vi.mocked(parseLocalDateToEasternTZDate).mockReturnValueOnce(testValues.easternTZDate);

      await __updateDemonstration(undefined, testInput);
      expect(parseLocalDateToEasternTZDate).toHaveBeenCalledExactlyOnceWith(
        testValues.plainDate,
        "Start of Day"
      );
      expect(checkInputDateIsStartOfDay).toHaveBeenCalledExactlyOnceWith(
        "effectiveDate",
        testValues.easternTZDate
      );
      expect(checkInputDateIsEndOfDay).not.toHaveBeenCalled();
    });

    it("should parse and check expiration date if it is provided", async () => {
      const testInput: { id: string; input: UpdateDemonstrationInput } = {
        id: testValues.demonstrationId,
        input: {
          expirationPlainDate: testValues.plainDate,
        },
      };
      vi.mocked(parseLocalDateToEasternTZDate).mockReturnValueOnce(testValues.easternTZDate);

      await __updateDemonstration(undefined, testInput);
      expect(parseLocalDateToEasternTZDate).toHaveBeenCalledExactlyOnceWith(
        testValues.plainDate,
        "End of Day"
      );
      expect(checkInputDateIsStartOfDay).not.toHaveBeenCalled();
      expect(checkInputDateIsEndOfDay).toHaveBeenCalledExactlyOnceWith(
        "expirationDate",
        testValues.easternTZDate
      );
    });

    it("should properly handle an error if it occurs", async () => {
      const testError = new Error("Database connection failed");
      transactionMocks.demonstration.update.mockRejectedValueOnce(testError);
      await expect(__updateDemonstration(undefined, testInput)).rejects.toThrowError(
        testHandlePrismaError
      );
      expect(handlePrismaError).toHaveBeenCalledExactlyOnceWith(testError);
    });
  });

  describe("deleteDemonstration", () => {
    const testInput = {
      id: testValues.demonstrationId,
    };

    it("should call the delete function on the correct ID", async () => {
      await deleteDemonstration(undefined, testInput);
      expect(deleteApplication).toHaveBeenCalledExactlyOnceWith(
        testValues.demonstrationId,
        testValues.applicationTypeId,
        mockTransaction
      );
    });
  });
});

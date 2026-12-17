import { Deliverable as PrismaDeliverable, Document as PrismaDocument } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContextUser, GraphQLContext } from "../../auth";
import { createLoaders } from "../../loaders";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { selectManyDeliverables } from "../deliverable/queries/selectManyDeliverables";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";
import { documentExportResolvers } from "./documentExportResolvers";

vi.mock("../deliverable/queries/selectManyDeliverables", () => ({
  selectManyDeliverables: vi.fn(),
}));
vi.mock("../document/queries/selectManyDocuments", () => ({
  selectManyDocuments: vi.fn(),
}));
vi.mock("../../services/documentExportQueue", () => ({
  enqueueDocumentExport: vi.fn(),
}));

const user: ContextUser = {
  id: "user-1",
  cognitoSubject: "subject-1",
  personTypeId: "demos-state-user",
  permissions: [
    "Read Deliverables",
    "View Deliverables on Assigned Demonstrations",
    "View Documents on Assigned Deliverables",
  ],
};

const context: GraphQLContext = { user, loaders: createLoaders(user) };
const timestamp = new Date("2026-12-17T00:00:00Z");
const deliverable: PrismaDeliverable = {
  id: "deliverable-1",
  name: "Deliverable",
  deliverableTypeId: "Other",
  demonstrationId: "demonstration-1",
  demonstrationStatusId: "Approved",
  statusId: "Submitted",
  cmsOwnerUserId: "cms-user-1",
  cmsOwnerPersonTypeId: "demos-cms-user",
  dueDate: timestamp,
  dueDateTypeId: "Standard",
  expectedToBeSubmitted: true,
  createdAt: timestamp,
  updatedAt: timestamp,
};
const document: PrismaDocument = {
  id: "document-1",
  name: "Document",
  description: null,
  s3Path: "documents/document-1",
  ownerUserId: "user-1",
  documentTypeId: "Other",
  applicationId: "demonstration-1",
  phaseId: null,
  deliverableId: deliverable.id,
  deliverableTypeId: deliverable.deliverableTypeId,
  deliverableIsCmsAttachedFile: false,
  deliverableSubmissionActionId: null,
  deliverableSubmissionActionTypeId: null,
  createdAt: timestamp,
  updatedAt: timestamp,
  isMigratedFromPmda: false,
};

const generateDocumentExport = documentExportResolvers.Mutation.generateDocumentExport;

describe("generateDocumentExport", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(selectManyDeliverables).mockResolvedValue([deliverable]);
    vi.mocked(selectManyDocuments).mockResolvedValue([document]);
    vi.mocked(enqueueDocumentExport).mockResolvedValue("message-1");
  });

  it("queues all accessible documents, trims the name, deduplicates IDs, and returns the archive UUID", async () => {
    vi.mocked(selectManyDeliverables).mockResolvedValue([
      deliverable,
      { ...deliverable, id: "deliverable-2" },
    ]);
    vi.mocked(selectManyDocuments).mockResolvedValue([
      document,
      { ...document, id: "cms-document", deliverableIsCmsAttachedFile: true },
      {
        ...document,
        id: "prior-submission-document",
        deliverableId: "deliverable-2",
        deliverableSubmissionActionId: "prior-submission",
      },
      document,
    ]);

    const id = await generateDocumentExport(
      undefined,
      {
        name: "  Selected deliverables  ",
        deliverableIds: [deliverable.id, "deliverable-2", deliverable.id],
      },
      context
    );

    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    );
    expect(enqueueDocumentExport).toHaveBeenCalledExactlyOnceWith({
      documentExportId: id,
      name: "Selected deliverables",
      ownerUserId: user.id,
      documentIds: ["document-1", "cms-document", "prior-submission-document"],
    });
    expect(selectManyDeliverables).toHaveBeenCalledExactlyOnceWith(
      {
        AND: [
          { id: { in: [deliverable.id, "deliverable-2"] } },
          {
            OR: [
              {
                demonstration: {
                  demonstrationRoleAssignments: {
                    some: {
                      personId: user.id,
                      roleId: "State Point of Contact",
                    },
                  },
                },
              },
            ],
          },
        ],
      },
      undefined
    );
    expect(selectManyDocuments).toHaveBeenCalledExactlyOnceWith(
      {
        AND: [
          { deliverableId: { in: [deliverable.id, "deliverable-2"] } },
          {
            OR: [
              {
                deliverable: {
                  demonstration: {
                    demonstrationRoleAssignments: {
                      some: {
                        personId: user.id,
                        roleId: "State Point of Contact",
                      },
                    },
                  },
                },
              },
            ],
          },
        ],
      },
      undefined
    );
  });

  it.each([
    { name: " \t ", deliverableIds: [deliverable.id] },
    { name: "Archive", deliverableIds: [] },
  ])("rejects empty input before looking up documents: %j", async (args) => {
    await expect(generateDocumentExport(undefined, args, context)).rejects.toThrow();
    expect(selectManyDeliverables).not.toHaveBeenCalled();
    expect(selectManyDocuments).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects the entire request when any deliverable is missing or unauthorized", async () => {
    await expect(
      generateDocumentExport(
        undefined,
        {
          name: "Archive",
          deliverableIds: [deliverable.id, "unavailable-deliverable"],
        },
        context
      )
    ).rejects.toThrow("Requested Deliverable not found or User does not have Permission");
    expect(selectManyDocuments).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects a user without deliverable access without querying unfiltered deliverables", async () => {
    await expect(
      generateDocumentExport(
        undefined,
        { name: "Archive", deliverableIds: [deliverable.id] },
        { ...context, user: { ...user, permissions: ["Read Deliverables"] } }
      )
    ).rejects.toThrow("Requested Deliverable not found or User does not have Permission");
    expect(selectManyDeliverables).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("rejects an empty accessible document list", async () => {
    vi.mocked(selectManyDocuments).mockResolvedValue([]);
    await expect(
      generateDocumentExport(
        undefined,
        { name: "Archive", deliverableIds: [deliverable.id] },
        context
      )
    ).rejects.toThrow("No accessible documents");
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("does not bypass document permissions when the user can view the deliverable", async () => {
    await expect(
      generateDocumentExport(
        undefined,
        { name: "Archive", deliverableIds: [deliverable.id] },
        {
          ...context,
          user: {
            ...user,
            permissions: ["Read Deliverables", "View All Deliverables"],
          },
        }
      )
    ).rejects.toThrow("No accessible documents");
    expect(selectManyDocuments).not.toHaveBeenCalled();
    expect(enqueueDocumentExport).not.toHaveBeenCalled();
  });

  it("propagates queue failures rather than returning an archive ID", async () => {
    vi.mocked(enqueueDocumentExport).mockRejectedValue(new Error("Queue unavailable"));
    await expect(
      generateDocumentExport(
        undefined,
        { name: "Archive", deliverableIds: [deliverable.id] },
        context
      )
    ).rejects.toThrow("Queue unavailable");
  });
});

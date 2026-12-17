import { randomUUID } from "node:crypto";
import { GraphQLContext } from "../../auth";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { log } from "../../log";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { NonEmptyString } from "../../types";
import { getManyDeliverables } from "../deliverable/deliverableData";
import { getManyDocuments } from "../document/documentData";

export const documentExportResolvers = {
  Mutation: {
    generateDocumentExport: async (
      parent: unknown,
      args: { name: NonEmptyString; deliverableIds: string[] },
      context: GraphQLContext
    ): Promise<string> => {
      try {
        const name = args.name.trim();
        if (!name) {
          throw new Error("Document export name must not be empty or only whitespace.");
        }

        const deliverableIds = [...new Set(args.deliverableIds)];
        if (deliverableIds.length === 0) {
          throw new Error(
            "At least one deliverable is required to generate a document export."
          );
        }

        const deliverables = await getManyDeliverables(
          { id: { in: deliverableIds } },
          context.user
        );
        if (deliverables.length !== deliverableIds.length) {
          log.warn(
            { userId: context.user.id },
            "Document export requested with missing or unauthorized deliverables."
          );
          throw new Error(
            "Requested Deliverable not found or User does not have Permission to view it."
          );
        }

        const documents = await getManyDocuments(
          { deliverableId: { in: deliverableIds } },
          context.user
        );
        const documentIds = [...new Set(documents.map((document) => document.id))];
        if (documentIds.length === 0) {
          throw new Error(
            "No accessible documents were found for the requested deliverables."
          );
        }

        const documentExportId = randomUUID();
        await enqueueDocumentExport({
          documentExportId,
          name,
          ownerUserId: context.user.id,
          documentIds,
        });
        return documentExportId;
      } catch (error) {
        handlePrismaError(error);
      }
    },
  },
};

import { DocumentExport as PrismaDocumentExport } from "@prisma/client";
import { getS3Adapter } from "../../adapters";
import { GraphQLContext } from "../../auth";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { log } from "../../log";
import { prisma } from "../../prismaClient";
import { enqueueDocumentExport } from "../../services/documentExportQueue";
import { NonEmptyString } from "../../types";
import { selectManyDeliverables } from "../deliverable/queries/selectManyDeliverables";
import { selectManyDocuments } from "../document/queries/selectManyDocuments";

type DocumentExportParent = {
  id: string;
  name?: string;
  s3Path?: string | null;
};

export const documentExportResolvers = {
  Query: {
    documentExport: async (
      parent: unknown,
      args: { id: string }
    ): Promise<PrismaDocumentExport> => {
      try {
        return await prisma().documentExport.findUniqueOrThrow({
          where: { id: args.id },
        });
      } catch (error) {
        handlePrismaError(error);
      }
    },
  },
  Mutation: {
    exportDocuments: async (
      parent: unknown,
      args: { fileName: NonEmptyString; deliverableIds: string[] },
      context: GraphQLContext
    ): Promise<{ id: string; presignedDownloadUrl: null; statusId: string }> => {
      try {
        const fileName = args.fileName.trim();
        if (!fileName) {
          throw new Error("Document export file name must not be empty or only whitespace.");
        }

        const deliverableIds = [...new Set(args.deliverableIds)];
        if (deliverableIds.length === 0) {
          throw new Error(
            "At least one deliverable is required to generate a document export."
          );
        }

        const deliverables = await selectManyDeliverables({
          id: { in: deliverableIds },
        });
        if (deliverables.length !== deliverableIds.length) {
          log.warn(
            { userId: context.user.id },
            "Document export requested with missing or deleted deliverables."
          );
          throw new Error("Requested Deliverable not found.");
        }

        const documents = await selectManyDocuments({
          deliverableId: { in: deliverableIds },
        });
        const documentsToExport = Array.from(
          new Map(
            documents.map(({ id, s3Path }) => [id, { id, s3Path }])
          ).values()
        );
        if (documentsToExport.length === 0) {
          throw new Error(
            "No documents were found for the requested deliverables."
          );
        }

        const documentExport = await prisma().documentExport.create({
          data: {
            name: fileName,
            s3Path: null,
            ownerUserId: context.user.id,
            statusId: "Pending",
          },
        });
        const documentExportId = documentExport.id;
        const s3Path = `exports/${documentExportId}`;

        try {
          await enqueueDocumentExport({
            documentExportId,
            s3Path,
            documents: documentsToExport,
          });
        } catch (error) {
          try {
            await prisma().documentExport.update({
              where: { id: documentExportId },
              data: { statusId: "Failed" },
            });
          } catch (updateError) {
            log.error(
              { documentExportId, error: updateError },
              "Failed to mark document export as failed after queue submission error."
            );
          }
          throw error;
        }

        return {
          id: documentExportId,
          presignedDownloadUrl: null,
          statusId: documentExport.statusId,
        };
      } catch (error) {
        handlePrismaError(error);
      }
    },
  },
  DocumentExport: {
    presignedDownloadUrl: (
      parent: DocumentExportParent,
      args: unknown,
      context: GraphQLContext
    ): Promise<string | null> => {
      if (!parent.s3Path) {
        return Promise.resolve(null);
      }

      log.info(
        {
          userId: context.user.id,
          documentExportId: parent.id,
          s3Path: parent.s3Path,
          type: "documentExport.download.presigned",
        },
        "Presigned download URL generated for document export"
      );
      return getS3Adapter().getPresignedDownloadUrl(parent.s3Path, parent.name, {
        disposition: "attachment",
      });
    },
  },
};

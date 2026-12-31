import { DocumentExport as PrismaDocumentExport } from "@prisma/client";
import { getS3Adapter } from "../../adapters";
import { GraphQLContext } from "../../auth";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { prisma } from "../../prismaClient";
import { NonEmptyString } from "../../types";
import { selectManyDeliverables } from "../deliverable/queries/selectManyDeliverables";
import { startDocumentExport, StartDocumentExportResult } from "./startDocumentExport";
import { validateExportDocumentsInput } from "./validateExportDocumentsInput";

type DocumentExportParent = Pick<PrismaDocumentExport, "id" | "name" | "s3Path">;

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
    ): Promise<StartDocumentExportResult> => {
      try {
        const fileName = args.fileName.trim();
        const deliverableIds = [...new Set(args.deliverableIds)];
        const deliverables = await selectManyDeliverables({
          id: { in: deliverableIds },
        });
        validateExportDocumentsInput(fileName, deliverableIds, deliverables);

        return await startDocumentExport(fileName, context.user.id, deliverables);
      } catch (error) {
        handlePrismaError(error);
      }
    },
  },
  DocumentExport: {
    presignedDownloadUrl: (parent: DocumentExportParent): Promise<string | null> => {
      if (!parent.s3Path) {
        return Promise.resolve(null);
      }

      return getS3Adapter().getPresignedDownloadUrl(parent.s3Path, parent.name, {
        disposition: "attachment",
      });
    },
  },
};

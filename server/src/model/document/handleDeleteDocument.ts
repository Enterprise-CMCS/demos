import { Prisma, Document as PrismaDocument } from "@prisma/client";
import { PrismaTransactionClient } from "../../prismaClient";
import { deleteDocument } from "./queries/deleteDocument";
import { BN_WORKBOOK_DOCUMENT_TYPE } from "../../constants";
import { deleteBudgetNeutralityWorkbook } from "../budgetNeutralityWorkbook/queries";
import { deleteDocumentExportsForDocument } from "../documentExport/deleteDocumentExportsForDocument";

export type DeletedDocument = {
  document: PrismaDocument;
  archiveKeys: string[];
};

export async function handleDeleteDocument(
  where: Prisma.DocumentWhereUniqueInput,
  tx: PrismaTransactionClient
): Promise<DeletedDocument> {
  const archiveKeys = await deleteDocumentExportsForDocument(where, tx);
  const document = await deleteDocument(where, tx);
  if (document.documentTypeId === BN_WORKBOOK_DOCUMENT_TYPE) {
    await deleteBudgetNeutralityWorkbook({ id: document.id }, tx);
  }
  return { document, archiveKeys };
}

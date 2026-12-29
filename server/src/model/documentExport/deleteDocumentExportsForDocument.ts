import { Prisma } from "@prisma/client";
import { PrismaTransactionClient } from "../../prismaClient";

export async function deleteDocumentExportsForDocument(
  documentWhere: Prisma.DocumentWhereUniqueInput,
  tx: PrismaTransactionClient
): Promise<string[]> {
  const documentExports = await tx.documentExport.findMany({
    where: { documents: { some: { document: documentWhere } } },
    select: { id: true, s3Path: true },
  });
  const documentExportIds = documentExports.map(({ id }) => id);

  await tx.documentExportDocument.deleteMany({
    where: { documentExportId: { in: documentExportIds } },
  });
  await tx.documentExport.deleteMany({ where: { id: { in: documentExportIds } } });

  return documentExports.flatMap(({ s3Path }) => (s3Path ? [s3Path] : []));
}

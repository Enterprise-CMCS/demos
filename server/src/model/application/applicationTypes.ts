import {
  Demonstration as PrismaDemonstration,
  Amendment as PrismaAmendment,
  Renewal as PrismaExtension,
} from "@prisma/client";

export type PrismaApplication = PrismaDemonstration | PrismaAmendment | PrismaExtension;

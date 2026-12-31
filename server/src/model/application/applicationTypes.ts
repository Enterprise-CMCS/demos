import {
  Demonstration as PrismaDemonstration,
  Amendment as PrismaAmendment,
  Renewal as PrismaRenewal,
} from "@prisma/client";

export type PrismaApplication = PrismaDemonstration | PrismaAmendment | PrismaRenewal;

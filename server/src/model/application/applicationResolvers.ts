import { setApplicationClearanceLevel, PrismaApplication } from ".";
import { ApplicationType } from "../../types";

export const applicationResolvers = {
  Mutation: {
    setApplicationClearanceLevel: setApplicationClearanceLevel,
  },
  Application: {
    __resolveType: (
      parent: PrismaApplication
    ): Exclude<ApplicationType, "Extension"> | "Renewal" =>
      parent.applicationTypeId === "Extension"
        ? "Renewal"
        : (parent.applicationTypeId as Exclude<ApplicationType, "Extension">),
  },
};

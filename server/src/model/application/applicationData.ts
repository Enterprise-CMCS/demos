import { Prisma } from "@prisma/client";
import { isAStatePointOfContactAssociatedWithAmendment } from "../amendment/amendmentData";
import { isAStatePointOfContactAssociatedWithDemonstration } from "../demonstration/demonstrationData";
import { isAStatePointOfContactAssociatedWithExtension } from "../renewal/extensionData";

export const isAStatePointOfContactAssociatedWithApplication = (
  userId: string
): Prisma.ApplicationWhereInput => ({
  OR: [
    {
      demonstration: isAStatePointOfContactAssociatedWithDemonstration(userId),
    },
    {
      amendment: isAStatePointOfContactAssociatedWithAmendment(userId),
    },
    {
      renewal: isAStatePointOfContactAssociatedWithExtension(userId),
    },
  ],
});

import {
  ApplicationPhase as PrismaApplicationPhase,
  Demonstration as PrismaDemonstration,
  Document as PrismaDocument,
  Renewal as PrismaRenewal,
} from "@prisma/client";
import { prisma } from "../../prismaClient";
import {
  ApplicationStatus,
  ClearanceLevel,
  CreateRenewalInput,
  PhaseName,
  SignatureLevel,
  Tag,
  TagStatus,
  UiPathResultStatus,
  UpdateRenewalInput,
} from "../../types";
import { checkOptionalNotNullFields } from "../../errors/checkOptionalNotNullFields";
import { handlePrismaError } from "../../errors/handlePrismaError";
import { parseAndValidateEffectiveAndExpirationDates } from "../applicationDate";
import { deleteApplication } from "../application";
import { getDemonstration } from "../demonstration";
import { GraphQLContext } from "../../auth";
import { getRenewal } from "./renewalData";
import { getManyDocuments } from "../document";
import { selectManyApplicationPhases } from "../applicationPhase/queries";
import { selectManyApplicationTagAssignments } from "../applicationTagAssignment/queries";
import { selectManyApplicationTagSuggestions } from "../applicationTagSuggestion/queries";
import { createRenewal } from ".";
import { formatDateToPlainDate } from "../../dateUtilities";

export async function __updateRenewal(
  parent: unknown,
  { id, input }: { id: string; input: UpdateRenewalInput }
): Promise<PrismaRenewal> {
  const { effectiveDate } = parseAndValidateEffectiveAndExpirationDates(input);
  checkOptionalNotNullFields(["demonstrationId", "name"], input);
  try {
    return await prisma().renewal.update({
      where: {
        id: id,
      },
      data: {
        demonstrationId: input.demonstrationId,
        name: input.name,
        description: input.description,
        effectiveDate: effectiveDate,
        signatureLevelId: input.signatureLevel,
      },
    });
  } catch (error) {
    handlePrismaError(error);
  }
}

export async function deleteRenewal(
  parent: unknown,
  { id }: { id: string }
): Promise<PrismaRenewal> {
  return await prisma().$transaction(async (tx) => {
    return await deleteApplication(id, "Renewal", tx);
  });
}

export const renewalResolvers = {
  Query: {
    renewal: (
      parent: unknown,
      args: { id: string },
      context: GraphQLContext
    ): Promise<PrismaRenewal> => getRenewal({ id: args.id }, context.user),
  },

  Mutation: {
    createRenewal: (parent: unknown, args: { input: CreateRenewalInput }) =>
      createRenewal({
        demonstrationId: args.input.demonstrationId,
        name: args.input.name,
        description: args.input.description,
        signatureLevelId: args.input.signatureLevel,
      }),
    updateRenewal: __updateRenewal,
    deleteRenewal: deleteRenewal,
  },

  Renewal: {
    demonstration: (
      parent: PrismaRenewal,
      args: unknown,
      context: GraphQLContext
    ): Promise<PrismaDemonstration> =>
      getDemonstration({ id: parent.demonstrationId }, context.user),
    documents: (
      parent: PrismaRenewal,
      args: unknown,
      context: GraphQLContext
    ): Promise<PrismaDocument[]> => getManyDocuments({ applicationId: parent.id }, context.user),
    currentPhaseName: (parent: PrismaRenewal): PhaseName => parent.currentPhaseId as PhaseName,
    effectivePlainDate: (parent: PrismaRenewal): string | null =>
      parent.effectiveDate ? formatDateToPlainDate(parent.effectiveDate) : null,
    status: (parent: PrismaRenewal): ApplicationStatus => parent.statusId as ApplicationStatus,
    phases: (parent: PrismaRenewal): Promise<PrismaApplicationPhase[]> =>
      selectManyApplicationPhases({ applicationId: parent.id }),
    clearanceLevel: (parent: PrismaRenewal): ClearanceLevel =>
      parent.clearanceLevelId as ClearanceLevel,
    tags: async (parent: PrismaRenewal): Promise<Tag[]> =>
      (await selectManyApplicationTagAssignments({ applicationId: parent.id })).map(
        (assignment) => {
          const { statusId, tagNameId } = assignment.tag;
          return {
            tagName: tagNameId,
            approvalStatus: statusId as TagStatus,
          };
        }
      ),
    signatureLevel: (parent: PrismaRenewal): SignatureLevel =>
      parent.signatureLevelId as SignatureLevel,
    suggestedApplicationTags: async (parent: PrismaRenewal): Promise<string[]> =>
      (
        await selectManyApplicationTagSuggestions({
          applicationId: parent.id,
          statusId: {
            in: ["Pending" satisfies UiPathResultStatus],
          },
        })
      ).map((suggestion) => suggestion.value),
  },
};

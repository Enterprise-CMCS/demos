import {
  Demonstration as PrismaDemonstration,
  Amendment as PrismaAmendment,
  Document as PrismaDocument,
  ApplicationPhase as PrismaApplicationPhase,
} from "@prisma/client";
import {
  ApplicationStatus,
  ClearanceLevel,
  CreateAmendmentInput,
  PhaseName,
  SignatureLevel,
  Tag,
  TagStatus,
  UiPathResultStatus,
  UpdateAmendmentInput,
} from "../../types";
import { getDemonstration } from "../demonstration";
import { GraphQLContext } from "../../auth";
import { getManyDocuments } from "../document";
import { selectManyApplicationTagAssignments } from "../applicationTagAssignment/queries";
import { selectManyApplicationTagSuggestions } from "../applicationTagSuggestion/queries";
import { selectManyApplicationPhases } from "../applicationPhase/queries";
import { createAmendment, deleteAmendment, updateAmendment } from ".";
import { formatDateToPlainDate } from "../../dateUtilities";

export const amendmentResolvers = {
  Query: {
    amendment: (
      parent: unknown,
      args: { id: string },
      context: GraphQLContext
    ): Promise<PrismaAmendment> => context.dataSources.amendment.getAmendment({ id: args.id }),
  },

  Mutation: {
    createAmendment: (
      parent: unknown,
      args: { input: CreateAmendmentInput },
      context: GraphQLContext
    ) =>
      createAmendment(
        {
          demonstrationId: args.input.demonstrationId,
          name: args.input.name,
          description: args.input.description,
          signatureLevelId: args.input.signatureLevel,
        },
        context.user
      ),
    updateAmendment: (
      parent: unknown,
      args: { id: string; input: UpdateAmendmentInput },
      context: GraphQLContext
    ) => updateAmendment(args.id, args.input, context.user),
    deleteAmendment: (parent: unknown, args: { id: string }, context: GraphQLContext) =>
      deleteAmendment(args.id, context.user),
  },

  Amendment: {
    demonstration: (
      parent: PrismaAmendment,
      args: unknown,
      context: GraphQLContext
    ): Promise<PrismaDemonstration> =>
      getDemonstration({ id: parent.demonstrationId }, context.user),
    documents: (
      parent: PrismaAmendment,
      args: unknown,
      context: GraphQLContext
    ): Promise<PrismaDocument[]> => getManyDocuments({ applicationId: parent.id }, context.user),
    currentPhaseName: (parent: PrismaAmendment): PhaseName => parent.currentPhaseId as PhaseName,
    effectivePlainDate: (parent: PrismaAmendment): string | null =>
      parent.effectiveDate ? formatDateToPlainDate(parent.effectiveDate) : null,
    status: (parent: PrismaAmendment): ApplicationStatus => parent.statusId as ApplicationStatus,
    phases: (parent: PrismaAmendment): Promise<PrismaApplicationPhase[]> =>
      selectManyApplicationPhases({ applicationId: parent.id }),
    clearanceLevel: (parent: PrismaAmendment): ClearanceLevel =>
      parent.clearanceLevelId as ClearanceLevel,
    tags: async (parent: PrismaAmendment): Promise<Tag[]> =>
      (await selectManyApplicationTagAssignments({ applicationId: parent.id })).map(
        (assignment) => {
          const { statusId, tagNameId } = assignment.tag;
          return {
            tagName: tagNameId,
            approvalStatus: statusId as TagStatus,
          };
        }
      ),
    signatureLevel: (parent: PrismaAmendment): SignatureLevel =>
      parent.signatureLevelId as SignatureLevel,
    suggestedApplicationTags: async (parent: PrismaAmendment): Promise<string[]> =>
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

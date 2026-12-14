import { ApplicationNote as PrismaApplicationNote } from "@prisma/client";
import { prisma } from "../../prismaClient.js";
import { NoteType, SetApplicationNotesInput } from "../../types.js";
import { GraphQLContext } from "../../auth";
import { getApplication, PrismaApplication } from "../application";
import { handlePrismaError } from "../../errors/handlePrismaError.js";
import { parseSetApplicationNotesInput, upsertApplicationNotes, deleteApplicationNotes } from ".";
import { validateAllowedNoteChangeByPhase } from "./validateAllowedNoteChangeByPhase.js";
import { insertApplicationAction } from "../applicationAction/queries";
import { selectManyApplicationNotes } from "./queries/selectManyApplicationNotes.js";

export function checkForDuplicateNoteTypes(input: SetApplicationNotesInput): void {
  const inputNoteTypes = input.applicationNotes.map((applicationNote) => applicationNote.noteType);
  const inputNoteTypeCounts = new Map<NoteType, number>();
  for (const noteType of inputNoteTypes) {
    inputNoteTypeCounts.set(noteType, (inputNoteTypeCounts.get(noteType) || 0) + 1);
  }
  const duplicatedNoteTypes: NoteType[] = [];
  for (const [noteType, count] of inputNoteTypeCounts) {
    if (count > 1) {
      duplicatedNoteTypes.push(noteType);
    }
  }
  if (duplicatedNoteTypes.length > 0) {
    throw new Error(
      `The input contained the same noteType more than once for ` +
        `these noteTypes: ${duplicatedNoteTypes.join(", ")}.`
    );
  }
}

export async function __setApplicationNotes(
  parent: unknown,
  { input }: { input: SetApplicationNotesInput },
  context: GraphQLContext
): Promise<PrismaApplication> {
  if (input.applicationNotes.length === 0) {
    return await getApplication(input.applicationId);
  }
  try {
    checkForDuplicateNoteTypes(input);
    await prisma().$transaction(async (tx) => {
      const existingNotes = await selectManyApplicationNotes(
        { applicationId: input.applicationId },
        tx
      );
      const existingContentByType = new Map<NoteType, string>(
        existingNotes.map((n) => [n.noteTypeId as NoteType, n.content])
      );
      for (const applicationNote of input.applicationNotes) {
        const existingContent = existingContentByType.get(applicationNote.noteType);
        if (applicationNote.content == existingContent) {
          continue;
        }
        await insertApplicationAction(
          {
            applicationId: input.applicationId,
            actionType:
              applicationNote.content === null
                ? "Deleted Application Note"
                : "Set Application Note",
            noteType: applicationNote.noteType,
            userId: context.user.id,
          },
          tx
        );
      }
      await validateAllowedNoteChangeByPhase(tx, input);
      const parsedSetApplicationNotesInput = parseSetApplicationNotesInput(input);
      await upsertApplicationNotes(parsedSetApplicationNotesInput, tx);
      await deleteApplicationNotes(parsedSetApplicationNotesInput, tx);
    });
  } catch (error) {
    handlePrismaError(error);
  }
  return await getApplication(input.applicationId);
}

export const applicationNoteResolvers = {
  Mutation: {
    setApplicationNotes: __setApplicationNotes,
  },
  ApplicationNote: {
    noteType: (parent: PrismaApplicationNote): NoteType => parent.noteTypeId as NoteType,
  },
};

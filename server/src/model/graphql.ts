import { amendmentSchema } from "./amendment/amendmentSchema.js";
import { amendmentResolvers } from "./amendment/amendmentResolvers.js";

import { applicationDateSchema } from "./applicationDate/applicationDateSchema.js";
import { applicationDateResolvers } from "./applicationDate/applicationDateResolvers.js";

import { applicationNoteSchema } from "./applicationNote/applicationNoteSchema.js";
import { applicationNoteResolvers } from "./applicationNote/applicationNoteResolvers.js";

import { applicationPhaseSchema } from "./applicationPhase/applicationPhaseSchema.js";
import { applicationPhaseResolvers } from "./applicationPhase/applicationPhaseResolvers.js";

import { applicationSchema } from "./application/applicationSchema.js";
import { applicationResolvers } from "./application/applicationResolvers.js";

import { applicationStatusSchema } from "./applicationStatus/applicationStatusSchema.js";
import { applicationStatusResolvers } from "./applicationStatus/applicationStatusResolvers.js";

import { applicationTagAssignmentSchema } from "./applicationTagAssignment/applicationTagAssignmentSchema.js";
import { applicationTagAssignmentResolvers } from "./applicationTagAssignment/applicationTagAssignmentResolvers.js";

import { applicationTagSuggestionSchema } from "./applicationTagSuggestion/applicationTagSuggestionSchema.js";
import { applicationTagSuggestionResolvers } from "./applicationTagSuggestion/applicationTagSuggestionResolvers.js";

import { budgetNeutralityValidationStatusSchema } from "./budgetNeutralityValidationStatus/budgetNeutralityValidationStatusSchema.js";
import { budgetNeutralityValidationStatusResolvers } from "./budgetNeutralityValidationStatus/budgetNeutralityValidationStatusResolvers.js";

import { sdgDivisionSchema } from "./sdgDivision/sdgDivisionSchema.js";
import { sdgDivisionResolvers } from "./sdgDivision/sdgDivisionResolvers.js";

import { dateTypeSchema } from "./dateType/dateTypeSchema.js";
import { dateTypeResolvers } from "./dateType/dateTypeResolvers.js";

import { deliverableActionSchema } from "./deliverableAction/deliverableActionSchema";

import { deliverableActionTypeSchema } from "./deliverableActionType/deliverableActionTypeSchema";
import { deliverableActionTypeResolvers } from "./deliverableActionType/deliverableActionTypeResolvers";

import { deliverableDemonstrationTypeSchema } from "./deliverableDemonstrationType/deliverableDemonstrationTypeSchema";

import { deliverableDueDateTypeSchema } from "./deliverableDueDateType/deliverableDueDateTypeSchema";
import { deliverableDueDateTypeResolvers } from "./deliverableDueDateType/deliverableDueDateTypeResolvers";

import { deliverableExtensionReasonCodeSchema } from "./deliverableExtensionReasonCode/deliverableExtensionReasonCodeSchema";
import { deliverableExtensionReasonCodeResolvers } from "./deliverableExtensionReasonCode/deliverableExtensionReasonCodeResolvers";

import { deliverableExtensionSchema } from "./deliverableExtension/deliverableExtensionSchema";
import { deliverableExtensionResolvers } from "./deliverableExtension/deliverableExtensionResolvers";

import { deliverableExtensionStatusSchema } from "./deliverableExtensionStatus/deliverableExtensionStatusSchema";
import { deliverableExtensionStatusResolvers } from "./deliverableExtensionStatus/deliverableExtensionStatusResolvers";

import { deliverableSchema } from "./deliverable/deliverableSchema";
import { deliverableResolvers } from "./deliverable/deliverableResolvers";

import { deliverableStatusSchema } from "./deliverableStatus/deliverableStatusSchema";
import { deliverableStatusResolvers } from "./deliverableStatus/deliverableStatusResolvers";

import { deliverableTypeSchema } from "./deliverableType/deliverableTypeSchema";
import { deliverableTypeResolvers } from "./deliverableType/deliverableTypeResolvers";

import { demonstrationRoleAssignmentSchema } from "./demonstrationRoleAssignment/demonstrationRoleAssignmentSchema.js";
import { demonstrationRoleAssigmentResolvers } from "./demonstrationRoleAssignment/demonstrationRoleAssignmentResolvers.js";

import { demonstrationTypeTagAssignmentSchema } from "./demonstrationTypeTagAssignment/demonstrationTypeTagAssignmentSchema.js";
import { demonstrationTypeTagAssignmentResolvers } from "./demonstrationTypeTagAssignment/demonstrationTypeTagAssignmentResolvers.js";

import { demonstrationSchema } from "./demonstration/demonstrationSchema.js";
import { demonstrationResolvers } from "./demonstration/demonstrationResolvers.js";

import { documentSchema } from "./document/documentSchema.js";
import { documentResolvers } from "./document/documentResolvers.js";

import { documentExportSchema } from "./documentExport/documentExportSchema.js";
import { documentExportResolvers } from "./documentExport/documentExportResolvers.js";

import { documentExportStatusSchema } from "./documentExportStatus/documentExportStatusSchema.js";
import { documentExportStatusResolvers } from "./documentExportStatus/documentExportStatusResolvers.js";

import { documentPendingUploadSchema } from "./documentPendingUpload/documentPendingUploadSchema.js";
import { documentPendingUploadResolvers } from "./documentPendingUpload/documentPendingUploadResolvers.js";

import { documentTypeSchema } from "./documentType/documentTypeSchema.js";
import { documentTypeResolvers } from "./documentType/documentTypeResolvers.js";

import { extensionSchema } from "./extension/extensionSchema.js";
import { extensionResolvers } from "./extension/extensionResolvers.js";

import { noteTypeSchema } from "./noteType/noteTypeSchema.js";
import { noteTypeResolvers } from "./noteType/noteTypeResolvers.js";

import { onDemandReportSchema } from "./onDemandReport/onDemandReportSchema";
import { onDemandReportResolvers } from "./onDemandReport/onDemandReportResolvers";

import { onDemandReportTypeSchema } from "./onDemandReportType/onDemandReportTypeSchema";
import { onDemandReportTypeResolvers } from "./onDemandReportType/onDemandReportTypeResolvers";

import { permissionSchema } from "./permission/permissionSchema.js";
import { permissionResolvers } from "./permission/permissionResolvers.js";

import { personSchema } from "./person/personSchema.js";
import { personResolvers } from "./person/personResolvers.js";

import { personTypeSchema } from "./personType/personTypeSchema.js";
import { personTypeResolvers } from "./personType/personTypeResolvers.js";

import { phaseSchema } from "./phase/phaseSchema.js";
import { phaseResolvers } from "./phase/phaseResolvers.js";

import { phaseStatusSchema } from "./phaseStatus/phaseStatusSchema.js";
import { phaseStatusResolvers } from "./phaseStatus/phaseStatusResolvers.js";

import { privateCommentSchema } from "./privateComment/privateCommentSchema";
import { privateCommentResolvers } from "./privateComment/privateCommentResolvers";

import { publicCommentSchema } from "./publicComment/publicCommentSchema";
import { publicCommentResolvers } from "./publicComment/publicCommentResolvers";

import { referenceSchema } from "./reference/referenceSchema";
import { referenceResolvers } from "./reference/referenceResolvers";

import { roleSchema } from "./role/roleSchema.js";
import { roleResolvers } from "./role/roleResolvers.js";

import { signatureLevelSchema } from "./signatureLevel/signatureLevelSchema.js";
import { signatureLevelResolvers } from "./signatureLevel/signatureLevelResolvers.js";

import { stateSchema } from "./state/stateSchema.js";
import { stateResolvers } from "./state/stateResolvers.js";

import { tagSchema } from "./tag/tagSchema";
import { tagResolvers } from "./tag/tagResolvers";

import { tagSourceSchema } from "./tagSource/tagSourceSchema.js";
import { tagSourceResolvers } from "./tagSource/tagSourceResolvers.js";

import { tagStatusSchema } from "./tagStatus/tagStatusSchema.js";
import { tagStatusResolvers } from "./tagStatus/tagStatusResolvers.js";

import { tagNameSchema } from "./tagName/tagNameSchema.js";
import { tagNameResolvers } from "./tagName/tagNameResolvers.js";

import { tagTypeSchema } from "./tagType/tagTypeSchema.js";
import { tagTypeResolvers } from "./tagType/tagTypeResolvers.js";

import { userSchema } from "./user/userSchema.js";
import { userResolvers } from "./user/userResolvers.js";

import {
  DateTimeTypeDefinition,
  JSONObjectDefinition,
  NonEmptyStringTypeDefinition,
  LocalDateTypeDefinition,
} from "graphql-scalars";
import { customScalarResolvers } from "../customScalarResolvers.js";
import { clearanceLevelSchema } from "./clearanceLevel/clearanceLeveSchema.js";
import { clearanceLevelResolvers } from "./clearanceLevel/clearanceLevelResolvers.js";

import { directivesSchema } from "./directives/directivesSchema.js";

const scalarTypes = [
  JSONObjectDefinition,
  DateTimeTypeDefinition,
  NonEmptyStringTypeDefinition,
  LocalDateTypeDefinition,
  "scalar DateTimeOrLocalDate",
];

export const typeDefs = [
  amendmentSchema,
  applicationDateSchema,
  applicationNoteSchema,
  applicationPhaseSchema,
  applicationSchema,
  applicationStatusSchema,
  applicationTagAssignmentSchema,
  applicationTagSuggestionSchema,
  budgetNeutralityValidationStatusSchema,
  clearanceLevelSchema,
  dateTypeSchema,
  deliverableActionSchema,
  deliverableActionTypeSchema,
  deliverableDemonstrationTypeSchema,
  deliverableDueDateTypeSchema,
  deliverableExtensionReasonCodeSchema,
  deliverableExtensionSchema,
  deliverableExtensionStatusSchema,
  deliverableSchema,
  deliverableStatusSchema,
  deliverableTypeSchema,
  demonstrationRoleAssignmentSchema,
  demonstrationSchema,
  demonstrationTypeTagAssignmentSchema,
  directivesSchema,
  documentExportSchema,
  documentExportStatusSchema,
  documentPendingUploadSchema,
  documentSchema,
  documentTypeSchema,
  extensionSchema,
  noteTypeSchema,
  onDemandReportSchema,
  onDemandReportTypeSchema,
  permissionSchema,
  personSchema,
  personTypeSchema,
  phaseSchema,
  phaseStatusSchema,
  privateCommentSchema,
  publicCommentSchema,
  referenceSchema,
  roleSchema,
  sdgDivisionSchema,
  signatureLevelSchema,
  stateSchema,
  tagNameSchema,
  tagSchema,
  tagSourceSchema,
  tagStatusSchema,
  tagTypeSchema,
  userSchema,
  ...scalarTypes,
];

export const resolvers = [
  amendmentResolvers,
  applicationDateResolvers,
  applicationNoteResolvers,
  applicationPhaseResolvers,
  applicationResolvers,
  applicationStatusResolvers,
  applicationTagAssignmentResolvers,
  applicationTagSuggestionResolvers,
  budgetNeutralityValidationStatusResolvers,
  clearanceLevelResolvers,
  customScalarResolvers,
  dateTypeResolvers,
  deliverableActionTypeResolvers,
  deliverableDueDateTypeResolvers,
  deliverableExtensionReasonCodeResolvers,
  deliverableExtensionResolvers,
  deliverableExtensionStatusResolvers,
  deliverableResolvers,
  deliverableStatusResolvers,
  deliverableTypeResolvers,
  demonstrationResolvers,
  demonstrationRoleAssigmentResolvers,
  demonstrationTypeTagAssignmentResolvers,
  documentExportResolvers,
  documentExportStatusResolvers,
  documentPendingUploadResolvers,
  documentResolvers,
  documentTypeResolvers,
  extensionResolvers,
  noteTypeResolvers,
  onDemandReportResolvers,
  onDemandReportTypeResolvers,
  permissionResolvers,
  personResolvers,
  personTypeResolvers,
  phaseResolvers,
  phaseStatusResolvers,
  privateCommentResolvers,
  publicCommentResolvers,
  referenceResolvers,
  roleResolvers,
  sdgDivisionResolvers,
  signatureLevelResolvers,
  stateResolvers,
  tagResolvers,
  tagSourceResolvers,
  tagStatusResolvers,
  tagNameResolvers,
  tagTypeResolvers,
  userResolvers,
];

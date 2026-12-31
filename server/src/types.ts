import {
  ADMIN_DEMONSTRATION_ROLES,
  APPLICATION_STATUS,
  APPLICATION_TAG_SUGGESTION_STATUSES,
  APPLICATION_TYPES,
  BUDGET_NEUTRALITY_VALIDATION_STATUSES,
  CLEARANCE_LEVELS,
  CMS_USER_DEMONSTRATION_ROLES,
  DELIVERABLE_ACTION_TYPES,
  DELIVERABLE_DUE_DATE_TYPES,
  DELIVERABLE_EXTENSION_REASON_CODES,
  DELIVERABLE_EXTENSION_STATUSES,
  DEMONSTRATION_TYPE_STATUSES,
  DOCUMENT_EXPORT_STATUSES,
  GRANT_LEVELS,
  NOTE_TYPES,
  PERMISSIONS,
  PERSON_TYPES,
  PHASE_STATUS,
  REFERENCE_CONFIGURATION_STATUSES,
  ON_DEMAND_REPORT_TYPES,
  REVIEW_PHASE_DATE_TYPES,
  REVIEW_PHASE_NOTE_TYPES,
  ROLES,
  SDG_DIVISIONS,
  SIGNATURE_LEVEL,
  STATE_USER_DEMONSTRATION_ROLES,
  SYSTEM_ROLES,
  TAG_SOURCES,
  TAG_STATUSES,
  TAG_TYPES,
  UIPATH_RESULT_STATUSES,
  USER_TYPES,
  ON_DEMAND_REPORT_STATUSES,
  RESTRICTED_CMS_USER_DEMONSTRATION_ROLES,
  CMS_REVIEWER_USER_DEMONSTRATION_ROLES,
  APPLICATION_ACTION_TYPES,
} from "./constants.js";

export type {
  DemonstrationRoleAssignment,
  SetDemonstrationRoleInput,
  UnsetDemonstrationRoleInput,
} from "./model/demonstrationRoleAssignment/demonstrationRoleAssignmentSchema.js";

export type { User } from "./model/user/userSchema.js";

export type { Person } from "./model/person/personSchema.js";

export type {
  CreateDemonstrationInput,
  Demonstration,
  UpdateDemonstrationInput,
} from "./model/demonstration/demonstrationSchema.js";

export type { State } from "./model/state/stateSchema.js";

export type {
  Amendment,
  CreateAmendmentInput,
  UpdateAmendmentInput,
} from "./model/amendment/amendmentSchema.js";

export type {
  Extension,
  CreateExtensionInput,
  UpdateExtensionInput,
} from "./model/extension/extensionSchema.js";

export type {
  BudgetNeutralityValidationError,
  BudgetNeutralityValidationResult,
  Document,
  UpdateDocumentInput,
} from "./model/document/documentSchema.js";

export type {
  DocumentExport,
  ExportDocumentsResult,
} from "./model/documentExport/documentExportSchema.js";

export type {
  DocumentPendingUpload,
  UploadDocumentToApplicationInput,
  UploadDocumentToPhaseInput,
  UploadDocumentToDeliverableInput,
} from "./model/documentPendingUpload/documentPendingUploadSchema.js";

export type { SetApplicationClearanceLevelInput } from "./model/application/applicationSchema.js";

export type {
  ApplicationPhase,
  CompletePhaseInput,
} from "./model/applicationPhase/applicationPhaseSchema.js";

export type { Application } from "./model/application/applicationSchema.js";
export type {
  ApplicationDate,
  ApplicationDateInput,
  SetApplicationDateInput,
  SetApplicationDatesInput,
} from "./model/applicationDate/applicationDateSchema.js";

export type {
  ApplicationNote,
  ApplicationNoteInput,
  SetApplicationNotesInput,
} from "./model/applicationNote/applicationNoteSchema.js";

export type { TagName } from "./model/tagName/tagNameSchema.js";

export type { SetApplicationTagsInput } from "./model/applicationTagAssignment/applicationTagAssignmentSchema";

// Note that the type is intentionally named different from the underlying model name
// This is because the type is visible in the API documentation, etc
export type {
  DemonstrationTypeAssignment,
  DemonstrationTypeDatesInput,
  DemonstrationTypeInput,
  SetDemonstrationTypesInput,
} from "./model/demonstrationTypeTagAssignment/demonstrationTypeTagAssignmentSchema.js";

export type { Tag, TagDetail, DemonstrationTypeUsageSummary } from "./model/tag/tagSchema.js";

export type {
  ApproveDeliverableExtensionInput,
  CreateDeliverableInput,
  Deliverable,
  DeliverableDueDateUpdateInput,
  DenyDeliverableExtensionInput,
  RequestDeliverableExtensionInput,
  RequestDeliverableResubmissionInput,
  UpdateDeliverableInput,
} from "./model/deliverable/deliverableSchema";

export type { DeliverableAction } from "./model/deliverableAction/deliverableActionSchema";

export type { DeliverableExtension } from "./model/deliverableExtension/deliverableExtensionSchema";

export type { DeliverableComment } from "./model/publicComment/publicCommentSchema";

export type { Reference, ReferenceAgreement } from "./model/reference/referenceSchema";

// Alias is not enforced in TS but maintains alignment between GQL and TS
export type NonEmptyString = string; // NOSONAR: typescript:S6564

// These types are defined in constants.ts and re-exported here to avoid a circular reference
export type {
  DateType,
  DeliverableStatus,
  DeliverableType,
  DocumentType,
  ExpectedTimestamp,
  FinalDeliverableStatus,
  PhaseName,
} from "./constants";

export type DemonstrationTypeStatus = (typeof DEMONSTRATION_TYPE_STATUSES)[number];
export type ClearanceLevel = (typeof CLEARANCE_LEVELS)[number];
export type LocalDate = string & { readonly __brand: "LocalDate" };
export type DateTimeOrLocalDate = Date | LocalDate;
export type ApplicationStatus = (typeof APPLICATION_STATUS)[number];
export type ApplicationType = (typeof APPLICATION_TYPES)[number];
export type SdgDivision = (typeof SDG_DIVISIONS)[number];
export type SignatureLevel = (typeof SIGNATURE_LEVEL)[number];
export type AmendmentSignatureLevel = (typeof SIGNATURE_LEVEL)[number];
export type ExtensionSignatureLevel = (typeof SIGNATURE_LEVEL)[number];
export type PhaseStatus = (typeof PHASE_STATUS)[number];
export type PersonType = (typeof PERSON_TYPES)[number];
export type UserType = (typeof USER_TYPES)[number];
export type GrantLevel = (typeof GRANT_LEVELS)[number];
export type Role = (typeof ROLES)[number];
export type NoteType = (typeof NOTE_TYPES)[number];
export type AdminDemonstrationRole = (typeof ADMIN_DEMONSTRATION_ROLES)[number];
export type CmsUserDemonstrationRole = (typeof CMS_USER_DEMONSTRATION_ROLES)[number];
export type RestrictedCmsUserDemonstrationRole =
  (typeof RESTRICTED_CMS_USER_DEMONSTRATION_ROLES)[number];
export type CmsReviewerUserDemonstrationRole =
  (typeof CMS_REVIEWER_USER_DEMONSTRATION_ROLES)[number];
export type ReviewPhaseDateTypes = (typeof REVIEW_PHASE_DATE_TYPES)[number];
export type StateUserDemonstrationRole = (typeof STATE_USER_DEMONSTRATION_ROLES)[number];
export type ReviewPhaseNoteTypes = (typeof REVIEW_PHASE_NOTE_TYPES)[number];
export type ApplicationTagSuggestionStatus = (typeof APPLICATION_TAG_SUGGESTION_STATUSES)[number];
export type UiPathResultStatus = (typeof UIPATH_RESULT_STATUSES)[number];
export type DocumentExportStatus = (typeof DOCUMENT_EXPORT_STATUSES)[number];
export type TagStatus = (typeof TAG_STATUSES)[number];
export type TagSource = (typeof TAG_SOURCES)[number];
export type TagType = (typeof TAG_TYPES)[number];
export type BudgetNeutralityValidationStatus =
  (typeof BUDGET_NEUTRALITY_VALIDATION_STATUSES)[number];
export type DeliverableDueDateType = (typeof DELIVERABLE_DUE_DATE_TYPES)[number];
export type DeliverableActionType = (typeof DELIVERABLE_ACTION_TYPES)[number];
export type DeliverableExtensionReasonCode = (typeof DELIVERABLE_EXTENSION_REASON_CODES)[number];
export type DeliverableExtensionStatus = (typeof DELIVERABLE_EXTENSION_STATUSES)[number];
export type Permission = (typeof PERMISSIONS)[number];
export type SystemRole = (typeof SYSTEM_ROLES)[number];
export type ReferenceConfigurationStatus = (typeof REFERENCE_CONFIGURATION_STATUSES)[number];
export type OnDemandReportType = (typeof ON_DEMAND_REPORT_TYPES)[number];
export type OnDemandReportStatus = (typeof ON_DEMAND_REPORT_STATUSES)[number];
export type ApplicationActionType = (typeof APPLICATION_ACTION_TYPES)[number];

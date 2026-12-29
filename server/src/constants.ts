export const CLEARANCE_LEVELS = ["COMMs", "CMS (OSORA)"] as const;

export const APPLICATION_STATUS = [
  "Pre-Submission",
  "Under Review",
  "Approved",
  "Denied",
  "Withdrawn",
  "On-hold",
] as const;

export const DELIVERABLE_ACTION_TYPES = [
  "Created Deliverable Slot",
  "Marked as Past Due",
  "Requested Extension",
  "Approved Extension Request",
  "Denied Extension Request",
  "Withdrew Extension Request",
  "Manually Changed Due Date",
  "Requested Resubmission",
  "Submitted Deliverable",
  "Started Review",
  "Accepted Deliverable",
  "Approved Deliverable",
  "Received and Filed Deliverable",
  "Deleted Deliverable",
  "Migrated Deliverable From PMDA",
  "Terminating Status Override",
  "Reverted Finalization",
] as const;

export const APPLICATION_ACTION_TYPES = [
  "Set Application Date",
  "Deleted Application Date",
  "Set Application Note",
  "Deleted Application Note",
  "Uploaded Application Document",
  "Deleted Application Document",

  "Skipped Concept Phase",
  "Completed Concept Phase",
  "Started Application Intake Phase",
  "Completed Application Intake Phase",
  "Started Completeness Phase",
  "Completed Completeness Phase",
  "Declared Completeness Phase Incomplete",
  "Started Federal Comment Phase",
  "Completed Federal Comment Phase",
  "Started SDG Preparation Phase",
  "Completed SDG Preparation Phase",
  "Automatically Started SDG Preparation Phase",
  "Started Review Phase",
  "Completed Review Phase",
  "Started Approval Package Phase",
  "Completed Approval Package Phase",
  "Started Approval Summary Phase",
  "Completed Approval Summary Phase",
] as const;

export const DELIVERABLE_TYPES = [
  "Annual Budget Neutrality Report",
  "Close Out Report",
  "Demonstration-Specific Deliverable",
  "Evaluation Design",
  "HCBS Actual and Estimated Enrollment Number Report (1915(i)-like)",
  "HCBS Deficiency, Remediation and A/N/E Incident Report (1915(c)-like)",
  "HCBS Evidentiary Report",
  "HCBS Performance Measures Report",
  "HCBS Quality Improvement Strategy Report",
  "Implementation Plan",
  "Interim Evaluation Report",
  "Mid-point Assessment",
  "Monitoring Protocol",
  "Monitoring Report",
  "Quarterly Budget Neutrality Report",
  "Summative Evaluation Report",
  "Transition Plan",
  "Rapid Cycle Report",
] as const;
export type DeliverableType = (typeof DELIVERABLE_TYPES)[number];

export const DELIVERABLE_DUE_DATE_TYPES = ["Normal", "Open Ended"] as const;

export const DELIVERABLE_EXTENSION_REASON_CODES = [
  "COVID-19",
  "Technical Difficulties",
  "Other",
] as const;

export const DELIVERABLE_EXTENSION_STATUSES = [
  "Requested",
  "Approved",
  "Denied",
  "Withdrawn",
] as const;

export const DELIVERABLE_STATUSES = [
  "Upcoming",
  "Past Due",
  "Submitted",
  "Under CMS Review",
  "Accepted",
  "Approved",
  "Received and Filed",
  "Deleted",
] as const;
export type DeliverableStatus = (typeof DELIVERABLE_STATUSES)[number];

export const ACTIVE_DELIVERABLE_STATUSES = [
  "Upcoming",
  "Past Due",
  "Submitted",
  "Under CMS Review",
] as const satisfies DeliverableStatus[];

export const STATE_ACTIONABLE_DELIVERABLE_STATUSES = [
  "Upcoming",
  "Past Due",
] as const satisfies DeliverableStatus[];

export const REQUIRED_DEMONSTRATION_TYPE_DELIVERABLES: DeliverableType[] = [
  "Monitoring Protocol",
  "Implementation Plan",
];

export const FINAL_DELIVERABLE_STATUSES = [
  "Accepted",
  "Approved",
  "Received and Filed",
] as const satisfies DeliverableStatus[];
export type FinalDeliverableStatus = (typeof FINAL_DELIVERABLE_STATUSES)[number];

export const DELETED_DELIVERABLE_STATUS = "Deleted" as const satisfies DeliverableStatus;

export const DEMONSTRATION_TYPE_STATUSES = ["Expired", "Pending", "Active"] as const;

export const CHIP_DEMONSTRATION_TYPE_TAG_NAME =
  "Children's Health Insurance Program (CHIP)" as const;

export const ROLES = [
  "Project Officer",
  "CMCS Other Point of Contact",
  "State Point of Contact",
  "Monitoring & Evaluation Analyst",
  "Policy Technical Director",
  "Monitoring & Evaluation Technical Director",
  "Viewer",
  "Monitoring Lead",
  "HCBS Analyst",
  "Financial Lead",
  "OACT Lead",
] as const;

export const ADMIN_DEMONSTRATION_ROLES = ROLES;

export const CMS_USER_DEMONSTRATION_ROLES = [
  "Project Officer",
  "Monitoring & Evaluation Analyst",
  "CMCS Other Point of Contact",
  "Policy Technical Director",
  "Monitoring & Evaluation Technical Director",
  "Viewer",
  "Monitoring Lead",
  "HCBS Analyst",
  "Financial Lead",
  "OACT Lead",
] as const;

export const RESTRICTED_CMS_USER_DEMONSTRATION_ROLES = ["Viewer"] as const;

export const CMS_REVIEWER_USER_DEMONSTRATION_ROLES = [
  "CMCS Other Point of Contact",
  "Monitoring Lead",
  "HCBS Analyst",
  "Financial Lead",
] as const;

export const STATE_USER_DEMONSTRATION_ROLES = ["State Point of Contact"] as const;

export const OACT_USER_DEMONSTRATION_ROLES = ["OACT Lead"] as const;

export const PERSON_TYPES = [
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
  "demos-restricted-cms-user",
  "demos-oact-user",
  "demos-state-user",
  "non-user-contact",
] as const;

export const USER_TYPES = [
  "demos-admin",
  "demos-cms-user",
  "demos-cms-reviewer-user",
  "demos-state-user",
  "demos-restricted-cms-user",
  "demos-oact-user",
] as const;

export const GRANT_LEVELS = ["System", "Demonstration"] as const;

export const APPLICATION_TYPES = ["Demonstration", "Amendment", "Extension"] as const;

export const SIGNATURE_LEVEL = ["OA", "OCD", "OGD"] as const;

export const AMENDMENT_SIGNATURE_LEVELS = ["OA", "OCD"] as const;

export const EXTENSION_SIGNATURE_LEVELS = ["OA", "OCD"] as const;

export const SDG_DIVISIONS = [
  "Division of System Reform Demonstrations",
  "Division of Eligibility and Coverage Demonstrations",
] as const;

export const DOCUMENT_TYPES = [
  "Application Completeness Letter",
  "Approval Letter",
  "BN Workbook",
  "BN Template",
  "Close Out Report",
  "Demonstration-Specific Deliverable",
  "Evaluation Design",
  "Federal Comment Internal Analysis Document",
  "Final Budget Neutrality Formulation Workbook",
  "Formal OMB Policy Concurrence Email",
  "General File",
  "HCBS Actual and Estimated Enrollment Number Report (1915(i)-like)",
  "HCBS Deficiency, Remediation and A/N/E Incident Report (1915(c)-like)",
  "HCBS Evidentiary Report",
  "HCBS Performance Measures Report",
  "HCBS Quality Improvement Strategy Report",
  "Implementation Plan",
  "Interim Evaluation Report",
  "Internal Completeness Review Form",
  "Mid-point Assessment",
  "Monitoring Protocol",
  "Monitoring Report",
  "Payment Ratio Analysis",
  "Pre-Submission",
  "Q&A",
  "Signed Decision Memo",
  "Special Terms & Conditions",
  "State Application",
  "Summative Evaluation Report",
  "Transition Plan",
  "OACT Certification Memo",
  "Rapid Cycle Report",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const BN_WORKBOOK_DOCUMENT_TYPE = "BN Workbook" as const satisfies DocumentType;

export const NON_DELIVERABLE_DOCUMENT_TYPES: DocumentType[] = [
  "Application Completeness Letter",
  "Approval Letter",
  "Final Budget Neutrality Formulation Workbook",
  "Formal OMB Policy Concurrence Email",
  "General File",
  "Internal Completeness Review Form",
  "Payment Ratio Analysis",
  "Pre-Submission",
  "Q&A",
  "Signed Decision Memo",
  "State Application",
  "OACT Certification Memo",
] as const;

export const PHASE_NAMES = [
  "Concept",
  "Application Intake",
  "Completeness",
  "Federal Comment",
  "SDG Preparation",
  "Review",
  "Approval Package",
  "Approval Summary",
] as const;
export type PhaseName = (typeof PHASE_NAMES)[number];

export const PHASE_STATUS = [
  "Not Started",
  "Started",
  "Completed",
  "Incomplete",
  "Skipped",
] as const;

export const CMS_OSORA_CLEARANCE_DATE_TYPES = [
  "Submit Approval Package to OSORA",
  "OSORA R1 Comments Due",
  "OSORA R2 Comments Due",
  "CMS (OSORA) Clearance End",
] as const;

export const COMMS_CLEARANCE_DATE_TYPES = [
  "Package Sent for COMMs Clearance",
  "COMMs Clearance Received",
] as const;

export const REVIEW_PHASE_DATE_TYPES = [
  "OGD Approval to Share with SMEs",
  "Draft Approval Package to Prep",
  "DDME Approval Received",
  "State Concurrence",
  "BN PMT Approval to Send to OMB",
  "Draft Approval Package Shared",
  "Receive OMB Concurrence",
  "Receive OGC Legal Clearance",
  "OACT Certification Date",
  ...CMS_OSORA_CLEARANCE_DATE_TYPES,
  ...COMMS_CLEARANCE_DATE_TYPES,
] as const;

export const DATE_TYPES = [
  "Concept Start Date",
  "Concept Paper Submitted Date",
  "Concept Completion Date",
  "Concept Skipped Date",
  "Application Intake Start Date",
  "State Application Submitted Date",
  "Completeness Review Due Date",
  "Application Intake Completion Date",
  "Completeness Start Date",
  "State Application Deemed Complete",
  "Federal Comment Period Start Date",
  "Federal Comment Period End Date",
  "Completeness Completion Date",
  "SDG Preparation Start Date",
  "State Requested Approval Date",
  "Internal Expected Approval Date",
  "SME Initial Review Date",
  "FRT Initial Meeting Date",
  "BNPMT Initial Meeting Date",
  "OACT Initial Review Date",
  "SDG Preparation Completion Date",
  "Review Start Date",
  "Review Completion Date",
  "Approval Package Start Date",
  "Approval Package Completion Date",
  ...REVIEW_PHASE_DATE_TYPES,
  "Application Details Marked Complete Date",
  "Application Demonstration Types Marked Complete Date",
  "Approval Summary Start Date",
  "Approval Summary Completion Date",
  "Application Approval Date",
] as const;
export type DateType = (typeof DATE_TYPES)[number];

export const EXPECTED_TIMESTAMPS = ["Start of Day", "End of Day"] as const;
export type ExpectedTimestamp = (typeof EXPECTED_TIMESTAMPS)[number];

type DateTypeExpectedTimestampRecord = Record<DateType, { expectedTimestamp: ExpectedTimestamp }>;

export const DATE_TYPES_WITH_EXPECTED_TIMESTAMPS: DateTypeExpectedTimestampRecord = {
  "Concept Start Date": { expectedTimestamp: "Start of Day" },
  "Concept Paper Submitted Date": { expectedTimestamp: "Start of Day" },
  "Concept Completion Date": { expectedTimestamp: "Start of Day" },
  "Concept Skipped Date": { expectedTimestamp: "Start of Day" },
  "Application Intake Start Date": { expectedTimestamp: "Start of Day" },
  "State Application Submitted Date": { expectedTimestamp: "Start of Day" },
  "Completeness Review Due Date": { expectedTimestamp: "End of Day" },
  "Application Intake Completion Date": { expectedTimestamp: "Start of Day" },
  "Completeness Start Date": { expectedTimestamp: "Start of Day" },
  "State Application Deemed Complete": { expectedTimestamp: "Start of Day" },
  "Federal Comment Period Start Date": { expectedTimestamp: "Start of Day" },
  "Federal Comment Period End Date": { expectedTimestamp: "End of Day" },
  "Completeness Completion Date": { expectedTimestamp: "Start of Day" },
  "SDG Preparation Start Date": { expectedTimestamp: "Start of Day" },
  "State Requested Approval Date": { expectedTimestamp: "Start of Day" },
  "Internal Expected Approval Date": { expectedTimestamp: "Start of Day" },
  "SME Initial Review Date": { expectedTimestamp: "Start of Day" },
  "FRT Initial Meeting Date": { expectedTimestamp: "Start of Day" },
  "BNPMT Initial Meeting Date": { expectedTimestamp: "Start of Day" },
  "OACT Initial Review Date": { expectedTimestamp: "Start of Day" },
  "SDG Preparation Completion Date": { expectedTimestamp: "Start of Day" },
  "Review Start Date": { expectedTimestamp: "Start of Day" },
  "Review Completion Date": { expectedTimestamp: "Start of Day" },
  "OGD Approval to Share with SMEs": { expectedTimestamp: "Start of Day" },
  "Draft Approval Package to Prep": { expectedTimestamp: "Start of Day" },
  "DDME Approval Received": { expectedTimestamp: "Start of Day" },
  "State Concurrence": { expectedTimestamp: "Start of Day" },
  "BN PMT Approval to Send to OMB": { expectedTimestamp: "Start of Day" },
  "Draft Approval Package Shared": { expectedTimestamp: "Start of Day" },
  "Receive OMB Concurrence": { expectedTimestamp: "Start of Day" },
  "Receive OGC Legal Clearance": { expectedTimestamp: "Start of Day" },
  "Approval Package Start Date": { expectedTimestamp: "Start of Day" },
  "Approval Package Completion Date": { expectedTimestamp: "Start of Day" },
  "COMMs Clearance Received": { expectedTimestamp: "Start of Day" },
  "Submit Approval Package to OSORA": { expectedTimestamp: "Start of Day" },
  "Package Sent for COMMs Clearance": { expectedTimestamp: "Start of Day" },
  "OSORA R1 Comments Due": { expectedTimestamp: "End of Day" },
  "OSORA R2 Comments Due": { expectedTimestamp: "End of Day" },
  "CMS (OSORA) Clearance End": { expectedTimestamp: "End of Day" },
  "Application Details Marked Complete Date": { expectedTimestamp: "Start of Day" },
  "Application Demonstration Types Marked Complete Date": { expectedTimestamp: "Start of Day" },
  "Approval Summary Start Date": { expectedTimestamp: "Start of Day" },
  "Approval Summary Completion Date": { expectedTimestamp: "Start of Day" },
  "Application Approval Date": { expectedTimestamp: "Start of Day" },
  "OACT Certification Date": { expectedTimestamp: "Start of Day" },
} as const;

export const STATES_AND_TERRITORIES = [
  { id: "AL", name: "Alabama" },
  { id: "AK", name: "Alaska" },
  { id: "AS", name: "American Samoa" },
  { id: "AZ", name: "Arizona" },
  { id: "AR", name: "Arkansas" },
  { id: "CA", name: "California" },
  { id: "CO", name: "Colorado" },
  { id: "CT", name: "Connecticut" },
  { id: "DE", name: "Delaware" },
  { id: "DC", name: "District of Columbia" },
  { id: "FM", name: "Federated States of Micronesia" },
  { id: "FL", name: "Florida" },
  { id: "GA", name: "Georgia" },
  { id: "GU", name: "Guam" },
  { id: "HI", name: "Hawaii" },
  { id: "ID", name: "Idaho" },
  { id: "IL", name: "Illinois" },
  { id: "IN", name: "Indiana" },
  { id: "IA", name: "Iowa" },
  { id: "KS", name: "Kansas" },
  { id: "KY", name: "Kentucky" },
  { id: "LA", name: "Louisiana" },
  { id: "ME", name: "Maine" },
  { id: "MD", name: "Maryland" },
  { id: "MA", name: "Massachusetts" },
  { id: "MI", name: "Michigan" },
  { id: "MN", name: "Minnesota" },
  { id: "MS", name: "Mississippi" },
  { id: "MO", name: "Missouri" },
  { id: "MT", name: "Montana" },
  { id: "NE", name: "Nebraska" },
  { id: "NV", name: "Nevada" },
  { id: "NH", name: "New Hampshire" },
  { id: "NJ", name: "New Jersey" },
  { id: "NM", name: "New Mexico" },
  { id: "NY", name: "New York" },
  { id: "NC", name: "North Carolina" },
  { id: "ND", name: "North Dakota" },
  { id: "MP", name: "Northern Mariana Islands" },
  { id: "OH", name: "Ohio" },
  { id: "OK", name: "Oklahoma" },
  { id: "OR", name: "Oregon" },
  { id: "PA", name: "Pennsylvania" },
  { id: "PR", name: "Puerto Rico" },
  { id: "PW", name: "Republic of Palau" },
  { id: "MH", name: "Republic of the Marshall Islands" },
  { id: "RI", name: "Rhode Island" },
  { id: "SC", name: "South Carolina" },
  { id: "SD", name: "South Dakota" },
  { id: "TN", name: "Tennessee" },
  { id: "TX", name: "Texas" },
  { id: "VI", name: "US Virgin Islands" },
  { id: "UT", name: "Utah" },
  { id: "VT", name: "Vermont" },
  { id: "VA", name: "Virginia" },
  { id: "WA", name: "Washington" },
  { id: "WV", name: "West Virginia" },
  { id: "WI", name: "Wisconsin" },
  { id: "WY", name: "Wyoming" },
] as const;

export const CONCEPT_PHASE_DOCUMENTS: DocumentType[] = ["General File", "Pre-Submission"] as const;

export const APPLICATION_INTAKE_PHASE_DOCUMENTS: DocumentType[] = [
  "General File",
  "State Application",
] as const;

export const REVIEW_PHASE_NOTE_TYPES = [
  "PO and OGD",
  "OGC and OMB",
  "COMMs Clearance",
  "CMS (OSORA) Clearance",
] as const;

export const NOTE_TYPES = [...REVIEW_PHASE_NOTE_TYPES] as const;

export const COMPLETENESS_PHASE_DOCUMENTS: DocumentType[] = [
  "General File",
  "Internal Completeness Review Form",
  "Application Completeness Letter",
] as const;
export const FEDERAL_COMMENT_PHASE_DOCUMENTS: DocumentType[] = [
  "General File",
  "Federal Comment Internal Analysis Document",
] as const;

export const SDG_PREPARATION_PHASE_DOCUMENTS: DocumentType[] = ["General File"] as const;

export const REVIEW_PHASE_DOCUMENTS: DocumentType[] = ["General File"] as const;

export const APPROVAL_PACKAGE_PHASE_DOCUMENTS: DocumentType[] = [
  "Approval Letter",
  "Final Budget Neutrality Formulation Workbook",
  "Formal OMB Policy Concurrence Email",
  "Special Terms & Conditions",
  "Q&A",
  "Signed Decision Memo",
] as const;

export const APPROVAL_SUMMARY_PHASE_DOCUMENTS: DocumentType[] = ["General File"] as const;

export const PHASE_DOCUMENT_TYPE_MAP = {
  Concept: CONCEPT_PHASE_DOCUMENTS,
  "Application Intake": APPLICATION_INTAKE_PHASE_DOCUMENTS,
  Completeness: COMPLETENESS_PHASE_DOCUMENTS,
  "Federal Comment": FEDERAL_COMMENT_PHASE_DOCUMENTS,
  "SDG Preparation": SDG_PREPARATION_PHASE_DOCUMENTS,
  Review: REVIEW_PHASE_DOCUMENTS,
  "Approval Package": APPROVAL_PACKAGE_PHASE_DOCUMENTS,
  "Approval Summary": APPROVAL_SUMMARY_PHASE_DOCUMENTS,
};

type PhaseStartEndDateRecord = Record<PhaseName, { startDate?: DateType; endDate?: DateType }>;
export const PHASE_START_END_DATES: PhaseStartEndDateRecord = {
  Concept: { startDate: "Concept Start Date", endDate: "Concept Completion Date" },
  "Application Intake": {
    startDate: "Application Intake Start Date",
    endDate: "Application Intake Completion Date",
  },
  Completeness: { startDate: "Completeness Start Date", endDate: "Completeness Completion Date" },
  "Federal Comment": {
    startDate: "Federal Comment Period Start Date",
    endDate: "Federal Comment Period End Date",
  },
  "SDG Preparation": {
    startDate: "SDG Preparation Start Date",
    endDate: "SDG Preparation Completion Date",
  },
  Review: { startDate: "Review Start Date", endDate: "Review Completion Date" },
  "Approval Package": {
    startDate: "Approval Package Start Date",
    endDate: "Approval Package Completion Date",
  },
  "Approval Summary": {
    startDate: "Approval Summary Start Date",
    endDate: "Approval Summary Completion Date",
  },
};

export const TAG_STATUSES = ["Unapproved", "Approved"] as const;

export const APPLICATION_TAG_SUGGESTION_STATUSES = [
  "Pending",
  "Accepted",
  "Replaced",
  "Removed",
] as const;

export const UIPATH_RESULT_STATUSES = ["Pending", "Finished", "Failed"] as const;

export const DOCUMENT_EXPORT_STATUSES = ["Pending", "Failed", "Succeeded"] as const;

export const TAG_SOURCES = ["User", "System"] as const;

export const TAG_TYPES = ["Application", "Demonstration Type", "Reference"] as const;

export const FAQ_REFERENCE_TAG = "FAQ";

// This seemed like a no brainer.
export const PRIMARY_AWS_REGION = "us-east-1";

export const BUDGET_NEUTRALITY_VALIDATION_STATUSES = [
  "Succeeded",
  "Failed",
  "Pending",
  "In Progress",
] as const;

export const PERMISSIONS = [
  // Row Level Permissions
  "View All Demonstrations",
  "View Assigned Demonstrations",
  "View All Amendments",
  "View Amendments on Assigned Demonstrations",
  "View All Extensions",
  "View Extensions on Assigned Demonstrations",
  "View All Documents",
  "View Documents on Assigned Deliverables",
  "View All Deliverables",
  "View Deliverables on Assigned Demonstrations",
  "View All DemonstrationRoleAssignments",
  "View DemonstrationRoleAssignments on Assigned Demonstrations",
  "Edit All Documents",
  "Edit Documents on Assigned Deliverables",
  "Delete All Documents",
  "Delete Documents on Assigned Deliverables",
  "Generate On-Demand Report",

  // Field Level Permissions
  "Access Admin Field",
  "Access Admin Query",
  "Access CMS Field",
  "Access CMS Query",
  "Read Deliverables",
  "Perform Admin Action",
  "Modify Applications",
  "Modify Deliverables",
  "Create Public Comment",
  "Submit Deliverables",
  "Request Deliverable Extensions",
  "Modify Documents",
  "Modify Deliverable CMS Documents",
  "Modify Deliverable State Documents",
  "Export Documents",
] as const;

export const SYSTEM_ROLES = [
  "Admin User",
  "CMS User",
  "CMS Reviewer User",
  "Restricted CMS User",
  "OACT User",
  "State User",
] as const;

export const REFERENCE_CONFIGURATION_STATUSES = ["Inactive", "Active"] as const;

export const ON_DEMAND_REPORT_TYPES = [
  "Basic Test Report",
  "Deliverable Status Report",
  "Application Details Report",
  "Demonstration Overview Report",
  "Demonstration Types Report",
] as const;
export const ON_DEMAND_REPORT_STATUSES = ["Available"] as const;

export const FEDERAL_HOLIDAYS = [
  // 2017
  "2017-01-02",
  "2017-01-16",
  "2017-02-20",
  "2017-05-29",
  "2017-07-04",
  "2017-09-04",
  "2017-10-09",
  "2017-11-10",
  "2017-11-23",
  "2017-12-25",
  // 2018
  "2018-01-01",
  "2018-01-15",
  "2018-02-19",
  "2018-05-28",
  "2018-07-04",
  "2018-09-03",
  "2018-10-08",
  "2018-11-12",
  "2018-11-22",
  "2018-12-25",
  // 2019
  "2019-01-01",
  "2019-01-21",
  "2019-02-18",
  "2019-05-27",
  "2019-07-04",
  "2019-09-02",
  "2019-10-14",
  "2019-11-11",
  "2019-11-28",
  "2019-12-25",
  // 2020
  "2020-01-01",
  "2020-01-20",
  "2020-02-17",
  "2020-05-25",
  "2020-07-03",
  "2020-09-07",
  "2020-10-12",
  "2020-11-11",
  "2020-11-26",
  "2020-12-25",
  // 2021
  "2021-01-01",
  "2021-01-18",
  "2021-01-20",
  "2021-02-15",
  "2021-05-31",
  "2021-06-18",
  "2021-07-05",
  "2021-09-06",
  "2021-10-11",
  "2021-11-11",
  "2021-11-25",
  "2021-12-24",
  // 2022
  "2021-12-31", // note: 2022-01-01 New Year's Day falls on a Saturday, observed on the preceding Friday
  "2022-01-17",
  "2022-02-21",
  "2022-05-30",
  "2022-06-20",
  "2022-07-04",
  "2022-09-05",
  "2022-10-10",
  "2022-11-11",
  "2022-11-24",
  "2022-12-26",
  // 2023
  "2023-01-02",
  "2023-01-16",
  "2023-02-20",
  "2023-05-29",
  "2023-06-19",
  "2023-07-04",
  "2023-09-04",
  "2023-10-09",
  "2023-11-10",
  "2023-11-23",
  "2023-12-25",
  // 2024
  "2024-01-01",
  "2024-01-15",
  "2024-02-19",
  "2024-05-27",
  "2024-06-19",
  "2024-07-04",
  "2024-09-02",
  "2024-10-14",
  "2024-11-11",
  "2024-11-28",
  "2024-12-25",
  // 2025
  "2025-01-01",
  "2025-01-20",
  "2025-01-20",
  "2025-02-17",
  "2025-05-26",
  "2025-06-19",
  "2025-07-04",
  "2025-09-01",
  "2025-10-13",
  "2025-11-11",
  "2025-11-27",
  "2025-12-25",
  // 2026
  "2026-01-01",
  "2026-01-19",
  "2026-02-16",
  "2026-05-25",
  "2026-06-19",
  "2026-07-03",
  "2026-09-07",
  "2026-10-12",
  "2026-11-11",
  "2026-11-26",
  "2026-12-25",
  // 2027
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-10-11",
  "2027-11-11",
  "2027-11-25",
  "2027-12-24",
  // 2028
  "2027-12-31",
  "2028-01-17",
  "2028-02-21",
  "2028-05-29",
  "2028-06-19",
  "2028-07-04",
  "2028-09-04",
  "2028-10-09",
  "2028-11-10",
  "2028-11-23",
  "2028-12-25",
  // 2029
  "2029-01-01",
  "2029-01-15",
  "2029-02-19",
  "2029-05-28",
  "2029-06-19",
  "2029-07-04",
  "2029-09-03",
  "2029-10-08",
  "2029-11-12",
  "2029-11-22",
  "2029-12-25",
  // 2030
  "2030-01-01",
  "2030-01-21",
  "2030-02-18",
  "2030-05-27",
  "2030-06-19",
  "2030-07-04",
  "2030-09-02",
  "2030-10-14",
  "2030-11-11",
  "2030-11-28",
  "2030-12-25",
];

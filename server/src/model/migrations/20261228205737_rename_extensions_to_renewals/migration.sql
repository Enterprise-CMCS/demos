BEGIN;

ALTER TABLE "extension" RENAME TO "renewal";
ALTER TABLE "extension_history" RENAME TO "renewal_history";
ALTER TABLE "extension_application_type_limit" RENAME TO "renewal_application_type_limit";

ALTER TABLE "renewal" RENAME CONSTRAINT "extension_pkey" TO "renewal_pkey";
ALTER TABLE "renewal_history" RENAME CONSTRAINT "extension_history_pkey" TO "renewal_history_pkey";
ALTER TABLE "renewal_application_type_limit" RENAME CONSTRAINT "extension_application_type_limit_pkey" TO "renewal_application_type_limit_pkey";

ALTER INDEX "extension_id_application_type_id_key" RENAME TO "renewal_id_application_type_id_key";
ALTER SEQUENCE "extension_history_revision_id_seq" RENAME TO "renewal_history_revision_id_seq";

ALTER TABLE "renewal" RENAME CONSTRAINT "extension_id_application_type_id_fkey" TO "renewal_id_application_type_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_application_type_id_fkey" TO "renewal_application_type_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_demonstration_id_demonstration_status_id_fkey" TO "renewal_demonstration_id_demonstration_status_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_demonstration_status_id_fkey" TO "renewal_demonstration_status_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_status_id_fkey" TO "renewal_status_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_current_phase_id_fkey" TO "renewal_current_phase_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_clearance_level_id_fkey" TO "renewal_clearance_level_id_fkey";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_signature_level_id_fkey" TO "renewal_signature_level_id_fkey";
ALTER TABLE "renewal_application_type_limit" RENAME CONSTRAINT "extension_application_type_limit_id_fkey" TO "renewal_application_type_limit_id_fkey";

ALTER TABLE "renewal" RENAME CONSTRAINT "check_extension_non_null_fields_when_approved" TO "check_renewal_non_null_fields_when_approved";
ALTER TABLE "renewal" RENAME CONSTRAINT "extension_signature_level_check" TO "renewal_signature_level_check";

COMMIT;

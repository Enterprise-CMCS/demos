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

DO $migration$
BEGIN
	IF to_regprocedure('demos_app.log_changes_extension()') IS NOT NULL THEN
		EXECUTE $definition$
			CREATE OR REPLACE FUNCTION demos_app.log_changes_extension()
			RETURNS TRIGGER AS $function$
			DECLARE
				changed_row demos_app.renewal%ROWTYPE;
				change_type demos_app.revision_type_enum;
			BEGIN
				IF TG_OP = 'DELETE' THEN
					changed_row := OLD;
					change_type := 'D';
				ELSE
					changed_row := NEW;
					change_type := CASE TG_OP
						WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
						WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
					END;
				END IF;

				INSERT INTO demos_app.renewal_history (
					revision_type, id, application_type_id, demonstration_id,
					name, description, effective_date, status_id, status_updated_at,
					current_phase_id, clearance_level_id, signature_level_id,
					created_at, updated_at
				) VALUES (
					change_type, changed_row.id, changed_row.application_type_id,
					changed_row.demonstration_id, changed_row.name, changed_row.description,
					changed_row.effective_date, changed_row.status_id, changed_row.status_updated_at,
					changed_row.current_phase_id, changed_row.clearance_level_id,
					changed_row.signature_level_id, changed_row.created_at, changed_row.updated_at
				);
				RETURN changed_row;
			END;
			$function$ LANGUAGE plpgsql;
		$definition$;
	END IF;

	IF to_regprocedure('demos_app.check_application_type_record_exists()') IS NOT NULL THEN
		EXECUTE $definition$
			CREATE OR REPLACE FUNCTION demos_app.check_application_type_record_exists()
			RETURNS TRIGGER AS $function$
			BEGIN
				IF NEW.application_type_id = 'Amendment' THEN
					IF NOT EXISTS (SELECT 1 FROM demos_app.amendment WHERE amendment.id = NEW.id) THEN
						RAISE EXCEPTION 'No matching record in demos_app.amendment for application %', NEW.id;
					END IF;
				ELSIF NEW.application_type_id = 'Demonstration' THEN
					IF NOT EXISTS (SELECT 1 FROM demos_app.demonstration WHERE demonstration.id = NEW.id) THEN
						RAISE EXCEPTION 'No matching record in demos_app.demonstration for application %', NEW.id;
					END IF;
				ELSIF NEW.application_type_id IN ('Extension', 'Renewal') THEN
					IF NOT EXISTS (SELECT 1 FROM demos_app.renewal WHERE renewal.id = NEW.id) THEN
						RAISE EXCEPTION 'No matching record in demos_app.renewal for application %', NEW.id;
					END IF;
				END IF;
				RETURN NEW;
			END;
			$function$ LANGUAGE plpgsql;
		$definition$;
	END IF;

	IF NOT EXISTS (SELECT 1 FROM demos_app.application_type WHERE id = 'Extension')
		OR NOT EXISTS (SELECT 1 FROM demos_app.renewal_application_type_limit WHERE id = 'Extension')
		OR NOT EXISTS (SELECT 1 FROM demos_app.permission WHERE id = 'View All Extensions')
		OR NOT EXISTS (SELECT 1 FROM demos_app.permission WHERE id = 'View Extensions on Assigned Demonstrations')
	THEN
		RAISE EXCEPTION 'Expected extension application type and permissions are missing';
	END IF;
END
$migration$;

INSERT INTO demos_app.application_type (id) VALUES ('Renewal');
INSERT INTO demos_app.renewal_application_type_limit (id) VALUES ('Renewal');

UPDATE demos_app.application
SET application_type_id = 'Renewal'
WHERE application_type_id = 'Extension';

DELETE FROM demos_app.renewal_application_type_limit WHERE id = 'Extension';
DELETE FROM demos_app.application_type WHERE id = 'Extension';

UPDATE demos_app.permission
SET id = CASE id
	WHEN 'View All Extensions' THEN 'View All Renewals'
	WHEN 'View Extensions on Assigned Demonstrations' THEN 'View Renewals on Assigned Demonstrations'
END
WHERE id IN ('View All Extensions', 'View Extensions on Assigned Demonstrations');

COMMIT;

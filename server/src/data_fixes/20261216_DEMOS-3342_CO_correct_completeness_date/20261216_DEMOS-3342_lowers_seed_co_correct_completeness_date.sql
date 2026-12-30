-- ticket:             DEMOS-3342
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       dev, test, impl
-- expected_rows:      8
-- source:             Synthetic lower-environment fixture for DEMOS-3342
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            20261216_DEMOS-3342_revert_lowers_seed_co_correct_completeness_date.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
	synthetic_person_id CONSTANT uuid := 'b229f2a0-867b-4e98-b66d-f9b78e8355c4'::uuid;
	demonstration_id CONSTANT uuid := '18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid;
	extension_id CONSTANT uuid := 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid;
	affected_rows int;
	total_rows int := 0;
BEGIN
	IF EXISTS (SELECT 1 FROM demos_app.application WHERE id IN (demonstration_id, extension_id))
	   OR EXISTS (SELECT 1 FROM demos_app.person WHERE id = synthetic_person_id) THEN
		RAISE EXCEPTION 'A DEMOS-3342 synthetic fixture ID already exists';
	END IF;

	INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
	VALUES (synthetic_person_id, 'demos-cms-user', 'demos-3342-b229f2a0-867b-4e98-b66d-f9b78e8355c4@example.invalid',
			'Synthetic', 'Integration', CURRENT_TIMESTAMP);
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
	VALUES (demonstration_id, 'Demonstration', false), (extension_id, 'Extension', false);
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.demonstration (
		id, application_type_id, name, effective_date, expiration_date, sdg_division_id,
		signature_level_id, status_id, current_phase_id, state_id, updated_at
	) VALUES (
		demonstration_id, 'Demonstration', 'Synthetic Colorado Demonstration',
		'2020-01-01 00:00:00-05'::timestamptz, '2030-01-01 00:00:00-05'::timestamptz,
		'Division of System Reform Demonstrations', 'OA', 'Approved', 'Concept', 'CO', CURRENT_TIMESTAMP
	);
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.demonstration_role_assignment
		(person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
	VALUES (synthetic_person_id, demonstration_id, 'Project Officer', 'CO', 'demos-cms-user', 'Demonstration');
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
	VALUES (synthetic_person_id, demonstration_id, 'Project Officer');
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.extension (
		id, application_type_id, demonstration_id, demonstration_status_id,
		name, status_id, current_phase_id, updated_at
	) VALUES (
		extension_id, 'Extension', demonstration_id, 'Approved',
		'Synthetic Colorado Extension', 'Pre-Submission', 'Concept', CURRENT_TIMESTAMP
	);
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
	VALUES (extension_id, 'State Application Deemed Complete', '2025-11-05 00:00:00-05'::timestamptz, CURRENT_TIMESTAMP);
	GET DIAGNOSTICS affected_rows = ROW_COUNT;
	total_rows := total_rows + affected_rows;

	IF total_rows <> 8 THEN
		RAISE EXCEPTION 'Expected 8 synthetic rows, inserted %', total_rows;
	END IF;
	INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (total_rows);
END
$$;

SELECT count(*) AS seeded_date_count, max(date_value) AS state_application_deemed_complete
FROM demos_app.application_date
WHERE application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
  AND date_type_id = 'State Application Deemed Complete';

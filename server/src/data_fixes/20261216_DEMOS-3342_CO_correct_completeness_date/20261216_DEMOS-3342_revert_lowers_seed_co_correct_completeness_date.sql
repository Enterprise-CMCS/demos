-- ticket:             DEMOS-3342
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       dev, test, impl
-- expected_rows:      8
-- source:             Revert synthetic lower-environment fixture for DEMOS-3342
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            none
-- reverses:           20261216_DEMOS-3342_lowers_seed_co_correct_completeness_date.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    synthetic_person_id CONSTANT uuid := 'b229f2a0-867b-4e98-b66d-f9b78e8355c4'::uuid;
    target_demonstration_id CONSTANT uuid := '18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid;
    extension_id CONSTANT uuid := 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid;
    affected_rows int;
    total_rows int := 0;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM demos_app.person AS person
        JOIN demos_app.primary_demonstration_role_assignment AS primary_role
          ON primary_role.person_id = person.id AND primary_role.role_id = 'Project Officer'
        JOIN demos_app.demonstration AS demonstration ON demonstration.id = primary_role.demonstration_id
        JOIN demos_app.extension AS extension ON extension.demonstration_id = demonstration.id
        WHERE person.id = synthetic_person_id
          AND person.email = 'demos-3342-b229f2a0-867b-4e98-b66d-f9b78e8355c4@example.invalid'
          AND demonstration.id = target_demonstration_id AND demonstration.name = 'Synthetic Colorado Demonstration'
          AND demonstration.state_id = 'CO'
          AND extension.id = extension_id AND extension.name = 'Synthetic Colorado Extension'
    ) THEN
        RAISE EXCEPTION 'The DEMOS-3342 synthetic fixture does not match the expected records';
    END IF;

    DELETE FROM demos_app.application_date
    WHERE application_id = extension_id AND date_type_id = 'State Application Deemed Complete'
      AND date_value = '2025-11-05 00:00:00-05'::timestamptz;
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.application_date
    WHERE application_id IN (target_demonstration_id, extension_id)
      AND date_type_id = 'Concept Start Date'
      AND created_at = updated_at;

    DELETE FROM demos_app.application_phase AS application_phase
    USING demos_app.phase AS phase
    WHERE application_phase.application_id IN (target_demonstration_id, extension_id)
      AND application_phase.phase_id = phase.id
      AND phase.phase_number > 0
      AND application_phase.phase_status_id = CASE WHEN phase.phase_number = 1 THEN 'Started' ELSE 'Not Started' END
      AND application_phase.created_at = application_phase.updated_at;

    DELETE FROM demos_app.primary_demonstration_role_assignment
    WHERE person_id = synthetic_person_id AND demonstration_id = target_demonstration_id AND role_id = 'Project Officer';
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.demonstration_role_assignment
    WHERE person_id = synthetic_person_id AND demonstration_id = target_demonstration_id AND role_id = 'Project Officer';
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.application WHERE id IN (target_demonstration_id, extension_id);
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.extension WHERE id = extension_id AND demonstration_id = target_demonstration_id;
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.demonstration WHERE id = target_demonstration_id;
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    DELETE FROM demos_app.person_state WHERE person_id = synthetic_person_id;
    DELETE FROM demos_app.person WHERE id = synthetic_person_id;
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    total_rows := total_rows + affected_rows;

    IF total_rows <> 8 THEN
        RAISE EXCEPTION 'Expected 8 synthetic rows, deleted %', total_rows;
    END IF;
    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (total_rows);
END
$$;

SELECT count(*) AS remaining_applications
FROM demos_app.application
WHERE id IN ('18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid, 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid);

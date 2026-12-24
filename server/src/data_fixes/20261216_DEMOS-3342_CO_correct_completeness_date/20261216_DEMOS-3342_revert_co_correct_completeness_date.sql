-- ticket:             DEMOS-3342
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      1
-- source:             Revert DEMOS-3342 completeness date correction
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            none
-- reverses:           20261216_DEMOS-3342_co_correct_completeness_date.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    affected_rows int;
    expected_rows int := 1;
BEGIN
    UPDATE demos_app.application_date AS application_date
    SET date_value = '2025-11-05 00:00:00-05':timestamptz,
        updated_at = CURRENT_TIMESTAMP
    WHERE application_date.application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
      AND application_date.date_type_id = 'State Application Deemed Complete'
      AND application_date.date_value = '2025-01-06 00:00:00-05':timestamptz
      AND EXISTS (
          SELECT 1 FROM demos_app.application_date_history AS history
          JOIN demos_app.data_fix_log AS fix
            ON fix.file_name = '20261216_DEMOS-3342_co_correct_completeness_date.sql'
           AND history.modified_at = fix.applied_at
          WHERE history.application_id = application_date.application_id
            AND history.date_type_id = application_date.date_type_id
            AND history.revision_type = 'U'
            AND history.date_value = application_date.date_value
            AND history.revision_id = (
                SELECT max(latest.revision_id) FROM demos_app.application_date_history AS latest
                WHERE latest.application_id = history.application_id
                  AND latest.date_type_id = history.date_type_id
            )
      );

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> expected_rows THEN
        RAISE EXCEPTION 'Expected % rows affected, got %', expected_rows, affected_rows;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (affected_rows);
END
$$;

SELECT count(*) AS date_count, max(date_value) AS state_application_deemed_complete
FROM demos_app.application_date
WHERE application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
  AND date_type_id = 'State Application Deemed Complete';

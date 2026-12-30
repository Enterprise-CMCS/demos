-- ticket:             DEMOS-3342
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      1
-- source:             DEMOS-3342 request and completeness screenshot
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            20261216_DEMOS-3342_revert_co_correct_completeness_date.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    affected_rows int;
    expected_rows int := 1;
BEGIN
    UPDATE demos_app.application_date AS application_date
    SET date_value = '2025-01-06 00:00:00-05'::timestamptz,
        updated_at = CURRENT_TIMESTAMP
    WHERE application_date.application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
      AND application_date.date_type_id = 'State Application Deemed Complete'
      AND application_date.date_value = '2025-11-05 00:00:00-05'::timestamptz
      AND EXISTS (
          SELECT 1 FROM demos_app.extension AS extension
          JOIN demos_app.demonstration AS demonstration
            ON demonstration.id = extension.demonstration_id
          WHERE extension.id = application_date.application_id
            AND extension.demonstration_id = '18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid
            AND demonstration.state_id = 'CO'
      )
      AND NOT EXISTS (
          SELECT 1 FROM demos_app.application_date AS submitted
          WHERE submitted.application_id = application_date.application_id
            AND submitted.date_type_id = 'State Application Submitted Date'
            AND submitted.date_value <= '2025-01-06 00:00:00-05'::timestamptz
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

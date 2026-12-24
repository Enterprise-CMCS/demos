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
BEGIN
    UPDATE demos_app.application_date AS application_date
    SET date_value = TIMESTAMP '2025-11-05 00:00:00' AT TIME ZONE 'America/New_York',
        updated_at = CURRENT_TIMESTAMP
    WHERE application_date.application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
      AND application_date.date_type_id = 'State Application Deemed Complete'
      AND application_date.date_value = TIMESTAMP '2025-01-06 00:00:00' AT TIME ZONE 'America/New_York'
      AND EXISTS (
          SELECT 1 FROM demos_app.extension AS extension
          WHERE extension.id = application_date.application_id
            AND extension.demonstration_id = '18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid
      );

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> 1 THEN
        RAISE EXCEPTION 'expected to revert one state application deemed complete date; reverted %', affected_rows;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (affected_rows);
END
$$;

SELECT count(*) AS date_count, max(date_value) AS state_application_deemed_complete
FROM demos_app.application_date
WHERE application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
  AND date_type_id = 'State Application Deemed Complete';

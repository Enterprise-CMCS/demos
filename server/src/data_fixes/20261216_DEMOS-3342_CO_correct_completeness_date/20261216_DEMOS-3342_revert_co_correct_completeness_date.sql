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
    WITH changed AS (
        SELECT history.application_id,
               history.date_type_id,
               max(history.revision_id) AS first_revision_id
        FROM demos_app.application_date_history AS history
        WHERE history.application_id = 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid
          AND history.date_type_id = 'State Application Deemed Complete'
          AND history.revision_type = 'U'
          AND history.date_value = '2025-01-06 00:00:00-05'::timestamptz
        GROUP BY history.application_id, history.date_type_id
    )
    UPDATE demos_app.application_date AS application_date
    SET date_value = previous.date_value,
        created_at = previous.created_at,
        updated_at = previous.updated_at,
        is_migrated_from_pmda = previous.is_migrated_from_pmda
    FROM changed
    CROSS JOIN LATERAL (
        SELECT history.date_value,
               history.created_at,
               history.updated_at,
               history.is_migrated_from_pmda
        FROM demos_app.application_date_history AS history
        WHERE history.application_id = changed.application_id
          AND history.date_type_id = changed.date_type_id
          AND history.revision_id < changed.first_revision_id
        ORDER BY history.revision_id DESC
        LIMIT 1
    ) AS previous
    WHERE application_date.application_id = changed.application_id
      AND application_date.date_type_id = changed.date_type_id
      AND application_date.date_value = '2025-01-06 00:00:00-05'::timestamptz;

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

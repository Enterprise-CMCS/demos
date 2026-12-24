-- ticket:             DEMOS-3362
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       local, prod
-- expected_rows:      1
-- source:             Reverse Utah state application submitted date correction from DEMOS-3362
-- runner:             demosdfx
-- requires_migration: 20260312131729_prisma_init_baseline
-- reverse:            none
-- reverses:           20261223_DEMOS-3362_reset_state_application_submitted_date_utah.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    v_rows_affected int;
BEGIN
    WITH changed AS (
        SELECT history.application_id,
               history.date_type_id,
               max(history.revision_id) AS first_revision_id
        FROM demos_app.application_date_history AS history
        WHERE history.application_id = '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid
          AND history.date_type_id = 'State Application Submitted Date'
          AND history.revision_type = 'U'
          AND history.date_value = '2024-11-22 00:00:00-05'::timestamptz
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
      AND application_date.date_value = '2024-11-22 00:00:00-05'::timestamptz;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Utah State Application Submitted Date row to revert, but % rows were affected', v_rows_affected;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_rows_affected);
END
$$;

SELECT
    result.rows_affected,
    COUNT(application_date.application_id) AS matching_rows,
    MAX(application_date.date_value) AT TIME ZONE 'America/New_York' AS submitted_date_eastern
FROM pg_temp.data_fix_result AS result
LEFT JOIN demos_app.application_date AS application_date
    ON application_date.application_id = '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid
   AND application_date.date_type_id = 'State Application Submitted Date'
GROUP BY result.rows_affected;

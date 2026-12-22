-- ticket:             DEMOS-3362
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       local, prod
-- expected_rows:      4
-- source:             Reverse parent deletion and renewal correction from DEMOS-3362
-- runner:             demosdfx
-- requires_migration: 20260312131729_prisma_init_baseline
-- reverse:            none
-- reverses:           20261222_DEMOS-3362_federal_comment_period_michigan.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    v_rows_affected int;
    v_total_rows int := 0;
BEGIN
    UPDATE demos_app.application_date
    SET date_value = '2025-12-31 00:00:00-05'::timestamptz,
        updated_at = current_timestamp
    WHERE application_id = 'c318427e-7f22-41f1-ac75-cf02ae484e2e'::uuid
      AND date_type_id = 'Federal Comment Period Start Date'
      AND date_value = '2026-01-06 00:00:00-05'::timestamptz
      AND is_migrated_from_pmda = false;
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint renewal start-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    UPDATE demos_app.application_date
    SET date_value = '2026-01-30 23:59:59.999-05'::timestamptz,
        updated_at = current_timestamp
    WHERE application_id = 'c318427e-7f22-41f1-ac75-cf02ae484e2e'::uuid
      AND date_type_id = 'Federal Comment Period End Date'
      AND date_value = '2026-02-05 23:59:59.999-05'::timestamptz
      AND is_migrated_from_pmda = false;
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint renewal end-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    INSERT INTO demos_app.application_date (
        application_id, date_type_id, date_value, created_at, updated_at, is_migrated_from_pmda
    ) VALUES (
        'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid,
        'Federal Comment Period Start Date',
        '2026-01-06 00:00:00-05'::timestamptz,
        current_timestamp,
        current_timestamp,
        false
    );
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint parent start-date row to restore, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    INSERT INTO demos_app.application_date (
        application_id, date_type_id, date_value, created_at, updated_at, is_migrated_from_pmda
    ) VALUES (
        'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid,
        'Federal Comment Period End Date',
        '2026-02-05 23:59:59.999-05'::timestamptz,
        current_timestamp,
        current_timestamp,
        false
    );
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint parent end-date row to restore, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);
END
$$;

WITH targets(label, application_id) AS (
    VALUES
        ('Parent', 'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid),
        ('Renewal', 'c318427e-7f22-41f1-ac75-cf02ae484e2e'::uuid)
)
SELECT
    result.rows_affected,
    targets.label,
    targets.application_id,
    COUNT(application_date.date_type_id) AS federal_comment_date_rows,
    MAX(application_date.date_value) FILTER (
        WHERE application_date.date_type_id = 'Federal Comment Period Start Date'
    ) AT TIME ZONE 'America/New_York' AS start_time_eastern,
    MAX(application_date.date_value) FILTER (
        WHERE application_date.date_type_id = 'Federal Comment Period End Date'
    ) AT TIME ZONE 'America/New_York' AS end_time_eastern
FROM pg_temp.data_fix_result AS result
CROSS JOIN targets
LEFT JOIN demos_app.application_date AS application_date
    ON application_date.application_id = targets.application_id
   AND application_date.date_type_id IN (
       'Federal Comment Period Start Date',
       'Federal Comment Period End Date'
   )
GROUP BY result.rows_affected, targets.label, targets.application_id
ORDER BY targets.label;

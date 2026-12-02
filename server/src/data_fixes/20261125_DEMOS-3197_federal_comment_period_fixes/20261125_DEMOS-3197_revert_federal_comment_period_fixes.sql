-- ticket:             DEMOS-3197
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      8
-- source:             Revert Michigan, Utah, Nebraska, and Washington federal comment period corrections
-- runner:             demosctl
-- requires_migration: 20260312131729_prisma_init_baseline
-- reverse:            none
-- reverses:           20261125_DEMOS-3197_federal_comment_period_fixes.sql
--
-- Reverts the Michigan, Utah, Nebraska, and Washington federal comment period corrections.

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    v_application_id CONSTANT uuid := 'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid;
    v_rows_affected int;
    v_total_rows int := 0;
BEGIN

-- NO DATES PREVIOUSLY SO DELETE.
    -- Michigan: Flint Michigan 1115 Demonstration
    DELETE FROM demos_app.application_date
    WHERE application_id = v_application_id
      AND date_type_id = 'Federal Comment Period Start Date'
      AND date_value = '2026-01-06 00:00:00-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint Michigan start-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    DELETE FROM demos_app.application_date
    WHERE application_id = v_application_id
      AND date_type_id = 'Federal Comment Period End Date'
      AND date_value = '2026-02-05 23:59:59.999-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Flint Michigan end-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    -- Nebraska: Substance Use DIsorder Demonstration Program
    DELETE FROM demos_app.application_date
    WHERE application_id = '7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid
      AND date_type_id = 'Federal Comment Period Start Date'
      AND date_value = '2025-11-14 00:00:00-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Nebraska start-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    DELETE FROM demos_app.application_date
    WHERE application_id = '7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid
      AND date_type_id = 'Federal Comment Period End Date'
      AND date_value = '2025-12-14 23:59:59.999-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Nebraska end-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;


    -- Utah: Traditional Healing Demonstration
    DELETE FROM demos_app.application_date
    WHERE application_id = '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid
      AND date_type_id = 'Federal Comment Period Start Date'
      AND date_value = '2024-12-03 00:00:00-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Utah start-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    DELETE FROM demos_app.application_date
    WHERE application_id = '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid
      AND date_type_id = 'Federal Comment Period End Date'
      AND date_value = '2025-01-01 23:59:59.999-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Utah end-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

-- HAS PREVIOUS DATES SO UPDATE.
    -- Washington: Washington Traditional Health Care Practices Demonstration
    UPDATE demos_app.application_date
    SET date_value = '2026-10-03 00:00:00-04'::timestamptz,
      updated_at = current_timestamp
    WHERE application_id = 'f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid
      AND date_type_id = 'Federal Comment Period Start Date'
      AND date_value = '2026-10-06 00:00:00-04'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Washington start-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    UPDATE demos_app.application_date
    SET date_value = '2026-11-02 23:59:59.999-05'::timestamptz,
      updated_at = current_timestamp
    WHERE application_id = 'f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid
      AND date_type_id = 'Federal Comment Period End Date'
      AND date_value = '2026-11-05 23:59:59.999-05'::timestamptz
      AND is_migrated_from_pmda = false;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 Washington end-date row to revert, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + v_rows_affected;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);
END
$$;

SELECT
    result.rows_affected,
    application_ids.application_id,
    COUNT(application_date.application_id) AS remaining_federal_comment_rows
FROM pg_temp.data_fix_result AS result
CROSS JOIN (
    VALUES
        ('eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid),
        ('637b363c-aafd-4210-8a9f-0baa98bec921'::uuid),
        ('7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid),
        ('f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid)
) AS application_ids(application_id)
LEFT JOIN demos_app.application_date
    ON application_date.application_id = application_ids.application_id
   AND application_date.date_type_id IN (
       'Federal Comment Period Start Date',
       'Federal Comment Period End Date'
   )
GROUP BY result.rows_affected, application_ids.application_id
ORDER BY application_ids.application_id;

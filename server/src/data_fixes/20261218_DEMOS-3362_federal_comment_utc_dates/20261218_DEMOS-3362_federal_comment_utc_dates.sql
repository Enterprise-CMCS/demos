-- ticket:             DEMOS-3362
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       local, prod
-- expected_rows:      4
-- source:             DEMOS-3197 federal comment period corrections
-- runner:             demosdfx
-- requires_migration: 20260312131729_prisma_init_baseline
-- reverse:            20261218_DEMOS-3362_revert_federal_comment_utc_dates.sql

-- End-of-day UTC intentionally moves the deadline earlier in Eastern time and
-- does not satisfy the application's Eastern end-of-day validation.

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    target RECORD;
    v_rows_affected int;
    v_total_rows int := 0;
BEGIN
    FOR target IN
        SELECT * FROM (VALUES
            ('eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid, '2026-02-05 23:59:59.999-05'::timestamptz, '2026-02-05 23:59:59.999+00'::timestamptz),
            ('637b363c-aafd-4210-8a9f-0baa98bec921'::uuid, '2025-01-01 23:59:59.999-05'::timestamptz, '2025-01-01 23:59:59.999+00'::timestamptz),
            ('7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid, '2025-12-14 23:59:59.999-05'::timestamptz, '2025-12-14 23:59:59.999+00'::timestamptz),
            ('f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid, '2026-11-05 23:59:59.999-05'::timestamptz, '2026-11-05 23:59:59.999+00'::timestamptz)
        ) AS dates (application_id, old_value, new_value)
    LOOP
        UPDATE demos_app.application_date
        SET date_value = target.new_value, updated_at = current_timestamp
        WHERE application_id = target.application_id
          AND date_type_id = 'Federal Comment Period End Date'
          AND date_value = target.old_value
          AND is_migrated_from_pmda = false;

        GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
        IF v_rows_affected <> 1 THEN
            RAISE EXCEPTION 'Expected 1 end-date row for %, but % rows were affected', target.application_id, v_rows_affected;
        END IF;
        v_total_rows := v_total_rows + v_rows_affected;
    END LOOP;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (v_total_rows);
END
$$;

SELECT
    result.rows_affected,
    application_date.application_id,
    MAX(application_date.date_value) AT TIME ZONE 'UTC' AS end_time_utc,
    MAX(application_date.date_value) AT TIME ZONE 'America/New_York' AS end_time_eastern
FROM pg_temp.data_fix_result AS result
JOIN demos_app.application_date ON application_date.application_id IN (
    'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid,
    '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid,
    '7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid,
    'f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid
)
WHERE application_date.date_type_id = 'Federal Comment Period End Date'
GROUP BY result.rows_affected, application_date.application_id
ORDER BY application_date.application_id;

-- ticket:             DEMOS-3153
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      3
-- source:             Reversal of the DEMOS-3153 demonstration status correction
-- runner:             demosctl
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            none
-- reverses:           20261130_DEMOS-3153_florida_demo_status.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    updated_rows int;
BEGIN
    UPDATE demos_app.demonstration AS demonstration
    SET status_id = 'On-hold',
        status_updated_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    FROM demos_app.demonstration_history AS history
    JOIN demos_app.data_fix_log AS fix
      ON fix.file_name = '20261130_DEMOS-3153_florida_demo_status.sql'
     AND history.modified_at = fix.applied_at
    WHERE demonstration.id IN (
        '9e27d0b2-0734-404e-b824-c7a414be3e38'::uuid,
        '33577ce3-8835-4cb3-987d-cb5489a28d42'::uuid,
        '581c4c42-4712-4628-bf01-b706d28034e7'::uuid
    )
      AND history.id = demonstration.id
      AND history.revision_type = 'U'
      AND history.status_id = 'Under Review'
      AND demonstration.status_id = 'Under Review'
      AND demonstration.status_updated_at = fix.applied_at
      AND demonstration.current_phase_id = history.current_phase_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;

    IF updated_rows <> 3 THEN
        RAISE EXCEPTION 'expected to revert three unchanged demonstrations; reverted %', updated_rows;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (updated_rows);
END
$$;

SELECT count(*) AS target_demonstrations,
       count(*) FILTER (WHERE status_id = 'On-hold') AS on_hold_demonstrations
FROM demos_app.demonstration
WHERE id IN (
    '9e27d0b2-0734-404e-b824-c7a414be3e38'::uuid,
    '33577ce3-8835-4cb3-987d-cb5489a28d42'::uuid,
    '581c4c42-4712-4628-bf01-b706d28034e7'::uuid
);

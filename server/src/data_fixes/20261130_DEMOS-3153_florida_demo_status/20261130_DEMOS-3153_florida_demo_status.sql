-- ticket:             DEMOS-3153
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      3
-- source:             DEMOS-3153 request to clear migrated On-hold demonstration statuses
-- runner:             demosctl
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            20261130_DEMOS-3153_revert_florida_demo_status.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    updated_rows int;
BEGIN
    UPDATE demos_app.demonstration AS demonstration
    SET status_id = 'Under Review',
        status_updated_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE demonstration.id IN (
        '9e27d0b2-0734-404e-b824-c7a414be3e38'::uuid,
        '33577ce3-8835-4cb3-987d-cb5489a28d42'::uuid,
        '581c4c42-4712-4628-bf01-b706d28034e7'::uuid
    )
      AND demonstration.status_id = 'On-hold'
      AND (demonstration.id <> '9e27d0b2-0734-404e-b824-c7a414be3e38'::uuid
           OR demonstration.current_phase_id = 'SDG Preparation')
      AND NOT EXISTS (
          SELECT 1 FROM demos_app.application_phase AS phase
          WHERE phase.application_id = demonstration.id
            AND phase.phase_id = 'Completeness'
            AND phase.phase_status_id = 'Incomplete'
      );
    GET DIAGNOSTICS updated_rows = ROW_COUNT;

    IF updated_rows <> 3 THEN
        RAISE EXCEPTION 'expected to update three On-hold demonstrations; updated %', updated_rows;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (updated_rows);
END
$$;

SELECT count(*) AS target_demonstrations,
       count(*) FILTER (WHERE status_id = 'Under Review') AS under_review_demonstrations
FROM demos_app.demonstration
WHERE id IN (
    '9e27d0b2-0734-404e-b824-c7a414be3e38'::uuid,
    '33577ce3-8835-4cb3-987d-cb5489a28d42'::uuid,
    '581c4c42-4712-4628-bf01-b706d28034e7'::uuid
);

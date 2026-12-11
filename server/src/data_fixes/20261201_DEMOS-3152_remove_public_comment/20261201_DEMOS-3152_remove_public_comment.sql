-- ticket:             DEMOS-3152
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      1
-- source:             DEMOS-3152 request to remove the duplicate deliverable comment
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            20261201_DEMOS-3152_revert_remove_public_comment.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    deleted_rows int;
BEGIN
    DELETE FROM demos_app.public_comment
    WHERE id = 'cefd8fb1-b5f3-4d63-a5ed-ceef2ff92c90'::uuid
      AND deliverable_id = '32457d7d-c058-4f13-81e3-d03d1e522ee6'::uuid;
    GET DIAGNOSTICS deleted_rows = ROW_COUNT;

    IF deleted_rows <> 1 THEN
        RAISE EXCEPTION 'expected to delete one matching public comment; deleted %', deleted_rows;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM demos_app.public_comment_history
        WHERE id = 'cefd8fb1-b5f3-4d63-a5ed-ceef2ff92c90'::uuid
          AND deliverable_id = '32457d7d-c058-4f13-81e3-d03d1e522ee6'::uuid
          AND revision_type = 'D'
          AND modified_at = CURRENT_TIMESTAMP
    ) THEN
        RAISE EXCEPTION 'expected public comment deletion history for reversal';
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (deleted_rows);
END
$$;

SELECT count(*) AS deliverable_public_comment_count,
       count(*) FILTER (WHERE id = 'cefd8fb1-b5f3-4d63-a5ed-ceef2ff92c90'::uuid) AS target_public_comment_count
FROM demos_app.public_comment
WHERE deliverable_id = '32457d7d-c058-4f13-81e3-d03d1e522ee6'::uuid;

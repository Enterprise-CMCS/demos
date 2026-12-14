-- ticket:             DEMOS-3152
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      1
-- source:             Reversal of the DEMOS-3152 public comment removal
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            none
-- reverses:           20261201_DEMOS-3152_remove_public_comment.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    restored_rows int;
BEGIN
    INSERT INTO demos_app.public_comment (
        id, deliverable_id, author_user_id, content, created_at, updated_at, is_migrated_from_pmda
    )
    SELECT history.id, history.deliverable_id, history.author_user_id, history.content,
           history.created_at, history.updated_at, history.is_migrated_from_pmda
    FROM demos_app.public_comment_history AS history
    JOIN demos_app.data_fix_log AS fix
      ON fix.file_name = '20261201_DEMOS-3152_remove_public_comment.sql'
     AND history.modified_at = fix.applied_at
    JOIN demos_app.deliverable AS deliverable
      ON deliverable.id = history.deliverable_id
     AND deliverable.status_id <> 'Deleted'
    WHERE history.id = 'cefd8fb1-b5f3-4d63-a5ed-ceef2ff92c90'::uuid
      AND history.deliverable_id = '32457d7d-c058-4f13-81e3-d03d1e522ee6'::uuid
      AND history.revision_type = 'D'
      AND history.revision_id = (
          SELECT max(latest.revision_id)
          FROM demos_app.public_comment_history AS latest
          WHERE latest.id = history.id
      );
    GET DIAGNOSTICS restored_rows = ROW_COUNT;

    IF restored_rows <> 1 THEN
        RAISE EXCEPTION 'expected to restore one public comment from the latest deletion history; restored %', restored_rows;
    END IF;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (restored_rows);
END
$$;

SELECT count(*) AS deliverable_public_comment_count,
       count(*) FILTER (WHERE id = 'cefd8fb1-b5f3-4d63-a5ed-ceef2ff92c90'::uuid) AS target_public_comment_count
FROM demos_app.public_comment
WHERE deliverable_id = '32457d7d-c058-4f13-81e3-d03d1e522ee6'::uuid;


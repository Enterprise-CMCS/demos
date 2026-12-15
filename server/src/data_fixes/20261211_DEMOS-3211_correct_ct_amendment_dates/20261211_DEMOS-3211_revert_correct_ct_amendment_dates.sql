-- ticket:             DEMOS-3211
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      2
-- source:             Reversal of DEMOS-3211 amendment date correction
-- runner:             demosdfx
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            none
-- reverses:           20261211_DEMOS-3211_correct_ct_amendment_dates.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    affected_rows int;
    total_rows int := 0;
BEGIN
    -- This date WAS INSERTED so we nuke it.
    DELETE FROM demos_app.application_date AS application_date
    WHERE application_date.application_id = '899598ec-0f28-4250-a192-510f8b99f38c'::uuid
      AND application_date.date_type_id = 'State Requested Approval Date'
      AND application_date.date_value = TIMESTAMP '2026-07-01 00:00:00-00' AT TIME ZONE 'America/New_York'
      AND EXISTS (
          SELECT 1 FROM demos_app.application_date_history AS history
          JOIN demos_app.data_fix_log AS fix
            ON fix.file_name = '20261211_DEMOS-3211_correct_ct_amendment_dates.sql'
           AND history.modified_at = fix.applied_at
          WHERE history.application_id = application_date.application_id
            AND history.date_type_id = application_date.date_type_id
            AND history.revision_type = 'I'
            AND history.date_value = application_date.date_value
            AND history.revision_id = (
                SELECT max(latest.revision_id) FROM demos_app.application_date_history AS latest
                WHERE latest.application_id = history.application_id AND latest.date_type_id = history.date_type_id
            )
      );
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> 1 THEN
        RAISE EXCEPTION 'expected to remove one unchanged state requested approval date; removed %', affected_rows;
    END IF;
    total_rows := total_rows + affected_rows;
    -- This date WAS UPDATED so we are restoring it.
    UPDATE demos_app.application_date AS application_date
    SET date_value = TIMESTAMP '2026-06-12 00:00:00-04' AT TIME ZONE 'America/New_York'
    WHERE application_date.application_id = '899598ec-0f28-4250-a192-510f8b99f38c'::uuid
      AND application_date.date_type_id = 'SME Initial Review Date'
      AND application_date.date_value = TIMESTAMP '2026-06-15 00:00:00-04' AT TIME ZONE 'America/New_York'
      AND EXISTS (
          SELECT 1 FROM demos_app.application_date_history AS history
          JOIN demos_app.data_fix_log AS fix
            ON fix.file_name = '20261211_DEMOS-3211_correct_ct_amendment_dates.sql'
           AND history.modified_at = fix.applied_at
          WHERE history.application_id = application_date.application_id
            AND history.date_type_id = application_date.date_type_id
            AND history.revision_type = 'U'
            AND history.date_value = application_date.date_value
            AND history.revision_id = (
                SELECT max(latest.revision_id) FROM demos_app.application_date_history AS latest
                WHERE latest.application_id = history.application_id AND latest.date_type_id = history.date_type_id
            )
      );
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> 1 THEN
        RAISE EXCEPTION 'expected to restore one unchanged SME initial review date; restored %', affected_rows;
    END IF;
    total_rows := total_rows + affected_rows;

    INSERT INTO pg_temp.data_fix_result (rows_affected) VALUES (total_rows);
END
$$;

SELECT count(*) AS date_count,
       max(date_value) FILTER (WHERE date_type_id = 'State Requested Approval Date') AS state_requested_approval_date,
       max(date_value) FILTER (WHERE date_type_id = 'SME Initial Review Date') AS sme_initial_review_date
FROM demos_app.application_date
WHERE application_id = '899598ec-0f28-4250-a192-510f8b99f38c'::uuid
  AND date_type_id IN ('State Requested Approval Date', 'SME Initial Review Date');

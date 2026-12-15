-- ticket:             DEMOS-3211
-- author:             Dustin Horning
-- data_owner:         Stephanie Hauf
-- environments:       prod
-- expected_rows:      2
-- source:             DEMOS-3211 request and amendment date preflight
-- runner:             demosctl
-- requires_migration: 20261104004932_add_data_fix_log
-- reverse:            20261211_DEMOS-3211_revert_correct_ct_amendment_dates.sql

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    affected_rows int;
    total_rows int := 0;
BEGIN
    -- This date DOES NOT exist. Inserting.
    INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
    SELECT amendment.id, 'State Requested Approval Date', TIMESTAMP '2026-07-01 00:00:00' AT TIME ZONE 'America/New_York', CURRENT_TIMESTAMP
    FROM demos_app.amendment AS amendment
    WHERE amendment.id = '899598ec-0f28-4250-a192-510f8b99f38c'::uuid
      AND amendment.demonstration_id = '2d326167-7d42-4310-afc8-f68b19dd6065'::uuid
      AND NOT EXISTS (
          SELECT 1 FROM demos_app.application_date AS existing
          WHERE existing.application_id = amendment.id
            AND existing.date_type_id = 'State Requested Approval Date'
      );
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> 1 THEN
        RAISE EXCEPTION 'expected to insert one state requested approval date; inserted %', affected_rows;
    END IF;
    total_rows := total_rows + affected_rows;

    -- This date DOES exist. Updating.
    UPDATE demos_app.application_date AS application_date
    SET date_value = TIMESTAMP '2026-06-15 00:00:00' AT TIME ZONE 'America/New_York'
    WHERE application_date.application_id = '899598ec-0f28-4250-a192-510f8b99f38c'::uuid
      AND application_date.date_type_id = 'SME Initial Review Date'
      AND application_date.date_value = '2026-06-12 00:00:00-04'::timestamptz
      AND EXISTS (
          SELECT 1 FROM demos_app.amendment AS amendment
          WHERE amendment.id = application_date.application_id
            AND amendment.demonstration_id = '2d326167-7d42-4310-afc8-f68b19dd6065'::uuid
      );
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows <> 1 THEN
        RAISE EXCEPTION 'expected to update one SME initial review date; updated %', affected_rows;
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

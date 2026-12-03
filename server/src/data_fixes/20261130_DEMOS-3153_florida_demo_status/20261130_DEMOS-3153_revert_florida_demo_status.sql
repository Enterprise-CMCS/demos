-- ticket:        DEMOS-3153
-- author:        Dustin Horning
-- data_owner:    Stephanie Hauf
-- environments:  prod
-- expected_rows: 1
-- source:        Reversal of the DEMOS-3153 Florida demonstration status correction
-- runner:        psql
-- reverse:       none
-- reverses:      20261130_DEMOS-3153_florida_demo_status.sql
--
-- Restores On-hold only if the demonstration remains at SDG Preparation.

\set ON_ERROR_STOP on

\if :{?apply}
\else
    \set apply false
\endif

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM demos_app.demonstration
        WHERE id = '9e27d0b2-0734-404e-b824-c7a414be3e38'
          AND status_id = 'Under Review'
          AND current_phase_id = 'SDG Preparation'
    ) <> 1 THEN
        RAISE EXCEPTION 'expected the Florida demonstration to be Under Review at SDG Preparation';
    END IF;
END
$$;

UPDATE demos_app.demonstration
SET
    status_id = 'On-hold',
    status_updated_at = CURRENT_TIMESTAMP,
    updated_at = CURRENT_TIMESTAMP
WHERE id = '9e27d0b2-0734-404e-b824-c7a414be3e38'
  AND status_id = 'Under Review'
  AND current_phase_id = 'SDG Preparation';

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM demos_app.demonstration
        WHERE id = '9e27d0b2-0734-404e-b824-c7a414be3e38'
          AND status_id = 'On-hold'
          AND current_phase_id = 'SDG Preparation'
    ) <> 1 THEN
        RAISE EXCEPTION 'expected the Florida demonstration status to be On-hold';
    END IF;
END
$$;

\if :apply
COMMIT;
\else
ROLLBACK;
\endif

-- ticket:        DEMOS-3153
-- author:        Dustin Horning
-- data_owner:    Stephanie Hauf
-- environments:  prod
-- expected_rows: 1
-- source:        Florida demonstration phase and status history reviewed for DEMOS-3153
-- runner:        psql
-- reverse:       20261130_DEMOS-3153_revert_florida_demo_status.sql
--
-- Corrects the stale On-hold status after confirming the demonstration has
-- advanced to SDG Preparation and has no current Incomplete phase.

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
          AND status_id = 'On-hold'
          AND current_phase_id = 'SDG Preparation'
    ) <> 1 THEN
        RAISE EXCEPTION 'expected the Florida demonstration to be On-hold at SDG Preparation';
    END IF;
END
$$;

UPDATE demos_app.demonstration
SET
    status_id = 'Under Review',
    status_updated_at = CURRENT_TIMESTAMP,
    updated_at = CURRENT_TIMESTAMP
WHERE id = '9e27d0b2-0734-404e-b824-c7a414be3e38'
  AND status_id = 'On-hold'
  AND current_phase_id = 'SDG Preparation';

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM demos_app.demonstration
        WHERE id = '9e27d0b2-0734-404e-b824-c7a414be3e38'
          AND status_id = 'Under Review'
          AND current_phase_id = 'SDG Preparation'
    ) <> 1 THEN
        RAISE EXCEPTION 'expected the Florida demonstration status to be Under Review';
    END IF;
END
$$;

\if :apply
COMMIT;
\else
ROLLBACK;
\endif

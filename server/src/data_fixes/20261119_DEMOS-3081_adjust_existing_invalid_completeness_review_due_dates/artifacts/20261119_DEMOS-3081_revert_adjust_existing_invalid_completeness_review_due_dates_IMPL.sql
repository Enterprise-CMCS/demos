-- ticket:             DEMOS-3081
-- author:             Connor J. Parke
-- data_owner:         n/a
-- environments:       prod
-- expected_rows:      35
-- source:             Changes in validation rules for completeness review due dates requires updating existing values
-- runner:             demosctl
-- requires_migration: 20260312131729_prisma_init_baseline
-- reverse:            none
-- reverses:           20261119_DEMOS-3081_adjust_existing_invalid_completeness_review_due_dates_IMPL.sql
--
-- IMPL ENVIRONMENT ONLY
-- Reverts the adjustment for existing invalid completeness review due dates to comply with updated validation rules

CREATE TEMPORARY TABLE data_fix_result (rows_affected INT) ON COMMIT DROP;

DO $$
DECLARE
    v_rows_affected int;
    v_total_rows int := 0;
BEGIN
    UPDATE demos_app.application_date SET date_value = '2026-09-05 23:59:59.999-04' WHERE application_id = 'c5d41029-3be7-451e-937d-43a4ff6b7c56' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-04 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=c5d41029-3be7-451e-937d-43a4ff6b7c56, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-30 23:59:59.999-04' WHERE application_id = 'f00fcac8-3399-45d0-b7fb-3e16c139db55' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-08-28 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=f00fcac8-3399-45d0-b7fb-3e16c139db55, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-01 23:59:59.999-04' WHERE application_id = 'a8f78040-d4f4-42c5-a7bf-c15c12790f65' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-07-31 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=a8f78040-d4f4-42c5-a7bf-c15c12790f65, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-01 23:59:59.999-04' WHERE application_id = '0d6597d1-bb01-42fa-8bbd-1332d23b01bd' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-07-31 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=0d6597d1-bb01-42fa-8bbd-1332d23b01bd, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-01 23:59:59.999-04' WHERE application_id = 'b1ed8916-e298-4c90-92f3-5c388f5bcd86' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-07-31 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=b1ed8916-e298-4c90-92f3-5c388f5bcd86, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-02 23:59:59.999-04' WHERE application_id = '76a8ab2c-8890-4ed4-a8c4-a5135db451af' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-07-31 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=76a8ab2c-8890-4ed4-a8c4-a5135db451af, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-05 23:59:59.999-04' WHERE application_id = '2c338bec-ed95-4958-8a07-bd9baad3ab38' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-04 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=2c338bec-ed95-4958-8a07-bd9baad3ab38, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-06 23:59:59.999-04' WHERE application_id = '53f4d223-2904-40a4-8afd-b042a0604106' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-04 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=53f4d223-2904-40a4-8afd-b042a0604106, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-08 23:59:59.999-04' WHERE application_id = 'eebd3d61-4adf-4fa0-8355-daf5eef91dee' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-08-07 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=eebd3d61-4adf-4fa0-8355-daf5eef91dee, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-20 23:59:59.999-04' WHERE application_id = '8d752086-5755-404b-8b44-98c10e847b18' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-18 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=8d752086-5755-404b-8b44-98c10e847b18, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-22 23:59:59.999-04' WHERE application_id = '1fc353c0-230f-4a83-9405-1f646235ecb3' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-08-21 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=1fc353c0-230f-4a83-9405-1f646235ecb3, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-31 23:59:59.999-04' WHERE application_id = '797078fe-ad44-42d6-adbc-439b2909c821' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-30 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=797078fe-ad44-42d6-adbc-439b2909c821, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-31 23:59:59.999-04' WHERE application_id = '1b2b8df6-f5a6-4d98-a4c8-9ff2c2cf6b67' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-30 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=1b2b8df6-f5a6-4d98-a4c8-9ff2c2cf6b67, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-17 23:59:59.999-04' WHERE application_id = '91672edf-7dc0-442d-9623-23e81a9a026d' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-16 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=91672edf-7dc0-442d-9623-23e81a9a026d, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-20 23:59:59.999-04' WHERE application_id = 'cb6a2743-00bf-4713-87d9-03bd94210e49' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-18 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=cb6a2743-00bf-4713-87d9-03bd94210e49, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-08-22 23:59:59.999-04' WHERE application_id = '7e694adf-88e7-42df-95db-de8aa6318e4d' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-08-21 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=7e694adf-88e7-42df-95db-de8aa6318e4d, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-06 23:59:59.999-04' WHERE application_id = 'd5912089-69d1-458f-a248-6664ddf11ffd' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-04 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=d5912089-69d1-458f-a248-6664ddf11ffd, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-12 23:59:59.999-04' WHERE application_id = '664dc957-7c26-44f3-a06a-4959cd2b5bf7' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-09 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=664dc957-7c26-44f3-a06a-4959cd2b5bf7, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-04-19 23:59:59.999-04' WHERE application_id = '06731548-b16e-40cb-b3f5-5c396ea3d7ed' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-04-17 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=06731548-b16e-40cb-b3f5-5c396ea3d7ed, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-13 23:59:59.999-04' WHERE application_id = '11e3f7a0-e6f6-4a33-a3a6-c04b6662a187' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-11 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=11e3f7a0-e6f6-4a33-a3a6-c04b6662a187, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-07 23:59:59.999-04' WHERE application_id = 'cb0b754b-9672-41d5-8e42-c23764c1c27e' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-04 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=cb0b754b-9672-41d5-8e42-c23764c1c27e, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-12 23:59:59.999-04' WHERE application_id = 'e15ab242-2de6-4acc-84c2-4cbe6af764b2' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-09 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=e15ab242-2de6-4acc-84c2-4cbe6af764b2, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-07-04 23:59:59.999-04' WHERE application_id = 'c0589800-e72c-4d56-82fb-b5ccb7b72df9' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-07-02 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=c0589800-e72c-4d56-82fb-b5ccb7b72df9, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-14 23:59:59.999-05' WHERE application_id = '40d75bfb-29df-4aaa-8c9c-613d195b617d' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-13 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=40d75bfb-29df-4aaa-8c9c-613d195b617d, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-10-31 23:59:59.999-04' WHERE application_id = '88e147b2-6b29-4271-a1c0-6d1c19ee2160' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-10-30 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=88e147b2-6b29-4271-a1c0-6d1c19ee2160, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-14 23:59:59.999-05' WHERE application_id = '0cc31581-b115-41ae-b873-6887b0c40c6f' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-13 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=0cc31581-b115-41ae-b873-6887b0c40c6f, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-14 23:59:59.999-05' WHERE application_id = 'ceb5584b-b756-43f9-b9df-8b6c07509df0' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-13 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=ceb5584b-b756-43f9-b9df-8b6c07509df0, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-09-20 23:59:59.999-04' WHERE application_id = 'e32538b2-199e-4338-a773-b640f32fa206' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-09-18 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=e32538b2-199e-4338-a773-b640f32fa206, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-07 23:59:59.999-05' WHERE application_id = 'ef4bf82f-89b0-46db-8828-459dcf649e89' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-06 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=ef4bf82f-89b0-46db-8828-459dcf649e89, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-07 23:59:59.999-05' WHERE application_id = 'c303d93d-1688-4976-8e40-f130957334e0' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-06 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=c303d93d-1688-4976-8e40-f130957334e0, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-12-25 23:59:59.999-05' WHERE application_id = 'e3286457-ce8a-44fc-921b-a080b5050674' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-12-24 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=e3286457-ce8a-44fc-921b-a080b5050674, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2019-01-01 23:59:59.999-05' WHERE application_id = '75a1d09a-c77b-4e6f-9201-83f9a47c327e' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2018-12-31 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=75a1d09a-c77b-4e6f-9201-83f9a47c327e, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2019-05-27 23:59:59.999-04' WHERE application_id = '04bd496f-a4b0-4177-aa61-b5cf2be7e98c' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2019-05-24 23:59:59.999-04';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=04bd496f-a4b0-4177-aa61-b5cf2be7e98c, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2019-11-11 23:59:59.999-05' WHERE application_id = 'de055de1-b173-438f-bbba-aa6b12fe8785' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2019-11-08 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=de055de1-b173-438f-bbba-aa6b12fe8785, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;
UPDATE demos_app.application_date SET date_value = '2026-11-14 23:59:59.999-05' WHERE application_id = 'bb0892b4-6610-4465-a6e4-2394935c3a97' AND date_type_id = 'Completeness Review Due Date' AND date_value = '2026-11-13 23:59:59.999-05';
    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;
    IF v_rows_affected != 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be reverted for application_id=bb0892b4-6610-4465-a6e4-2394935c3a97, but % rows were affected', v_rows_affected;
    END IF;
    v_total_rows := v_total_rows + 1;

    INSERT INTO data_fix_result (rows_affected) VALUES (v_total_rows);
END
$$;

SELECT
    result.rows_affected,
    (
        SELECT count(*) FROM demos_app.application_date
        WHERE
            (
                application_date.application_id = 'c5d41029-3be7-451e-937d-43a4ff6b7c56'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-05 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'f00fcac8-3399-45d0-b7fb-3e16c139db55'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-30 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'a8f78040-d4f4-42c5-a7bf-c15c12790f65'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-01 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '0d6597d1-bb01-42fa-8bbd-1332d23b01bd'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-01 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'b1ed8916-e298-4c90-92f3-5c388f5bcd86'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-01 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '76a8ab2c-8890-4ed4-a8c4-a5135db451af'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-02 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '2c338bec-ed95-4958-8a07-bd9baad3ab38'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-05 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '53f4d223-2904-40a4-8afd-b042a0604106'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-06 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'eebd3d61-4adf-4fa0-8355-daf5eef91dee'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-08 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '8d752086-5755-404b-8b44-98c10e847b18'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-20 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '1fc353c0-230f-4a83-9405-1f646235ecb3'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-22 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '797078fe-ad44-42d6-adbc-439b2909c821'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-31 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '1b2b8df6-f5a6-4d98-a4c8-9ff2c2cf6b67'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-31 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '91672edf-7dc0-442d-9623-23e81a9a026d'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-17 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'cb6a2743-00bf-4713-87d9-03bd94210e49'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-20 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '7e694adf-88e7-42df-95db-de8aa6318e4d'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-08-22 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'd5912089-69d1-458f-a248-6664ddf11ffd'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-06 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '664dc957-7c26-44f3-a06a-4959cd2b5bf7'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-12 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '06731548-b16e-40cb-b3f5-5c396ea3d7ed'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-04-19 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '11e3f7a0-e6f6-4a33-a3a6-c04b6662a187'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-13 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'cb0b754b-9672-41d5-8e42-c23764c1c27e'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-07 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'e15ab242-2de6-4acc-84c2-4cbe6af764b2'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-12 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'c0589800-e72c-4d56-82fb-b5ccb7b72df9'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-07-04 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '40d75bfb-29df-4aaa-8c9c-613d195b617d'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-14 23:59:59.999-05'
            )
            OR (
                application_date.application_id = '88e147b2-6b29-4271-a1c0-6d1c19ee2160'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-10-31 23:59:59.999-04'
            )
            OR (
                application_date.application_id = '0cc31581-b115-41ae-b873-6887b0c40c6f'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-14 23:59:59.999-05'
            )
            OR (
                application_date.application_id = 'ceb5584b-b756-43f9-b9df-8b6c07509df0'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-14 23:59:59.999-05'
            )
            OR (
                application_date.application_id = 'e32538b2-199e-4338-a773-b640f32fa206'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-09-20 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'ef4bf82f-89b0-46db-8828-459dcf649e89'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-07 23:59:59.999-05'
            )
            OR (
                application_date.application_id = 'c303d93d-1688-4976-8e40-f130957334e0'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-07 23:59:59.999-05'
            )
            OR (
                application_date.application_id = 'e3286457-ce8a-44fc-921b-a080b5050674'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-12-25 23:59:59.999-05'
            )
            OR (
                application_date.application_id = '75a1d09a-c77b-4e6f-9201-83f9a47c327e'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2019-01-01 23:59:59.999-05'
            )
            OR (
                application_date.application_id = '04bd496f-a4b0-4177-aa61-b5cf2be7e98c'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2019-05-27 23:59:59.999-04'
            )
            OR (
                application_date.application_id = 'de055de1-b173-438f-bbba-aa6b12fe8785'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2019-11-11 23:59:59.999-05'
            )
            OR (
                application_date.application_id = 'bb0892b4-6610-4465-a6e4-2394935c3a97'
                AND application_date.date_type_id = 'Completeness Review Due Date'
                AND application_date.date_value = '2026-11-14 23:59:59.999-05'
            )
    ) AS original_dates
FROM pg_temp.data_fix_result AS result;

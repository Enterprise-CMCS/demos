DO $$
DECLARE
    fixture RECORD;
    synthetic_person_id uuid := gen_random_uuid();
BEGIN
    IF EXISTS (
        SELECT 1 FROM demos_app.application
        WHERE id IN (
            'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid,
            '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid,
            '7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid,
            'f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid
        )
    ) THEN
        RAISE EXCEPTION 'A DEMOS-3362 application ID already exists; no synthetic records were inserted';
    END IF;

    INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
    VALUES (
        synthetic_person_id, 'demos-cms-user', 'demos-3362-' || synthetic_person_id::text || '@example.invalid',
        'Synthetic', 'Integration', CURRENT_TIMESTAMP
    );

    FOR fixture IN
        SELECT * FROM (VALUES
            ('eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid, 'Synthetic DEMOS-3362 demonstration 1', '2026-01-06 00:00:00-05'::timestamptz, '2026-02-05 23:59:59.999-05'::timestamptz),
            ('637b363c-aafd-4210-8a9f-0baa98bec921'::uuid, 'Synthetic DEMOS-3362 demonstration 2', '2024-12-03 00:00:00-05'::timestamptz, '2025-01-01 23:59:59.999-05'::timestamptz),
            ('7bf7ab51-40a2-4475-b154-5b77c1761385'::uuid, 'Synthetic DEMOS-3362 demonstration 3', '2025-11-14 00:00:00-05'::timestamptz, '2025-12-14 23:59:59.999-05'::timestamptz),
            ('f6d5c893-e594-476b-a907-6b3d0b93af21'::uuid, 'Synthetic DEMOS-3362 demonstration 4', '2026-10-06 00:00:00-04'::timestamptz, '2026-11-05 23:59:59.999-05'::timestamptz)
        ) AS fixtures (application_id, name, start_date, end_date)
    LOOP
        INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
        VALUES (fixture.application_id, 'Demonstration', false);

        INSERT INTO demos_app.demonstration
            (id, application_type_id, signature_level_id, name, status_id, current_phase_id, state_id, updated_at)
        VALUES (fixture.application_id, 'Demonstration', 'OA', fixture.name, 'Pre-Submission', 'Concept', 'AL', CURRENT_TIMESTAMP);

        INSERT INTO demos_app.demonstration_role_assignment
            (person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
        VALUES (synthetic_person_id, fixture.application_id, 'Project Officer', 'AL', 'demos-cms-user', 'Demonstration');

        INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
        VALUES (synthetic_person_id, fixture.application_id, 'Project Officer');

        INSERT INTO demos_app.application_date
            (application_id, date_type_id, date_value, created_at, updated_at, is_migrated_from_pmda)
        VALUES
            (fixture.application_id, 'Federal Comment Period Start Date', fixture.start_date, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false),
            (fixture.application_id, 'Federal Comment Period End Date', fixture.end_date, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false);
    END LOOP;
END
$$;

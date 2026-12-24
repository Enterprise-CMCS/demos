-- DEMOS-3362 synthetic Michigan seed
-- Added local testing data to verify the DEMOS-3362 Flint Michigan renewal
-- Parent application: eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8
-- Renewal application: c318427e-7f22-41f1-ac75-cf02ae484e2e

DO $$
DECLARE
    synthetic_person_id uuid := gen_random_uuid();
    parent_application_id CONSTANT uuid := 'eaa4c828-7fb3-4a90-8b74-8aee0bc5b1b8'::uuid;
    renewal_application_id CONSTANT uuid := 'c318427e-7f22-41f1-ac75-cf02ae484e2e'::uuid;
BEGIN
    IF EXISTS (
        SELECT 1 FROM demos_app.application
        WHERE id IN (parent_application_id, renewal_application_id)
    ) THEN
        RAISE EXCEPTION 'A DEMOS-3362 application ID already exists; no synthetic records were inserted';
    END IF;

    INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
    VALUES (
        synthetic_person_id,
        'demos-cms-user',
        'demos-3362-' || synthetic_person_id::text || '@example.invalid',
        'Synthetic',
        'Integration',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
    VALUES (parent_application_id, 'Demonstration', false);

    INSERT INTO demos_app.demonstration
        (id, application_type_id, name, effective_date, expiration_date, sdg_division_id,
         signature_level_id, status_id, current_phase_id, state_id, updated_at)
    VALUES (
        parent_application_id,
        'Demonstration',
        'Synthetic Flint Michigan 1115 Demonstration',
        '2025-01-01 00:00:00-05'::timestamptz,
        '2026-01-01 00:00:00-05'::timestamptz,
        'Division of System Reform Demonstrations',
        'OA',
        'Approved',
        'Concept',
        'MI',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.demonstration_role_assignment
        (person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
    VALUES (synthetic_person_id, parent_application_id, 'Project Officer', 'MI', 'demos-cms-user', 'Demonstration');

    INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
    VALUES (synthetic_person_id, parent_application_id, 'Project Officer');

    INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
    VALUES (renewal_application_id, 'Extension', false);

    INSERT INTO demos_app.extension
        (id, application_type_id, demonstration_id, demonstration_status_id, name, status_id, current_phase_id, updated_at)
    VALUES (
        renewal_application_id,
        'Extension',
        parent_application_id,
        'Approved',
        'Synthetic Flint Michigan 1115 Renewal',
        'Pre-Submission',
        'Concept',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.application_date
        (application_id, date_type_id, date_value, created_at, updated_at, is_migrated_from_pmda)
    VALUES
        (parent_application_id, 'Federal Comment Period Start Date', '2026-01-06 00:00:00-05'::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false),
        (parent_application_id, 'Federal Comment Period End Date', '2026-02-05 23:59:59.999-05'::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false),
        (renewal_application_id, 'Federal Comment Period Start Date', '2025-12-31 00:00:00-05'::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false),
        (renewal_application_id, 'Federal Comment Period End Date', '2026-01-30 23:59:59.999-05'::timestamptz, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, false);
END
$$;

-- DEMOS-3362 synthetic Utah seed
-- Application: 637b363c-aafd-4210-8a9f-0baa98bec921
-- Seed date:   2026-06-30
-- Target rows: is_migrated_from_pmda = true

BEGIN;


-- Seed synthetic Utah demonstration and application date for DEMOS-3362
-- This was fixed with DEMOS-3197, so this might not be needed. See the next SQL Block for state app
DO $$
DECLARE
    synthetic_person_id uuid := gen_random_uuid();
    application_id CONSTANT uuid := '637b363c-aafd-4210-8a9f-0baa98bec921'::uuid;
BEGIN
    IF EXISTS (SELECT 1 FROM demos_app.application WHERE id = application_id) THEN
        RAISE EXCEPTION 'The Utah DEMOS-3362 application ID already exists; no synthetic records were seeded';
    END IF;

    INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
    VALUES (
        synthetic_person_id,
        'demos-cms-user',
        'demos-3362-utah-' || synthetic_person_id::text || '@example.invalid',
        'Synthetic',
        'Integration',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
    VALUES (application_id, 'Demonstration', false);

    INSERT INTO demos_app.demonstration
        (id, application_type_id, signature_level_id, name, status_id, current_phase_id, state_id, updated_at)
    VALUES (
        application_id,
        'Demonstration',
        'OA',
        'Synthetic Utah Traditional Healing Demonstration',
        'Pre-Submission',
        'Concept',
        'UT',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.demonstration_role_assignment
        (person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
    VALUES (synthetic_person_id, application_id, 'Project Officer', 'UT', 'demos-cms-user', 'Demonstration');

    INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
    VALUES (synthetic_person_id, application_id, 'Project Officer');

    INSERT INTO demos_app.application_date
        (application_id, date_type_id, date_value, updated_at, is_migrated_from_pmda)
    VALUES (
        application_id,
        'State Application Submitted Date',
        TIMESTAMP '2026-06-30 00:00:00' AT TIME ZONE 'America/New_York',
        CURRENT_TIMESTAMP,
        true
    );
END
$$;


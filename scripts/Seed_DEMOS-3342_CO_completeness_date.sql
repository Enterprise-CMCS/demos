-- Synthetic fixture for DEMOS-3342 on a disposable database before the extension-to-renewal migration.
-- Uses the data fix's target IDs; aborts if either application already exists.
BEGIN;

DO $$
DECLARE
    synthetic_person_id uuid := gen_random_uuid();
    demonstration_id CONSTANT uuid := '18babc35-e94d-47ad-ac1e-4dd7a4e81ada'::uuid;
    extension_id CONSTANT uuid := 'f46e20ca-93ac-4975-b388-3f017b6e924e'::uuid;
BEGIN
    IF EXISTS (SELECT 1 FROM demos_app.application WHERE id IN (demonstration_id, extension_id)) THEN
        RAISE EXCEPTION 'A DEMOS-3342 application ID already exists; no synthetic records were seeded';
    END IF;

    INSERT INTO demos_app.person (id, person_type_id, email, first_name, last_name, updated_at)
    VALUES (
        synthetic_person_id,
        'demos-cms-user',
        'demos-3342-' || synthetic_person_id::text || '@example.invalid',
        'Synthetic',
        'Integration',
        CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.application (id, application_type_id, is_migrated_from_pmda)
    VALUES (demonstration_id, 'Demonstration', false), (extension_id, 'Extension', false);

    INSERT INTO demos_app.demonstration (
        id, application_type_id, name, effective_date, expiration_date, sdg_division_id,
        signature_level_id, status_id, current_phase_id, state_id, updated_at
    ) VALUES (
        demonstration_id, 'Demonstration', 'Synthetic Colorado Demonstration',
        '2020-01-01 00:00:00-05'::timestamptz, '2030-01-01 00:00:00-05'::timestamptz,
        'Division of System Reform Demonstrations', 'OA', 'Approved', 'Concept', 'CO', CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.demonstration_role_assignment
        (person_id, demonstration_id, role_id, state_id, person_type_id, grant_level_id)
    VALUES (synthetic_person_id, demonstration_id, 'Project Officer', 'CO', 'demos-cms-user', 'Demonstration');

    INSERT INTO demos_app.primary_demonstration_role_assignment (person_id, demonstration_id, role_id)
    VALUES (synthetic_person_id, demonstration_id, 'Project Officer');

    INSERT INTO demos_app.extension (
        id, application_type_id, demonstration_id, demonstration_status_id,
        name, status_id, current_phase_id, updated_at
    ) VALUES (
        extension_id, 'Extension', demonstration_id, 'Approved',
        'Synthetic Colorado Extension', 'Pre-Submission', 'Concept', CURRENT_TIMESTAMP
    );

    INSERT INTO demos_app.application_date (application_id, date_type_id, date_value, updated_at)
    VALUES (
        extension_id, 'State Application Deemed Complete',
        '2025-11-05 00:00:00-05'::timestamptz, CURRENT_TIMESTAMP
    );
END
$$;

COMMIT;

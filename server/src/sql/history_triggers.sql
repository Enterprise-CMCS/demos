-- Drop existing history logging functions and triggers
DO $$
DECLARE
    function_trigger_record RECORD;
BEGIN
    FOR function_trigger_record IN
        SELECT
            c.relname AS table_name,
            t.tgname AS trigger_name,
            p.proname AS function_name
        FROM
            pg_trigger AS t
        INNER JOIN
            pg_proc AS p ON
                t.tgfoid = p.oid
        INNER JOIN
            pg_class AS c ON
                t.tgrelid = c.oid
        INNER JOIN
            pg_namespace AS n ON
                c.relnamespace = n.oid
                AND p.pronamespace = n.oid
        WHERE
            p.proname LIKE 'log_changes_%'
            AND n.nspname = 'demos_app'
    LOOP
        EXECUTE format(
            'DROP TRIGGER %I ON demos_app.%I;',
            function_trigger_record.trigger_name,
            function_trigger_record.table_name
        );
        RAISE NOTICE
            'Dropped trigger % on demos_app.%',
            function_trigger_record.trigger_name,
            function_trigger_record.table_name;

        EXECUTE format(
            'DROP FUNCTION demos_app.%I();',
            function_trigger_record.function_name
        );
        RAISE NOTICE
            'Dropped function demos_app.%()',
            function_trigger_record.function_name;
    END LOOP;
END
$$;

CREATE FUNCTION demos_app.log_changes_amendment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.amendment_history (
            revision_type,
            id,
            application_type_id,
            demonstration_id,
            name,
            description,
            effective_date,
            status_id,
            status_updated_at,
            current_phase_id,
            clearance_level_id,
            signature_level_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.application_type_id,
            NEW.demonstration_id,
            NEW.name,
            NEW.description,
            NEW.effective_date,
            NEW.status_id,
            NEW.status_updated_at,
            NEW.current_phase_id,
            NEW.clearance_level_id,
            NEW.signature_level_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.amendment_history (
            revision_type,
            id,
            application_type_id,
            demonstration_id,
            name,
            description,
            effective_date,
            status_id,
            status_updated_at,
            current_phase_id,
            clearance_level_id,
            signature_level_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.application_type_id,
            OLD.demonstration_id,
            OLD.name,
            OLD.description,
            OLD.effective_date,
            OLD.status_id,
            OLD.status_updated_at,
            OLD.current_phase_id,
            OLD.clearance_level_id,
            OLD.signature_level_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_amendment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.amendment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_amendment();

CREATE FUNCTION demos_app.log_changes_application()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_history (
            revision_type,
            id,
            application_type_id,
            is_migrated_from_pmda
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.application_type_id,
            NEW.is_migrated_from_pmda
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_history (
            revision_type,
            id,
            application_type_id,
            is_migrated_from_pmda
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.application_type_id,
            OLD.is_migrated_from_pmda
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application();

CREATE FUNCTION demos_app.log_changes_application_date()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_date_history (
            revision_type,
            application_id,
            date_type_id,
            date_value,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.application_id,
            NEW.date_type_id,
            NEW.date_value,
            NEW.created_at,
            NEW.updated_at,
            NEW.is_migrated_from_pmda
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_date_history (
            revision_type,
            application_id,
            date_type_id,
            date_value,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.application_id,
            OLD.date_type_id,
            OLD.date_value,
            OLD.created_at,
            OLD.updated_at,
            OLD.is_migrated_from_pmda
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_date
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_date
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_date();

CREATE FUNCTION demos_app.log_changes_application_action()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_action_history (
            revision_type,
            id,
            action_timestamp,
            application_id,
            action_type_id,
            date_type_id,
            note_type_id,
            document_type_id,
            should_have_user_id,
            should_have_date_type_id,
            should_have_note_type_id,
            should_have_document_type_id,
            user_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.action_timestamp,
            NEW.application_id,
            NEW.action_type_id,
            NEW.date_type_id,
            NEW.note_type_id,
            NEW.document_type_id,
            NEW.should_have_user_id,
            NEW.should_have_date_type_id,
            NEW.should_have_note_type_id,
            NEW.should_have_document_type_id,
            NEW.user_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_action_history (
            revision_type,
            id,
            action_timestamp,
            application_id,
            action_type_id,
            date_type_id,
            note_type_id,
            document_type_id,
            should_have_user_id,
            should_have_date_type_id,
            should_have_note_type_id,
            should_have_document_type_id,
            user_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.action_timestamp,
            OLD.application_id,
            OLD.action_type_id,
            OLD.date_type_id,
            OLD.note_type_id,
            OLD.document_type_id,
            OLD.should_have_user_id,
            OLD.should_have_date_type_id,
            OLD.should_have_note_type_id,
            OLD.should_have_document_type_id,
            OLD.user_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_action
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_action
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_action();

CREATE FUNCTION demos_app.log_changes_application_note()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_note_history (
            revision_type,
            application_id,
            note_type_id,
            content,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.application_id,
            NEW.note_type_id,
            NEW.content,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_note_history (
            revision_type,
            application_id,
            note_type_id,
            content,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.application_id,
            OLD.note_type_id,
            OLD.content,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_note
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_note
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_note();

CREATE FUNCTION demos_app.log_changes_application_phase()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_phase_history (
            revision_type,
            application_id,
            phase_id,
            phase_status_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.application_id,
            NEW.phase_id,
            NEW.phase_status_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_phase_history (
            revision_type,
            application_id,
            phase_id,
            phase_status_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.application_id,
            OLD.phase_id,
            OLD.phase_status_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_phase
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_phase
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_phase();

CREATE FUNCTION demos_app.log_changes_application_tag_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_tag_assignment_history (
            revision_type,
            application_id,
            tag_name_id,
            tag_type_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.application_id,
            NEW.tag_name_id,
            NEW.tag_type_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_tag_assignment_history (
            revision_type,
            application_id,
            tag_name_id,
            tag_type_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.application_id,
            OLD.tag_name_id,
            OLD.tag_type_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_tag_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_tag_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_tag_assignment();

CREATE FUNCTION demos_app.log_changes_application_tag_suggestion()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_tag_suggestion_history (
            revision_type,
            application_id,
            value,
            status_id,
            replaced_value,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.application_id,
            NEW.value,
            NEW.status_id,
            NEW.replaced_value,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_tag_suggestion_history (
            revision_type,
            application_id,
            value,
            status_id,
            replaced_value,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.application_id,
            OLD.value,
            OLD.status_id,
            OLD.replaced_value,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_tag_suggestion
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_tag_suggestion
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_tag_suggestion();

CREATE FUNCTION demos_app.log_changes_application_tag_suggestion_extract()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.application_tag_suggestion_extract_history (
            revision_type,
            uipath_value_id,
            application_id,
            field_id,
            value,
            start_page_no,
            end_page_no,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.uipath_value_id,
            NEW.application_id,
            NEW.field_id,
            NEW.value,
            NEW.start_page_no,
            NEW.end_page_no,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.application_tag_suggestion_extract_history (
            revision_type,
            uipath_value_id,
            application_id,
            field_id,
            value,
            start_page_no,
            end_page_no,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.uipath_value_id,
            OLD.application_id,
            OLD.field_id,
            OLD.value,
            OLD.start_page_no,
            OLD.end_page_no,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_application_tag_suggestion_extract
AFTER INSERT OR UPDATE OR DELETE ON demos_app.application_tag_suggestion_extract
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_application_tag_suggestion_extract();

CREATE FUNCTION demos_app.log_changes_budget_neutrality_workbook()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.budget_neutrality_workbook_history (
            revision_type,
            id,
            document_type_id,
            validation_status_id,
            validation_data,
            actuals,
            net_variance_total,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.document_type_id,
            NEW.validation_status_id,
            NEW.validation_data,
            NEW.actuals,
            NEW.net_variance_total,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.budget_neutrality_workbook_history (
            revision_type,
            id,
            document_type_id,
            validation_status_id,
            validation_data,
            actuals,
            net_variance_total,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.document_type_id,
            OLD.validation_status_id,
            OLD.validation_data,
            OLD.actuals,
            OLD.net_variance_total,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_budget_neutrality_workbook
AFTER INSERT OR UPDATE OR DELETE ON demos_app.budget_neutrality_workbook
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_budget_neutrality_workbook();

CREATE FUNCTION demos_app.log_changes_deliverable()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.deliverable_history (
            revision_type,
            id,
            deliverable_type_id,
            name,
            demonstration_id,
            demonstration_status_id,
            status_id,
            cms_owner_user_id,
            cms_owner_person_type_id,
            due_date,
            due_date_type_id,
            expected_to_be_submitted,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.deliverable_type_id,
            NEW.name,
            NEW.demonstration_id,
            NEW.demonstration_status_id,
            NEW.status_id,
            NEW.cms_owner_user_id,
            NEW.cms_owner_person_type_id,
            NEW.due_date,
            NEW.due_date_type_id,
            NEW.expected_to_be_submitted,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.deliverable_history (
            revision_type,
            id,
            deliverable_type_id,
            name,
            demonstration_id,
            demonstration_status_id,
            status_id,
            cms_owner_user_id,
            cms_owner_person_type_id,
            due_date,
            due_date_type_id,
            expected_to_be_submitted,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.deliverable_type_id,
            OLD.name,
            OLD.demonstration_id,
            OLD.demonstration_status_id,
            OLD.status_id,
            OLD.cms_owner_user_id,
            OLD.cms_owner_person_type_id,
            OLD.due_date,
            OLD.due_date_type_id,
            OLD.expected_to_be_submitted,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_deliverable
AFTER INSERT OR UPDATE OR DELETE ON demos_app.deliverable
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_deliverable();

CREATE FUNCTION demos_app.log_changes_deliverable_action()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.deliverable_action_history (
            revision_type,
            id,
            action_timestamp,
            deliverable_id,
            action_type_id,
            old_status_id,
            new_status_id,
            note,
            active_extension_id,
            due_date_change_allowed,
            should_have_note,
            should_have_user_id,
            extension_id_optional,
            old_due_date,
            new_due_date,
            user_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.action_timestamp,
            NEW.deliverable_id,
            NEW.action_type_id,
            NEW.old_status_id,
            NEW.new_status_id,
            NEW.note,
            NEW.active_extension_id,
            NEW.due_date_change_allowed,
            NEW.should_have_note,
            NEW.should_have_user_id,
            NEW.extension_id_optional,
            NEW.old_due_date,
            NEW.new_due_date,
            NEW.user_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.deliverable_action_history (
            revision_type,
            id,
            action_timestamp,
            deliverable_id,
            action_type_id,
            old_status_id,
            new_status_id,
            note,
            active_extension_id,
            due_date_change_allowed,
            should_have_note,
            should_have_user_id,
            extension_id_optional,
            old_due_date,
            new_due_date,
            user_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.action_timestamp,
            OLD.deliverable_id,
            OLD.action_type_id,
            OLD.old_status_id,
            OLD.new_status_id,
            OLD.note,
            OLD.active_extension_id,
            OLD.due_date_change_allowed,
            OLD.should_have_note,
            OLD.should_have_user_id,
            OLD.extension_id_optional,
            OLD.old_due_date,
            OLD.new_due_date,
            OLD.user_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_deliverable_action
AFTER INSERT OR UPDATE OR DELETE ON demos_app.deliverable_action
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_deliverable_action();

CREATE FUNCTION demos_app.log_changes_deliverable_demonstration_type()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.deliverable_demonstration_type_history (
            revision_type,
            deliverable_id,
            demonstration_id,
            demonstration_type_tag_name_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.deliverable_id,
            NEW.demonstration_id,
            NEW.demonstration_type_tag_name_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.deliverable_demonstration_type_history (
            revision_type,
            deliverable_id,
            demonstration_id,
            demonstration_type_tag_name_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.deliverable_id,
            OLD.demonstration_id,
            OLD.demonstration_type_tag_name_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_deliverable_demonstration_type
AFTER INSERT OR UPDATE OR DELETE ON demos_app.deliverable_demonstration_type
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_deliverable_demonstration_type();

CREATE FUNCTION demos_app.log_changes_deliverable_extension()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.deliverable_extension_history (
            revision_type,
            id,
            deliverable_id,
            status_id,
            reason_code_id,
            original_date_requested,
            final_date_granted,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.deliverable_id,
            NEW.status_id,
            NEW.reason_code_id,
            NEW.original_date_requested,
            NEW.final_date_granted,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.deliverable_extension_history (
            revision_type,
            id,
            deliverable_id,
            status_id,
            reason_code_id,
            original_date_requested,
            final_date_granted,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.deliverable_id,
            OLD.status_id,
            OLD.reason_code_id,
            OLD.original_date_requested,
            OLD.final_date_granted,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_deliverable_extension
AFTER INSERT OR UPDATE OR DELETE ON demos_app.deliverable_extension
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_deliverable_extension();

CREATE FUNCTION demos_app.log_changes_demonstration()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.demonstration_history (
            revision_type,
            id,
            application_type_id,
            name,
            description,
            effective_date,
            expiration_date,
            sdg_division_id,
            signature_level_id,
            status_id,
            status_updated_at,
            current_phase_id,
            state_id,
            clearance_level_id,
            medicaid_id,
            chip_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.application_type_id,
            NEW.name,
            NEW.description,
            NEW.effective_date,
            NEW.expiration_date,
            NEW.sdg_division_id,
            NEW.signature_level_id,
            NEW.status_id,
            NEW.status_updated_at,
            NEW.current_phase_id,
            NEW.state_id,
            NEW.clearance_level_id,
            NEW.medicaid_id,
            NEW.chip_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.demonstration_history (
            revision_type,
            id,
            application_type_id,
            name,
            description,
            effective_date,
            expiration_date,
            sdg_division_id,
            signature_level_id,
            status_id,
            status_updated_at,
            current_phase_id,
            state_id,
            clearance_level_id,
            medicaid_id,
            chip_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.application_type_id,
            OLD.name,
            OLD.description,
            OLD.effective_date,
            OLD.expiration_date,
            OLD.sdg_division_id,
            OLD.signature_level_id,
            OLD.status_id,
            OLD.status_updated_at,
            OLD.current_phase_id,
            OLD.state_id,
            OLD.clearance_level_id,
            OLD.medicaid_id,
            OLD.chip_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_demonstration
AFTER INSERT OR UPDATE OR DELETE ON demos_app.demonstration
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_demonstration();

CREATE FUNCTION demos_app.log_changes_demonstration_role_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.demonstration_role_assignment_history (
            revision_type,
            person_id,
            demonstration_id,
            role_id,
            state_id,
            person_type_id,
            grant_level_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.person_id,
            NEW.demonstration_id,
            NEW.role_id,
            NEW.state_id,
            NEW.person_type_id,
            NEW.grant_level_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.demonstration_role_assignment_history (
            revision_type,
            person_id,
            demonstration_id,
            role_id,
            state_id,
            person_type_id,
            grant_level_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.person_id,
            OLD.demonstration_id,
            OLD.role_id,
            OLD.state_id,
            OLD.person_type_id,
            OLD.grant_level_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_demonstration_role_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.demonstration_role_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_demonstration_role_assignment();

CREATE FUNCTION demos_app.log_changes_demonstration_type_tag_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.demonstration_type_tag_assignment_history (
            revision_type,
            demonstration_id,
            tag_name_id,
            tag_type_id,
            effective_date,
            expiration_date,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.demonstration_id,
            NEW.tag_name_id,
            NEW.tag_type_id,
            NEW.effective_date,
            NEW.expiration_date,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.demonstration_type_tag_assignment_history (
            revision_type,
            demonstration_id,
            tag_name_id,
            tag_type_id,
            effective_date,
            expiration_date,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.demonstration_id,
            OLD.tag_name_id,
            OLD.tag_type_id,
            OLD.effective_date,
            OLD.expiration_date,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_demonstration_type_tag_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.demonstration_type_tag_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_demonstration_type_tag_assignment();

CREATE FUNCTION demos_app.log_changes_document()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.document_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            deliverable_submission_action_id,
            deliverable_submission_action_type_id,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.name,
            NEW.description,
            NEW.s3_path,
            NEW.owner_user_id,
            NEW.document_type_id,
            NEW.application_id,
            NEW.phase_id,
            NEW.deliverable_id,
            NEW.deliverable_type_id,
            NEW.deliverable_is_cms_attached_file,
            NEW.deliverable_submission_action_id,
            NEW.deliverable_submission_action_type_id,
            NEW.created_at,
            NEW.updated_at,
            NEW.is_migrated_from_pmda
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.document_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            deliverable_submission_action_id,
            deliverable_submission_action_type_id,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.name,
            OLD.description,
            OLD.s3_path,
            OLD.owner_user_id,
            OLD.document_type_id,
            OLD.application_id,
            OLD.phase_id,
            OLD.deliverable_id,
            OLD.deliverable_type_id,
            OLD.deliverable_is_cms_attached_file,
            OLD.deliverable_submission_action_id,
            OLD.deliverable_submission_action_type_id,
            OLD.created_at,
            OLD.updated_at,
            OLD.is_migrated_from_pmda
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_document
AFTER INSERT OR UPDATE OR DELETE ON demos_app.document
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_document();

CREATE FUNCTION demos_app.log_changes_document_export()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.document_export_history (
            revision_type,
            id,
            status_id,
            name,
            s3_path,
            owner_user_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.status_id,
            NEW.name,
            NEW.s3_path,
            NEW.owner_user_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.document_export_history (
            revision_type,
            id,
            status_id,
            name,
            s3_path,
            owner_user_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.status_id,
            OLD.name,
            OLD.s3_path,
            OLD.owner_user_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_document_export
AFTER INSERT OR UPDATE OR DELETE ON demos_app.document_export
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_document_export();

CREATE FUNCTION demos_app.log_changes_document_export_document()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.document_export_document_history (
            revision_type,
            document_export_id,
            document_export_status_id,
            document_id,
            created_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.document_export_id,
            NEW.document_export_status_id,
            NEW.document_id,
            NEW.created_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.document_export_document_history (
            revision_type,
            document_export_id,
            document_export_status_id,
            document_id,
            created_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.document_export_id,
            OLD.document_export_status_id,
            OLD.document_id,
            OLD.created_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_document_export_document
AFTER INSERT OR UPDATE OR DELETE ON demos_app.document_export_document
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_document_export_document();

CREATE FUNCTION demos_app.log_changes_document_infected()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.document_infected_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            infection_status,
            infection_threats,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.name,
            NEW.description,
            NEW.s3_path,
            NEW.owner_user_id,
            NEW.document_type_id,
            NEW.application_id,
            NEW.phase_id,
            NEW.deliverable_id,
            NEW.deliverable_type_id,
            NEW.deliverable_is_cms_attached_file,
            NEW.infection_status,
            NEW.infection_threats,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.document_infected_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            infection_status,
            infection_threats,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.name,
            OLD.description,
            OLD.s3_path,
            OLD.owner_user_id,
            OLD.document_type_id,
            OLD.application_id,
            OLD.phase_id,
            OLD.deliverable_id,
            OLD.deliverable_type_id,
            OLD.deliverable_is_cms_attached_file,
            OLD.infection_status,
            OLD.infection_threats,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_document_infected
AFTER INSERT OR UPDATE OR DELETE ON demos_app.document_infected
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_document_infected();

CREATE FUNCTION demos_app.log_changes_document_pending_upload()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.document_pending_upload_history (
            revision_type,
            id,
            name,
            description,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.name,
            NEW.description,
            NEW.owner_user_id,
            NEW.document_type_id,
            NEW.application_id,
            NEW.phase_id,
            NEW.deliverable_id,
            NEW.deliverable_type_id,
            NEW.deliverable_is_cms_attached_file,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.document_pending_upload_history (
            revision_type,
            id,
            name,
            description,
            owner_user_id,
            document_type_id,
            application_id,
            phase_id,
            deliverable_id,
            deliverable_type_id,
            deliverable_is_cms_attached_file,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.name,
            OLD.description,
            OLD.owner_user_id,
            OLD.document_type_id,
            OLD.application_id,
            OLD.phase_id,
            OLD.deliverable_id,
            OLD.deliverable_type_id,
            OLD.deliverable_is_cms_attached_file,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_document_pending_upload
AFTER INSERT OR UPDATE OR DELETE ON demos_app.document_pending_upload
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_document_pending_upload();

CREATE FUNCTION demos_app.log_changes_email_notification()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.email_notification_history (
            revision_type,
            id,
            email_type_id,
            entity_type,
            deliverable_id,
            application_id,
            application_type_id,
            reference_configuration_id,
            deliverable_action_id,
            public_comment_id,
            status_id,
            payload,
            sqs_message_id,
            last_error,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.email_type_id,
            NEW.entity_type,
            NEW.deliverable_id,
            NEW.application_id,
            NEW.application_type_id,
            NEW.reference_configuration_id,
            NEW.deliverable_action_id,
            NEW.public_comment_id,
            NEW.status_id,
            NEW.payload,
            NEW.sqs_message_id,
            NEW.last_error,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.email_notification_history (
            revision_type,
            id,
            email_type_id,
            entity_type,
            deliverable_id,
            application_id,
            application_type_id,
            reference_configuration_id,
            deliverable_action_id,
            public_comment_id,
            status_id,
            payload,
            sqs_message_id,
            last_error,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.email_type_id,
            OLD.entity_type,
            OLD.deliverable_id,
            OLD.application_id,
            OLD.application_type_id,
            OLD.reference_configuration_id,
            OLD.deliverable_action_id,
            OLD.public_comment_id,
            OLD.status_id,
            OLD.payload,
            OLD.sqs_message_id,
            OLD.last_error,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_email_notification
AFTER INSERT OR UPDATE OR DELETE ON demos_app.email_notification
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_email_notification();

CREATE FUNCTION demos_app.log_changes_extension()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.extension_history (
            revision_type,
            id,
            application_type_id,
            demonstration_id,
            name,
            description,
            effective_date,
            status_id,
            status_updated_at,
            current_phase_id,
            clearance_level_id,
            signature_level_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.application_type_id,
            NEW.demonstration_id,
            NEW.name,
            NEW.description,
            NEW.effective_date,
            NEW.status_id,
            NEW.status_updated_at,
            NEW.current_phase_id,
            NEW.clearance_level_id,
            NEW.signature_level_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.extension_history (
            revision_type,
            id,
            application_type_id,
            demonstration_id,
            name,
            description,
            effective_date,
            status_id,
            status_updated_at,
            current_phase_id,
            clearance_level_id,
            signature_level_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.application_type_id,
            OLD.demonstration_id,
            OLD.name,
            OLD.description,
            OLD.effective_date,
            OLD.status_id,
            OLD.status_updated_at,
            OLD.current_phase_id,
            OLD.clearance_level_id,
            OLD.signature_level_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_extension
AFTER INSERT OR UPDATE OR DELETE ON demos_app.extension
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_extension();

CREATE FUNCTION demos_app.log_changes_person()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.person_history (
            revision_type,
            id,
            person_type_id,
            email,
            first_name,
            last_name,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.person_type_id,
            NEW.email,
            NEW.first_name,
            NEW.last_name,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.person_history (
            revision_type,
            id,
            person_type_id,
            email,
            first_name,
            last_name,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.person_type_id,
            OLD.email,
            OLD.first_name,
            OLD.last_name,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_person
AFTER INSERT OR UPDATE OR DELETE ON demos_app.person
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_person();

CREATE FUNCTION demos_app.log_changes_person_state()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.person_state_history (
            revision_type,
            person_id,
            state_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.person_id,
            NEW.state_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.person_state_history (
            revision_type,
            person_id,
            state_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.person_id,
            OLD.state_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_person_state
AFTER INSERT OR UPDATE OR DELETE ON demos_app.person_state
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_person_state();

CREATE FUNCTION demos_app.log_changes_primary_demonstration_role_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.primary_demonstration_role_assignment_history (
            revision_type,
            person_id,
            demonstration_id,
            role_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.person_id,
            NEW.demonstration_id,
            NEW.role_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.primary_demonstration_role_assignment_history (
            revision_type,
            person_id,
            demonstration_id,
            role_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.person_id,
            OLD.demonstration_id,
            OLD.role_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_primary_demonstration_role_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.primary_demonstration_role_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_primary_demonstration_role_assignment();

CREATE FUNCTION demos_app.log_changes_private_comment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.private_comment_history (
            revision_type,
            id,
            deliverable_id,
            author_user_id,
            author_person_type_id,
            content,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.deliverable_id,
            NEW.author_user_id,
            NEW.author_person_type_id,
            NEW.content,
            NEW.created_at,
            NEW.updated_at,
            NEW.is_migrated_from_pmda
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.private_comment_history (
            revision_type,
            id,
            deliverable_id,
            author_user_id,
            author_person_type_id,
            content,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.deliverable_id,
            OLD.author_user_id,
            OLD.author_person_type_id,
            OLD.content,
            OLD.created_at,
            OLD.updated_at,
            OLD.is_migrated_from_pmda
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_private_comment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.private_comment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_private_comment();

CREATE FUNCTION demos_app.log_changes_public_comment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.public_comment_history (
            revision_type,
            id,
            deliverable_id,
            author_user_id,
            content,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.deliverable_id,
            NEW.author_user_id,
            NEW.content,
            NEW.created_at,
            NEW.updated_at,
            NEW.is_migrated_from_pmda
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.public_comment_history (
            revision_type,
            id,
            deliverable_id,
            author_user_id,
            content,
            created_at,
            updated_at,
            is_migrated_from_pmda
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.deliverable_id,
            OLD.author_user_id,
            OLD.content,
            OLD.created_at,
            OLD.updated_at,
            OLD.is_migrated_from_pmda
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_public_comment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.public_comment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_public_comment();

CREATE FUNCTION demos_app.log_changes_reference()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.reference_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            owner_person_type_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.name,
            NEW.description,
            NEW.s3_path,
            NEW.owner_user_id,
            NEW.owner_person_type_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.reference_history (
            revision_type,
            id,
            name,
            description,
            s3_path,
            owner_user_id,
            owner_person_type_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.name,
            OLD.description,
            OLD.s3_path,
            OLD.owner_user_id,
            OLD.owner_person_type_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_reference
AFTER INSERT OR UPDATE OR DELETE ON demos_app.reference
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_reference();

CREATE FUNCTION demos_app.log_changes_reference_agreement()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.reference_agreement_history (
            revision_type,
            id,
            name,
            s3_path,
            owner_user_id,
            owner_person_type_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.name,
            NEW.s3_path,
            NEW.owner_user_id,
            NEW.owner_person_type_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.reference_agreement_history (
            revision_type,
            id,
            name,
            s3_path,
            owner_user_id,
            owner_person_type_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.name,
            OLD.s3_path,
            OLD.owner_user_id,
            OLD.owner_person_type_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_reference_agreement
AFTER INSERT OR UPDATE OR DELETE ON demos_app.reference_agreement
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_reference_agreement();

CREATE FUNCTION demos_app.log_changes_reference_configuration()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.reference_configuration_history (
            revision_type,
            id,
            reference_id,
            reference_agreement_id,
            status_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.reference_id,
            NEW.reference_agreement_id,
            NEW.status_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.reference_configuration_history (
            revision_type,
            id,
            reference_id,
            reference_agreement_id,
            status_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.reference_id,
            OLD.reference_agreement_id,
            OLD.status_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_reference_configuration
AFTER INSERT OR UPDATE OR DELETE ON demos_app.reference_configuration
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_reference_configuration();

CREATE FUNCTION demos_app.log_changes_reference_demonstration_type()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.reference_demonstration_type_history (
            revision_type,
            reference_id,
            demonstration_type_tag_name_id,
            demonstration_type_tag_type_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.reference_id,
            NEW.demonstration_type_tag_name_id,
            NEW.demonstration_type_tag_type_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.reference_demonstration_type_history (
            revision_type,
            reference_id,
            demonstration_type_tag_name_id,
            demonstration_type_tag_type_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.reference_id,
            OLD.demonstration_type_tag_name_id,
            OLD.demonstration_type_tag_type_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_reference_demonstration_type
AFTER INSERT OR UPDATE OR DELETE ON demos_app.reference_demonstration_type
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_reference_demonstration_type();

CREATE FUNCTION demos_app.log_changes_reference_tag_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.reference_tag_assignment_history (
            revision_type,
            reference_id,
            tag_name_id,
            tag_type_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.reference_id,
            NEW.tag_name_id,
            NEW.tag_type_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.reference_tag_assignment_history (
            revision_type,
            reference_id,
            tag_name_id,
            tag_type_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.reference_id,
            OLD.tag_name_id,
            OLD.tag_type_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_reference_tag_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.reference_tag_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_reference_tag_assignment();

CREATE FUNCTION demos_app.log_changes_role_permission()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.role_permission_history (
            revision_type,
            role_id,
            grant_level_id,
            permission_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.role_id,
            NEW.grant_level_id,
            NEW.permission_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.role_permission_history (
            revision_type,
            role_id,
            grant_level_id,
            permission_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.role_id,
            OLD.grant_level_id,
            OLD.permission_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_role_permission
AFTER INSERT OR UPDATE OR DELETE ON demos_app.role_permission
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_role_permission();

CREATE FUNCTION demos_app.log_changes_system_role_assignment()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.system_role_assignment_history (
            revision_type,
            person_id,
            role_id,
            person_type_id,
            grant_level_id
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.person_id,
            NEW.role_id,
            NEW.person_type_id,
            NEW.grant_level_id
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.system_role_assignment_history (
            revision_type,
            person_id,
            role_id,
            person_type_id,
            grant_level_id
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.person_id,
            OLD.role_id,
            OLD.person_type_id,
            OLD.grant_level_id
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_system_role_assignment
AFTER INSERT OR UPDATE OR DELETE ON demos_app.system_role_assignment
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_system_role_assignment();

CREATE FUNCTION demos_app.log_changes_tag()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.tag_history (
            revision_type,
            tag_name_id,
            tag_type_id,
            source_id,
            status_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.tag_name_id,
            NEW.tag_type_id,
            NEW.source_id,
            NEW.status_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.tag_history (
            revision_type,
            tag_name_id,
            tag_type_id,
            source_id,
            status_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.tag_name_id,
            OLD.tag_type_id,
            OLD.source_id,
            OLD.status_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_tag
AFTER INSERT OR UPDATE OR DELETE ON demos_app.tag
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_tag();

CREATE FUNCTION demos_app.log_changes_tag_name()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.tag_name_history (
            revision_type,
            id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.tag_name_history (
            revision_type,
            id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_tag_name
AFTER INSERT OR UPDATE OR DELETE ON demos_app.tag_name
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_tag_name();

CREATE FUNCTION demos_app.log_changes_uipath_result()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.uipath_result_history (
            revision_type,
            id,
            request_id,
            response,
            project_id,
            document_id,
            application_id,
            status_id,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.request_id,
            NEW.response,
            NEW.project_id,
            NEW.document_id,
            NEW.application_id,
            NEW.status_id,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.uipath_result_history (
            revision_type,
            id,
            request_id,
            response,
            project_id,
            document_id,
            application_id,
            status_id,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.request_id,
            OLD.response,
            OLD.project_id,
            OLD.document_id,
            OLD.application_id,
            OLD.status_id,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_uipath_result
AFTER INSERT OR UPDATE OR DELETE ON demos_app.uipath_result
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_uipath_result();

CREATE FUNCTION demos_app.log_changes_uipath_value()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.uipath_value_history (
            revision_type,
            id,
            uipath_result_id,
            document_id,
            application_id,
            field_id,
            value,
            text_length,
            text_start_index,
            confidence,
            token_list,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.uipath_result_id,
            NEW.document_id,
            NEW.application_id,
            NEW.field_id,
            NEW.value,
            NEW.text_length,
            NEW.text_start_index,
            NEW.confidence,
            NEW.token_list,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.uipath_value_history (
            revision_type,
            id,
            uipath_result_id,
            document_id,
            application_id,
            field_id,
            value,
            text_length,
            text_start_index,
            confidence,
            token_list,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.uipath_result_id,
            OLD.document_id,
            OLD.application_id,
            OLD.field_id,
            OLD.value,
            OLD.text_length,
            OLD.text_start_index,
            OLD.confidence,
            OLD.token_list,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_uipath_value
AFTER INSERT OR UPDATE OR DELETE ON demos_app.uipath_value
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_uipath_value();

CREATE FUNCTION demos_app.log_changes_users()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        INSERT INTO demos_app.users_history (
            revision_type,
            id,
            person_type_id,
            cognito_subject,
            username,
            is_migrated_from_pmda,
            has_logged_in,
            created_at,
            updated_at
        )
        VALUES (
            CASE TG_OP
                WHEN 'INSERT' THEN 'I'::demos_app.revision_type_enum
                WHEN 'UPDATE' THEN 'U'::demos_app.revision_type_enum
            END,
            NEW.id,
            NEW.person_type_id,
            NEW.cognito_subject,
            NEW.username,
            NEW.is_migrated_from_pmda,
            NEW.has_logged_in,
            NEW.created_at,
            NEW.updated_at
        );
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO demos_app.users_history (
            revision_type,
            id,
            person_type_id,
            cognito_subject,
            username,
            is_migrated_from_pmda,
            has_logged_in,
            created_at,
            updated_at
        )
        VALUES (
            'D'::demos_app.revision_type_enum,
            OLD.id,
            OLD.person_type_id,
            OLD.cognito_subject,
            OLD.username,
            OLD.is_migrated_from_pmda,
            OLD.has_logged_in,
            OLD.created_at,
            OLD.updated_at
        );
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER log_changes_users
AFTER INSERT OR UPDATE OR DELETE ON demos_app.users
FOR EACH ROW EXECUTE FUNCTION demos_app.log_changes_users();

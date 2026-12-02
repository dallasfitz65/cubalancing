-- Preserve existing event types and explicitly allow temporary security verification audit records.
ALTER TABLE abacus_activity_events DROP CONSTRAINT IF EXISTS abacus_activity_events_event_type_check;
ALTER TABLE abacus_activity_events ADD CONSTRAINT abacus_activity_events_event_type_check
 CHECK(event_type IN ('login','logout','user_created','user_disabled','user_enabled','user_deleted',
 'tenant_created','user_assigned','setting_saved','mapping_saved','password_changed','platform_role_changed','registered_email_changed',
 'database_security_denied','database_security_started','database_security_completed'));

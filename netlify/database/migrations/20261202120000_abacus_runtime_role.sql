DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'abacus_runtime') THEN
  CREATE ROLE abacus_runtime LOGIN NOSUPERUSER NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 END IF;

 IF EXISTS (
  SELECT 1 FROM pg_roles r WHERE r.rolname = 'abacus_runtime' AND (
   NOT r.rolcanlogin OR r.rolinherit OR r.rolsuper OR r.rolcreatedb OR r.rolcreaterole
   OR r.rolreplication OR r.rolbypassrls
   OR EXISTS (SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid)
  )
 ) THEN
  RAISE EXCEPTION 'abacus_runtime must be a dedicated login with no privileged attributes or role memberships';
 END IF;

 IF has_schema_privilege('abacus_runtime', 'public', 'CREATE')
    OR has_database_privilege('abacus_runtime', current_database(), 'CREATE') THEN
  RAISE EXCEPTION 'abacus_runtime must not have permission to create application objects';
 END IF;

 EXECUTE format('GRANT CONNECT ON DATABASE %I TO abacus_runtime', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO abacus_runtime;

GRANT SELECT, INSERT ON TABLE public.abacus_activity_events, public.abacus_admin_recovery_use,
 public.abacus_credit_unions, public.abacus_reconciliation_runs, public.abacus_support_tickets TO abacus_runtime;

GRANT SELECT, INSERT ON TABLE public.abacus_mail_test_limits, public.abacus_platform_settings,
 public.abacus_tenant_mappings, public.abacus_tenant_settings, public.abacus_user_credit_unions,
 public.abacus_users TO abacus_runtime;

GRANT SELECT, INSERT, DELETE ON TABLE public.abacus_sessions TO abacus_runtime;
GRANT SELECT, INSERT, DELETE ON TABLE public.abacus_email_codes, public.abacus_email_rate_limits,
 public.abacus_login_attempts TO abacus_runtime;

GRANT UPDATE (last_attempt) ON TABLE public.abacus_mail_test_limits TO abacus_runtime;
GRANT UPDATE (setting_value, updated_by, updated_at, version) ON TABLE public.abacus_platform_settings, public.abacus_tenant_settings TO abacus_runtime;
GRANT UPDATE (mapping, updated_by, updated_at, version) ON TABLE public.abacus_tenant_mappings TO abacus_runtime;
GRANT UPDATE (role, active) ON TABLE public.abacus_user_credit_unions TO abacus_runtime;
GRANT UPDATE (password_hash, role, active, must_change_password, failed_attempts, locked_until, updated_at, login_email, deleted_at, deleted_by)
 ON TABLE public.abacus_users TO abacus_runtime;
GRANT UPDATE (attempts) ON TABLE public.abacus_email_codes TO abacus_runtime;
GRANT UPDATE (hits, window_start) ON TABLE public.abacus_email_rate_limits TO abacus_runtime;
GRANT UPDATE (failed_attempts, locked_until, updated_at) ON TABLE public.abacus_login_attempts TO abacus_runtime;

# ABACUS security verification

Separate **static source assertions** from **live database evidence**. Tests do not create, update or delete financial or user records. Live SQL runs inside read-only transactions that are rolled back.

## 1. Static checks

Run: npm run security:static

These validate transactional context in handlers, RLS declarations and authentication guardrails. Source inspection alone cannot certify deployed security.

## 2. Live database verification

### Runtime credential rollout

The `abacus_runtime` migration gives a dedicated login only the application table operations used by the functions. It creates no password and does not transfer ownership, grant role memberships, or weaken any RLS policy. Netlify's managed migration identity remains the schema owner and runs migrations separately. No function falls back to that identity.

Tenant RLS depends on transaction-local identity and tenant context set by trusted handlers. Treat the runtime credential as a server-only secret, not as a credential that can be issued to individual tenants.

1. Before enabling this version of the application on a branch, have an authorized database administrator apply the runtime-role migration using the managed migration identity, and provision a unique password for the SQL-created login. If preparing a branch before the migration runs there, the administrator can pre-create the same restricted login; the migration accepts it and assigns the grants. Set the password through the administrator's secure tooling, not through a migration, repository file, or logged SQL command. Do not create the login through a workflow that automatically grants it an elevated parent role.
2. Store the login's Postgres connection URL as `ABACUS_RUNTIME_DATABASE_URL`, a secret scoped to **Functions** for the matching Netlify deploy context. Use separate credentials and endpoints for production and previews; only enable previews whose branch credentials are configured. Never put the migration credential in this variable. Where Netlify provides its database binding, the connector rejects a runtime endpoint for a different database branch.
3. Run the live checks below on the preview. Exercise sign-in, tenant settings and mappings, saving and viewing a reconciliation summary, and the platform-owner activity report. Confirm a user assigned only to CU A gets a denial when reading or writing CU B. Confirm the matching production credential is provisioned before publishing this change; without it, database-backed requests fail closed.

### Database checks

Run from an authorized operator shell with the same `ABACUS_RUNTIME_DATABASE_URL` and branch used by the application. Never paste a connection string into issues, chat or logs. Keep the operator CLI private.

Set the following environment variables to existing fixtures:

- ABACUS_VERIFY_USER_ID: a non-platform-admin ABACUS user assigned to CU A, but not CU B
- ABACUS_VERIFY_TENANT_A: that user's CU A UUID
- ABACUS_VERIFY_TENANT_B: a different existing CU B UUID

Ensure CU A has at least one existing setting, GL mapping or reconciliation run. Then run: npm run security:db. No new records are created.

Checks: the actual PostgreSQL login must be `abacus_runtime`, with no ownership, schema creation, privileged attributes or parent roles; five tenant tables must have enabled and forced RLS; user A can see CU A but not CU B metadata, settings, mappings or runs; transaction-local user, tenant and admin context must clear between requests; legacy table names are inventoried without dumping contents.

Important limitations: a denied CU B lookup does not prove CU B exists. Independently verify both fixture IDs and B's existence with authorized administration. An empty table cannot prove data-row isolation, so the verifier marks missing coverage as incomplete. Use a controlled real authenticated API test before production certification. A test run against development cannot certify production.

## 3. Published asset exposure

Set ABACUS_VERIFY_SITE_URL to the HTTPS application origin and run: npm run security:exposure. Requests are GET-only and print no response bodies. SPA HTML fallback does not count as SQL exposure. This is a limited negative test, not a complete asset audit.

## 4. Legacy authentication review

Active ABACUS login uses abacus_users and abacus_sessions. Audit the legacy users, activity_log and credit_union_settings tables and any Netlify Identity routes, permissions, triggers and dependents before attempting retirement. Do not drop tables without backup and a reviewed migration.

## Release gate

Do not certify onboarding real credit unions until actual production database role, RLS table checks, cross-tenant negative tests with validated populated fixtures, connection reset, public exposure, and legacy-auth review all pass. A FAIL or INCOMPLETE result is not a pass. Do not put member data, passwords or credentials in test results.

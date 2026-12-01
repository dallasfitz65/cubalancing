# ABACUS Reconciliation — Security

**Last reviewed:** December 1, 2026  
**Review baseline:** main commit `4e6e066bbd29fddf216aa5d502e8f55cf7386df6`  
**Release posture:** controlled pilot; not certified for production use with real credit union/member data.

This document describes controls present in the reviewed source, known limitations, and required release evidence. Implementation is not equivalent to independent verification, regulatory compliance, SOC 2 certification, or an authorization to process real member data.

## Architecture and trust boundaries

- React browser application, Netlify-hosted Node.js functions, and PostgreSQL persistence.
- Application accounts and server-side sessions use `abacus_users` and `abacus_sessions`. Browser folder permissions are separate from application authentication.
- Raw balancing files are processed locally by the browser; this is not a blanket guarantee that all financial information stays local. Tenant configuration, mappings, reconciliation history/results and support submissions can be persisted server-side. Review exact payloads, exports, browser storage, AI integrations and retention before using real data.
- Folder handles and preferences can be retained on the device. Local history is not independently verified evidence. Encrypted source PDF passwords are distinct from ABACUS login credentials.
- The planned United Solutions Windows-hosted deployment and internal AI integration require separate deployment/security validation.

## Authentication and session controls

| Control | Current implementation / limitation |
| --- | --- |
| Password storage | Per-password random salt and scrypt derivation; no plaintext password storage in the active authentication flow. |
| Password policy | New passwords require 12–256 characters. Ordinary new accounts require initial password change. |
| Password abuse | Persistent username+IP keyed attempt counters; five failures trigger a 15-minute lock for that pair. This is not a global account lock. Netlify auth rate-limit configuration is 30 requests per IP/domain per minute; verify deployment enforcement. |
| Session | Random 256-bit token, SHA-256 digest stored server-side, eight-hour expiry, Secure/HttpOnly/SameSite=Strict host cookie; server checks active and non-deleted user. |
| Revocation | Logout, password change, disable/delete, platform role and registered-email changes revoke affected sessions. Expired-session cleanup scheduled; verify actual executions. |
| Owner privilege | Configured immutable database user ID and admin role; sensitive role and email changes require current owner password. Do not share owner credentials. |
| Recovery | Single-use recovery-key tracking and password reset with session revocation. Recovery remains a privileged path requiring independent review, protected key storage and monitoring. |
| Mandatory MFA | **NOT IMPLEMENTED. P0 release blocker.** Platform owner and administrators currently rely on password authentication. Institution administrators also lack enforced MFA. |

## Email-code authentication (pilot)

- Default email-first login screen when server feature flag and secret are valid; password fallback remains.
- Owner-controlled unique registered email for active users, including platform administrators. Registration does not itself verify mailbox ownership.
- Email-only login is restricted by the server to active, non-deleted platform-role `user` accounts with completed mandatory password rotation. This includes a potential institution-administrator gap because platform role and institution role are distinct.
- Six-digit cryptographically random codes; five-minute lifetime; five attempts per challenge; HMAC-SHA256 protection using a server-held secret; random challenge identifier; transactional single-use consumption.
- Persistent per-address and IP throttles: 60-second resend cooldown; six email requests/address/hour and 20/IP/hour; ten verification attempts/address/hour and 30/IP/hour. Verify race, replay and rate-limit behavior against live test data.
- Generic public responses reduce account disclosure but do not eliminate timing-based enumeration. HTTP 200 does not prove a message was sent or delivered.
- Server-side SMTP uses authenticated TLS (STARTTLS on 587 or implicit TLS on 465), certificate validation and minimum TLS 1.2. Credentials and OTP secret belong in server-only secret configuration; never commit or expose them. SMTP acceptance is not proof of inbox delivery.
- Newly created users must first complete temporary-password rotation before requesting an email code; a secure email activation workflow is outstanding. Do not bypass rotation simply to deliver codes.
- Email codes alone are **not MFA**. Registered administrator emails are not an additional authentication factor. Do not use email-only authentication as the privileged-access security solution.

## Authorization and tenant separation

- Server-side user/session checks, active credit union memberships and institution roles gate tenant operations. Global owner operations use a separately configured owner identity.
- Parameterized queries and transaction-local database user/tenant context support row-level security (RLS). RLS policies exist in migrations; live database role, grants, policy coverage and cross-tenant isolation must be verified using the actual runtime role.
- Owner-only platform role changes and account administration; existing active institution-admin membership is required for access grants; self-assignment is restricted.
- Global audit access is privileged. Audit events include authentication, account lifecycle, role/assignment, settings/mapping and registered-email changes. Email registration audit details do not contain mailbox addresses.
- Formal independent approval, audit immutability/retention and evidence completeness are not established. Do not equate ordinary balancing history with a locked, independently reviewed reconciliation archive.

## Application and data protection

- Deployment source declares restrictive Content Security Policy (including same-origin connections, no framing and local scripts), no-store caching, no-referrer, nosniff and camera/microphone/location restrictions. Validate effective production headers; inline styles are currently permitted.
- JSON input validation, same-origin checks and restricted API methods exist; verify consistency across endpoints. Do not assume every route shares identical guards.
- Support submissions require authenticated sessions and active institution membership; text-only, size-limited, no attachments, owner-restricted queue. Do not submit member PII, credentials or financial source files in support text.
- Member-name and SSN redaction/tokenization across balancing sources and AI paths is a required future control, not a verified implemented feature. AI use with real member information remains prohibited pending data-flow, provider, access, retention and fail-closed redaction review.
- Device security, browser extensions, printed/exported PDFs, screenshots, backups, server compromise and downstream recipients are separate operational trust boundaries.

## Required release gates

Do not onboard real credit unions or process real member data until the applicable gates pass and evidence is retained.

| Priority | Gate | Evidence required |
| --- | --- | --- |
| P0 | Mandatory privileged MFA | Password + TOTP or phishing-resistant passkeys; owner, platform and institution administrators; no email-only bypass; enrollment and recovery, encrypted secrets, replay protection, throttles, session revocation, role-promotion and direct-API tests. Prefer passkeys/enterprise SSO long term. |
| P0 | Live tenant isolation | Actual runtime DB role is not superuser/BYPASSRLS and owns no protected tables; required RLS forced; populated synthetic A/B negative tests, transaction context reset, API access tests. |
| P0 | Legacy and public exposure | Inventory legacy identity tables/routes and grants; verify published assets and headers; remove stale archives and secrets through controlled migration. |
| P0 | Sensitive data handling | Inventory persisted and transmitted fields, enforce member PII redaction and AI isolation, retention/deletion rules, backup/restore tests, encryption/access review. |
| P0 | Authentication lifecycle | Secure activation and recovery, email delivery diagnostics restricted to operators, concurrency/replay/expiry/lockout tests, disabled and promoted account tests. |
| P1 | Operational security | Secret rotation, dependency/vulnerability scanning, monitoring and alerting, incident response, access reviews, tested disaster recovery, support retention. |
| P1 | Reconciliation evidence | Independent preparer/reviewer workflow, locked evidence and integrity checks, retention, controlled corrections. |
| P1 | Independent assessment | Scoped penetration test with synthetic tenants, remediation and documented release approval. |
| P1 | USC hosting/AI | Validate Windows deployment, network/TLS, runtime database permissions, internal AI isolation, operational ownership and incident procedures before migration. |

## Verification and evidence

- `npm test` — regression tests; some are source assertions rather than behavioral tests.
- `npm run security:static` — source-level security checks.
- `npm run security:db` — authorized live database verification using populated synthetic fixtures and the actual application runtime role.
- `npm run security:exposure` — limited published-asset negative tests against the production HTTPS origin.
- See [Security verification](docs/SECURITY_VERIFICATION.md), [Pre-client release gate](docs/PRECLIENT_SECURITY_RELEASE_GATE.md) and [Email login pilot](docs/EMAIL_LOGIN_PILOT.md). Where historical guidance differs, reconcile against current source and this review before release.

This review inspected source and migration declarations; it did not execute CI, live database verification, penetration testing, or validate every production deployment setting. No numeric compliance score is asserted. An incomplete or failed check is not a pass.

## Reporting security issues

Report suspected vulnerabilities privately through the authorized ABACUS operator or contracted support contact. Do not post passwords, recovery keys, OTPs, member records, database connection strings or exploit details in public GitHub issues. Use synthetic reproductions and sanitized metadata; coordinate containment, remediation and customer notifications through the designated incident response process.

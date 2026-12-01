-- Opt-in email enrollment; existing accounts and password authentication remain intact.
ALTER TABLE abacus_users ADD COLUMN login_email text CHECK(login_email=lower(login_email) AND length(login_email)<=254);
CREATE UNIQUE INDEX abacus_users_login_email_unique ON abacus_users(login_email) WHERE login_email IS NOT NULL;
CREATE TABLE abacus_email_codes (
 challenge_key text PRIMARY KEY CHECK(challenge_key ~ '^[a-f0-9]{64}$'),
 user_id bigint NOT NULL REFERENCES abacus_users(id) ON DELETE CASCADE,
 email_key text NOT NULL CHECK(email_key ~ '^[a-f0-9]{64}$'),
 code_mac text NOT NULL CHECK(code_mac ~ '^[a-f0-9]{64}$'),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 expires_at timestamptz NOT NULL,
 UNIQUE(user_id)
);
CREATE TABLE abacus_email_rate_limits (
 bucket_key text PRIMARY KEY CHECK(bucket_key ~ '^[a-f0-9]{64}$'),
 hits integer NOT NULL CHECK(hits BETWEEN 1 AND 30),
 window_start timestamptz NOT NULL
);
-- These are authentication-service tables, not tenant data. Restrict direct database access
-- to the trusted authentication/maintenance role; never expose through tenant endpoints.

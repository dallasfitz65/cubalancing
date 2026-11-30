-- Staff credentials issued before this migration cannot be assumed private.
ALTER TABLE abacus_users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
UPDATE abacus_users SET must_change_password=true WHERE role='user' AND deleted_at IS NULL;
DELETE FROM abacus_sessions WHERE user_id IN (SELECT id FROM abacus_users WHERE must_change_password);
UPDATE abacus_users SET failed_attempts=0,locked_until=NULL;
CREATE TABLE IF NOT EXISTS abacus_login_attempts (
 attempt_key text PRIMARY KEY,
 failed_attempts integer NOT NULL DEFAULT 0 CHECK(failed_attempts>=0),
 locked_until timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS abacus_login_attempts_updated_idx ON abacus_login_attempts(updated_at);

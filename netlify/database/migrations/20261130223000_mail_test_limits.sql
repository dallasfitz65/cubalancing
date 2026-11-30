CREATE TABLE abacus_mail_test_limits (owner_id bigint PRIMARY KEY REFERENCES abacus_users(id),last_attempt timestamptz NOT NULL);
ALTER TABLE abacus_mail_test_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE abacus_mail_test_limits FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_mail_test ON abacus_mail_test_limits FOR ALL USING (owner_id::text=nullif(current_setting('abacus.user_id',true),'') AND current_setting('abacus.platform_admin',true)='true') WITH CHECK (owner_id::text=nullif(current_setting('abacus.user_id',true),'') AND current_setting('abacus.platform_admin',true)='true');

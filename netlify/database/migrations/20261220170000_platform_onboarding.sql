-- Preserve directory identity; platform owner may edit manual institution names.
CREATE POLICY abacus_tenant_rename ON abacus_credit_unions FOR UPDATE
 USING(current_setting('abacus.platform_admin',true)='true' AND ncua_charter IS NULL)
 WITH CHECK(current_setting('abacus.platform_admin',true)='true' AND ncua_charter IS NULL);
ALTER TABLE abacus_users ADD COLUMN display_name text CHECK(display_name IS NULL OR length(btrim(display_name)) BETWEEN 1 AND 150);
ALTER TABLE abacus_users ADD COLUMN email_only boolean NOT NULL DEFAULT false;
ALTER TABLE abacus_users ADD CONSTRAINT abacus_email_only_identity CHECK(NOT email_only OR (login_email IS NOT NULL AND role='user'));

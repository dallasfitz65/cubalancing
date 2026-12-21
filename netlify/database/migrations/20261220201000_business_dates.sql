ALTER TABLE abacus_tenant_settings
 DROP CONSTRAINT abacus_tenant_settings_setting_key_check,
 ADD CONSTRAINT abacus_tenant_settings_setting_key_check
 CHECK (setting_key IN ('core-system','sign-convention','ai-enabled','folder-name','enabled-modules','custom-modules','source-dates'));

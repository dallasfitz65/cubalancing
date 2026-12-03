ALTER TABLE abacus_tenant_settings
 DROP CONSTRAINT abacus_tenant_settings_setting_key_check,
 ADD CONSTRAINT abacus_tenant_settings_setting_key_check
 CHECK (setting_key IN ('core-system','sign-convention','ai-enabled','folder-name','enabled-modules','custom-modules'));

ALTER TABLE abacus_reconciliation_runs
 DROP CONSTRAINT abacus_reconciliation_runs_workspace_check,
 ADD CONSTRAINT abacus_reconciliation_runs_workspace_check
 CHECK (workspace IN ('shares-loans','cash','overview','drafts','eft','atm') OR workspace ~ '^custom-[a-f0-9]{32}$');

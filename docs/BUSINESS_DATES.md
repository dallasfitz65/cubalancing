# Business dates and folder scanning

Settings → Folder Configuration → Business date & source files. A tenant administrator can enable strict dates, save a holiday list (explicit YYYY-MM-DD dates), and select current or previous business day per recognized XP2 file role. Account reference files can remain undated. The selected processing date is session-local, defaults to the latest weekday not on the configured holiday list, and can be changed for historical processing. On a date/configuration change, previous built-in files and results are cleared and persistent folders can rescan. Date filtering runs before reading files and before applying the 200-candidate limit. Duplicate/date validation is separate from accounting validation.

Existing tenants keep legacy scanning until an administrator enables strict dates; this avoids silently invalidating existing undated report sets. The strict scanner recognizes one calendar date in YYYYMMDD, YYYY-MM-DD, or YYYY_MM_DD format and existing XP2 role patterns; it never substitutes an older date. Undated daily files, malformed or ambiguous dates, and unrecognized names are excluded. The holiday list is maintained per credit union, not a built-in federal calendar.

EFT and ACH remain subject to existing report-content and settlement checks. No prior-date role is enabled by default; confirm actual export and settlement specifications before configuring one. Selecting a previous-date file does not change any accounting rules. Both-date inputs, custom-module date policy, custom filename prefix definitions, and a daily approval/close lifecycle are subsequent work. Custom modules continue manual file selection in strict mode.

The light/dark preference is browser-local and screen-only. Printed/PDF reports retain their light palette.

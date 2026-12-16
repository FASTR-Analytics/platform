-- The app no longer has the HFA indicator verification, so nothing reads
-- its four tables or its rule switches in instance_config.
--
-- Replay (./validate_migrations, a fresh database): 228 and 229 create the
-- four tables against hfa_indicators and hfa_time_points, which the base
-- keeps, and this drops them, so the replay ends at the base.

DROP TABLE IF EXISTS hfa_verification_queue;
DROP TABLE IF EXISTS hfa_verification_runs;
DROP TABLE IF EXISTS hfa_verification_findings;
DROP TABLE IF EXISTS hfa_indicator_verifications;

DELETE FROM instance_config WHERE config_key = 'hfa_verification_rules_off';

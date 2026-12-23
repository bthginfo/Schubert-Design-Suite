-- The production build compares its migrations with this list. The application may read it and never change it.
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='schubert_app') THEN
 REVOKE ALL ON schema_migrations FROM schubert_app;GRANT SELECT ON schema_migrations TO schubert_app;
END IF;END $$;

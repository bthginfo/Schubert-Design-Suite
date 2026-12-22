-- Read-only links to one fixed planning revision. The link itself is derived and never stored.
CREATE TABLE design_shares (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),legal_entity_id uuid NOT NULL,
 name text NOT NULL,status text NOT NULL DEFAULT 'active' CHECK(status IN('active','revoked')),version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),created_by text,updated_by text,
 variant_id uuid NOT NULL,revision_id uuid NOT NULL,content_hash text NOT NULL,message text,
 show_dimensions boolean NOT NULL DEFAULT false,image_version_ids uuid[] NOT NULL DEFAULT '{}',
 token_hash text NOT NULL,password_hash text,expires_at timestamptz NOT NULL,revoked_at timestamptz,
 opened_count integer NOT NULL DEFAULT 0,last_opened_at timestamptz,
 UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,variant_id) REFERENCES design_variants(tenant_id,id),
 FOREIGN KEY(tenant_id,revision_id) REFERENCES design_revisions(tenant_id,id)
);
ALTER TABLE design_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_shares FORCE ROW LEVEL SECURITY;
CREATE POLICY design_shares_scope ON design_shares USING(tenant_id::text=current_setting('app.tenant_id',true) AND legal_entity_id::text=current_setting('app.legal_entity_id',true)) WITH CHECK(tenant_id::text=current_setting('app.tenant_id',true) AND legal_entity_id::text=current_setting('app.legal_entity_id',true));
CREATE INDEX design_shares_variant ON design_shares(tenant_id,variant_id,created_at DESC);
-- Finds the tenant of an unauthenticated visitor; holds nothing but the hash.
CREATE TABLE design_share_index(token_hash text PRIMARY KEY,tenant_id uuid NOT NULL REFERENCES tenants(id),legal_entity_id uuid NOT NULL,share_id uuid NOT NULL);
CREATE FUNCTION protect_design_share() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN RAISE EXCEPTION 'Revoked share stays revoked'; END IF;
 IF (NEW.variant_id,NEW.revision_id,NEW.content_hash,NEW.token_hash,NEW.expires_at,NEW.show_dimensions,NEW.image_version_ids) IS DISTINCT FROM (OLD.variant_id,OLD.revision_id,OLD.content_hash,OLD.token_hash,OLD.expires_at,OLD.show_dimensions,OLD.image_version_ids) OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN RAISE EXCEPTION 'Shared state is fixed'; END IF;
 RETURN NEW; END $$;
CREATE TRIGGER design_share_fixed BEFORE UPDATE ON design_shares FOR EACH ROW EXECUTE FUNCTION protect_design_share();
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='schubert_app') THEN GRANT SELECT,INSERT,UPDATE ON design_shares TO schubert_app;GRANT SELECT,INSERT,DELETE ON design_share_index TO schubert_app; END IF; END $$;

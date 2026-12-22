-- Standing choices for quotes made from a plan: which service stands for delivery and installation, and the own waste rate. Prices stay in the approved price versions.
CREATE TABLE planning_quote_defaults(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),legal_entity_id uuid NOT NULL,
 name text,title text,number text,notes text,status text NOT NULL DEFAULT 'active',version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),created_by text,updated_by text,
 waste_percent numeric(5,2) CHECK(waste_percent>0 AND waste_percent<=100),
 delivery_enabled boolean NOT NULL DEFAULT true,delivery_product_id uuid,delivery_basis text NOT NULL DEFAULT 'fixed' CHECK(delivery_basis IN('fixed','piece','area')),delivery_quantity numeric(20,6) NOT NULL DEFAULT 1 CHECK(delivery_quantity>0),
 assembly_enabled boolean NOT NULL DEFAULT true,assembly_product_id uuid,assembly_basis text NOT NULL DEFAULT 'fixed' CHECK(assembly_basis IN('fixed','piece','area')),assembly_quantity numeric(20,6) NOT NULL DEFAULT 1 CHECK(assembly_quantity>0),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,legal_entity_id),FOREIGN KEY(tenant_id,legal_entity_id) REFERENCES legal_entities(tenant_id,id),
 FOREIGN KEY(tenant_id,delivery_product_id) REFERENCES products(tenant_id,id),FOREIGN KEY(tenant_id,assembly_product_id) REFERENCES products(tenant_id,id));
ALTER TABLE planning_quote_defaults ENABLE ROW LEVEL SECURITY;ALTER TABLE planning_quote_defaults FORCE ROW LEVEL SECURITY;
CREATE POLICY entity_planning_quote_defaults ON planning_quote_defaults USING(tenant_id::text=current_setting('app.tenant_id',true) AND legal_entity_id::text=current_setting('app.legal_entity_id',true)) WITH CHECK(tenant_id::text=current_setting('app.tenant_id',true) AND legal_entity_id::text=current_setting('app.legal_entity_id',true));
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='schubert_app') THEN GRANT SELECT,INSERT,UPDATE ON planning_quote_defaults TO schubert_app;END IF;END $$;

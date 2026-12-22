-- Booked allocations stay unchanged. A wrong allocation or a returned payment gets its own reversing entry, and a repayment names the payment it belongs to.
CREATE TABLE payment_allocation_reversals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),legal_entity_id uuid NOT NULL,
 name text,title text,number text,notes text,status text NOT NULL DEFAULT 'confirmed',version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),created_by text,updated_by text,
 allocation_id uuid NOT NULL,effective_on date NOT NULL,reason text NOT NULL CHECK(length(trim(reason))>2),
 UNIQUE(tenant_id,id),UNIQUE(tenant_id,allocation_id),FOREIGN KEY(tenant_id,legal_entity_id) REFERENCES legal_entities(tenant_id,id),
 FOREIGN KEY(tenant_id,allocation_id) REFERENCES payment_allocations(tenant_id,id));
CREATE TABLE payment_returns(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES tenants(id),legal_entity_id uuid NOT NULL,
 name text,title text,number text,notes text,status text NOT NULL DEFAULT 'confirmed',version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),created_by text,updated_by text,
 original_payment_id uuid NOT NULL,return_payment_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN('returned','refund')),amount numeric(20,2) NOT NULL CHECK(amount>0),reason text NOT NULL CHECK(length(trim(reason))>2),
 CHECK(original_payment_id<>return_payment_id),UNIQUE(tenant_id,id),FOREIGN KEY(tenant_id,legal_entity_id) REFERENCES legal_entities(tenant_id,id),
 FOREIGN KEY(tenant_id,original_payment_id) REFERENCES payments(tenant_id,id),FOREIGN KEY(tenant_id,return_payment_id) REFERENCES payments(tenant_id,id));
CREATE INDEX payment_returns_original_idx ON payment_returns(tenant_id,original_payment_id);
CREATE INDEX payment_returns_return_idx ON payment_returns(tenant_id,return_payment_id);
DO $$ DECLARE item text;BEGIN FOREACH item IN ARRAY ARRAY['payment_allocation_reversals','payment_returns'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',item);EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',item);
 EXECUTE format('CREATE POLICY entity_%s ON %I USING(tenant_id::text=current_setting(''app.tenant_id'',true) AND legal_entity_id::text=current_setting(''app.legal_entity_id'',true)) WITH CHECK(tenant_id::text=current_setting(''app.tenant_id'',true) AND legal_entity_id::text=current_setting(''app.legal_entity_id'',true))',item,item);
 EXECUTE format('CREATE TRIGGER %s_immutable BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION protect_immutable()',item,item);
END LOOP;END $$;
-- Every balance reads this view: what was reversed no longer counts. The caller's own row security applies.
CREATE VIEW effective_payment_allocations WITH(security_invoker=true) AS SELECT a.* FROM payment_allocations a WHERE NOT EXISTS(SELECT 1 FROM payment_allocation_reversals r WHERE r.tenant_id=a.tenant_id AND r.allocation_id=a.id);
ALTER TABLE quotes ADD COLUMN decision_reason text;
ALTER TABLE orders ADD COLUMN cancellation_reason text,ADD COLUMN cancelled_at timestamptz;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='schubert_app') THEN GRANT SELECT,INSERT ON payment_allocation_reversals,payment_returns TO schubert_app;GRANT SELECT ON effective_payment_allocations TO schubert_app;END IF;END $$;

-- Holiday calendars, opening balances and time credits shared the catalogue's freeze trigger. That one reads
-- content_hash and evidence_version_id, which these tables do not have, so none of them could be approved.
CREATE FUNCTION protect_hr_basis_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.approved_at IS NOT NULL THEN RAISE EXCEPTION 'hr_basis_frozen_create_successor'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF NEW.status='approved' AND (NEW.approved_at IS NULL OR NEW.approved_by IS NULL) THEN RAISE EXCEPTION 'hr_basis_approval_required'; END IF;
 RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['work_calendars','time_account_openings','time_account_adjustments'] LOOP
  EXECUTE format('DROP TRIGGER %I ON %I',t||'_frozen',t);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION protect_hr_basis_frozen()',t||'_frozen',t);
 END LOOP;
END $$;

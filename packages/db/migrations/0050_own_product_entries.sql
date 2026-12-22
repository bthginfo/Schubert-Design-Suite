-- Products entered by the own team are immutable planning references as well. They state who entered them and never claim a manufacturer source.
ALTER TABLE product_variant_versions DROP CONSTRAINT public_reference_provenance;
ALTER TABLE product_variant_versions ADD CONSTRAINT public_reference_provenance CHECK(status<>'source_reference' OR COALESCE(approved_at IS NULL AND content_hash ~ '^[a-f0-9]{64}$' AND validation_report->>'publicSourceKey' IS NOT NULL AND (
 (validation_report->>'kind'='manufacturer_public_reference' AND source_url LIKE 'https://%' AND validation_report->>'sourceHash' ~ '^[a-f0-9]{64}$')
 OR (validation_report->>'kind'='own_product_entry' AND validation_report->>'enteredBy' IS NOT NULL AND validation_report->>'enteredOn' IS NOT NULL AND width_mm>0 AND depth_mm>0 AND (source_url IS NULL OR source_url LIKE 'https://%'))
),false));

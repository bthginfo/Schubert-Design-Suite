-- A closed dunning case stays as evidence. The same receivable may start a new case afterwards, but only one open case at a time.
DROP INDEX dunning_receivable_idx;
CREATE UNIQUE INDEX dunning_receivable_idx ON dunning_cases(tenant_id,legal_entity_id,receivable_id) WHERE status<>'closed';

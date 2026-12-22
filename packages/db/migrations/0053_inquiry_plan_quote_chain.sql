-- A plan may belong to a customer before any order exists, and a quote remembers the inquiry and the plan it came from.
ALTER TABLE planning_projects ADD COLUMN customer_id uuid,ADD COLUMN inquiry_id uuid;
ALTER TABLE planning_projects ADD FOREIGN KEY(tenant_id,customer_id) REFERENCES parties(tenant_id,id),ADD FOREIGN KEY(tenant_id,inquiry_id) REFERENCES inquiries(tenant_id,id);
ALTER TABLE quotes ADD COLUMN inquiry_id uuid,ADD COLUMN planning_project_id uuid;
ALTER TABLE quotes ADD FOREIGN KEY(tenant_id,inquiry_id) REFERENCES inquiries(tenant_id,id),ADD FOREIGN KEY(tenant_id,planning_project_id) REFERENCES planning_projects(tenant_id,id);
CREATE INDEX planning_projects_customer_idx ON planning_projects(tenant_id,customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX planning_projects_inquiry_idx ON planning_projects(tenant_id,inquiry_id) WHERE inquiry_id IS NOT NULL;
CREATE INDEX quotes_inquiry_idx ON quotes(tenant_id,inquiry_id) WHERE inquiry_id IS NOT NULL;
CREATE INDEX quotes_planning_project_idx ON quotes(tenant_id,planning_project_id) WHERE planning_project_id IS NOT NULL;

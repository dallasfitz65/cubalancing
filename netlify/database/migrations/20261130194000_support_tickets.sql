CREATE TABLE abacus_support_tickets (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 credit_union_id uuid NOT NULL REFERENCES abacus_credit_unions(id),
 credit_union_name text NOT NULL,
 user_id bigint NOT NULL REFERENCES abacus_users(id),
 username text NOT NULL,
 email text NOT NULL CHECK(length(email)<=254),
 section text NOT NULL,
 description text NOT NULL CHECK(length(description) BETWEEN 10 AND 4000),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE abacus_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE abacus_support_tickets FORCE ROW LEVEL SECURITY;
CREATE POLICY abacus_support_read ON abacus_support_tickets FOR SELECT USING (
 current_setting('abacus.platform_admin',true)='true' OR
 (user_id::text=nullif(current_setting('abacus.user_id',true),'') AND credit_union_id::text=nullif(current_setting('abacus.tenant_id',true),''))
);
CREATE POLICY abacus_support_insert ON abacus_support_tickets FOR INSERT WITH CHECK (
 user_id::text=nullif(current_setting('abacus.user_id',true),'') AND
 credit_union_id::text=nullif(current_setting('abacus.tenant_id',true),'') AND
 EXISTS (SELECT 1 FROM abacus_user_credit_unions m WHERE m.user_id=abacus_support_tickets.user_id AND m.credit_union_id=abacus_support_tickets.credit_union_id AND m.active=true)
);

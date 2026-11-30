-- Aggregate GL evidence only; never upload raw member records.
CREATE TABLE abacus_run_evidence (
 run_id uuid PRIMARY KEY REFERENCES abacus_reconciliation_runs(id),
 credit_union_id uuid NOT NULL REFERENCES abacus_credit_unions(id),
 prepared_by bigint NOT NULL REFERENCES abacus_users(id),
 preparer_name text NOT NULL,
 evidence jsonb NOT NULL,
 evidence_sha256 text NOT NULL CHECK(evidence_sha256 ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(run_id,credit_union_id)
);
CREATE TABLE abacus_run_submissions (
 run_id uuid PRIMARY KEY,
 credit_union_id uuid NOT NULL,
 submitted_by bigint NOT NULL REFERENCES abacus_users(id),
 business_date date NOT NULL,
 explanations jsonb NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,credit_union_id) REFERENCES abacus_run_evidence(run_id,credit_union_id)
);
CREATE TABLE abacus_run_reviews (
 run_id uuid PRIMARY KEY REFERENCES abacus_run_submissions(run_id),
 credit_union_id uuid NOT NULL,
 reviewed_by bigint NOT NULL REFERENCES abacus_users(id),
 reviewer_name text NOT NULL,
 decision text NOT NULL CHECK(decision IN ('approved','returned')),
 comment text NOT NULL,
 reviewed_at timestamptz NOT NULL,
 pdf_base64 text,
 pdf_sha256 text,
 CHECK ((decision='approved' AND pdf_base64 IS NOT NULL AND pdf_sha256 ~ '^[a-f0-9]{64}$') OR (decision='returned' AND pdf_base64 IS NULL AND pdf_sha256 IS NULL)),
 FOREIGN KEY(run_id,credit_union_id) REFERENCES abacus_run_evidence(run_id,credit_union_id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['abacus_run_evidence','abacus_run_submissions','abacus_run_reviews'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY tenant_read ON %I FOR SELECT USING (credit_union_id::text=nullif(current_setting(''abacus.tenant_id'',true),'''') AND EXISTS (SELECT 1 FROM abacus_user_credit_unions m WHERE m.credit_union_id=%I.credit_union_id AND m.user_id::text=nullif(current_setting(''abacus.user_id'',true),'''') AND m.active=true))',t,t);
 END LOOP;
END $$;
CREATE POLICY evidence_insert ON abacus_run_evidence FOR INSERT WITH CHECK (
 credit_union_id::text=nullif(current_setting('abacus.tenant_id',true),'') AND prepared_by::text=nullif(current_setting('abacus.user_id',true),'')
 AND EXISTS(SELECT 1 FROM abacus_reconciliation_runs r WHERE r.id=run_id AND r.credit_union_id=abacus_run_evidence.credit_union_id AND r.created_by=prepared_by)
 AND EXISTS(SELECT 1 FROM abacus_user_credit_unions m WHERE m.credit_union_id=abacus_run_evidence.credit_union_id AND m.user_id=prepared_by AND m.active AND m.role IN ('admin','reconciler')));
CREATE POLICY submission_insert ON abacus_run_submissions FOR INSERT WITH CHECK (
 credit_union_id::text=nullif(current_setting('abacus.tenant_id',true),'') AND submitted_by::text=nullif(current_setting('abacus.user_id',true),'')
 AND EXISTS(SELECT 1 FROM abacus_run_evidence e WHERE e.run_id=abacus_run_submissions.run_id AND e.credit_union_id=abacus_run_submissions.credit_union_id AND e.prepared_by=submitted_by)
 AND EXISTS(SELECT 1 FROM abacus_user_credit_unions m WHERE m.credit_union_id=abacus_run_submissions.credit_union_id AND m.user_id=submitted_by AND m.active AND m.role IN ('admin','reconciler')));
CREATE POLICY review_insert ON abacus_run_reviews FOR INSERT WITH CHECK (
 credit_union_id::text=nullif(current_setting('abacus.tenant_id',true),'') AND reviewed_by::text=nullif(current_setting('abacus.user_id',true),'')
 AND EXISTS(SELECT 1 FROM abacus_run_evidence e JOIN abacus_run_submissions s ON s.run_id=e.run_id WHERE e.run_id=abacus_run_reviews.run_id AND e.credit_union_id=abacus_run_reviews.credit_union_id AND e.prepared_by<>reviewed_by)
 AND EXISTS(SELECT 1 FROM abacus_user_credit_unions m WHERE m.credit_union_id=abacus_run_reviews.credit_union_id AND m.user_id=reviewed_by AND m.active AND m.role IN ('admin','reviewer')));
-- No UPDATE or DELETE policies. Returned runs require a new run.

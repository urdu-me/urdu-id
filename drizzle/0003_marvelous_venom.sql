ALTER TABLE "memberships" ADD COLUMN "work_site_id" uuid;--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_work_site_id_work_sites_id_fk" FOREIGN KEY ("work_site_id") REFERENCES "public"."work_sites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "memberships_work_site_idx" ON "memberships" USING btree ("work_site_id");
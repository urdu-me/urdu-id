ALTER TABLE "face_templates" ALTER COLUMN "model_version" SET DEFAULT 'ponto/mapa-vetorial@2';--> statement-breakpoint
ALTER TABLE "face_templates" ADD COLUMN "geometry" jsonb;
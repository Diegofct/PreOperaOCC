ALTER TABLE "dispositivos" ADD COLUMN "hash_refresh_anterior" text;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD COLUMN "revocado_por" text;--> statement-breakpoint
ALTER TABLE "dispositivos" ADD CONSTRAINT "dispositivos_revocado_por_usuarios_id_fk" FOREIGN KEY ("revocado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;
CREATE TYPE "public"."origen_de_carpeta" AS ENUM('drive', 'sharepoint');--> statement-breakpoint
DROP INDEX "ux_drive_carpeta_obra";--> statement-breakpoint
ALTER TABLE "drive_archivos" ADD COLUMN "reemplazado_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "drive_archivos" ADD COLUMN "reemplazado_por" text;--> statement-breakpoint
ALTER TABLE "drive_carpetas" ADD COLUMN "origen" "origen_de_carpeta" DEFAULT 'drive' NOT NULL;--> statement-breakpoint
ALTER TABLE "drive_archivos" ADD CONSTRAINT "drive_archivos_reemplazado_por_drive_archivos_id_fk" FOREIGN KEY ("reemplazado_por") REFERENCES "public"."drive_archivos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_drive_carpeta_obra" ON "drive_carpetas" USING btree ("obra_id","origen") WHERE obra_id is not null;
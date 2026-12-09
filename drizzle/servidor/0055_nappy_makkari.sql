ALTER TABLE "drive_archivos" DROP CONSTRAINT "drive_archivos_reemplazado_por_drive_archivos_id_fk";
--> statement-breakpoint
ALTER TABLE "drive_archivos" DROP COLUMN "reemplazado_en";--> statement-breakpoint
ALTER TABLE "drive_archivos" DROP COLUMN "reemplazado_por";
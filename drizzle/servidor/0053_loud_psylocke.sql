ALTER TYPE "public"."dueno_media" ADD VALUE 'requisicion_obra';--> statement-breakpoint
CREATE TABLE "requisicion_obra_importaciones" (
	"id" text PRIMARY KEY NOT NULL,
	"obra_id" text NOT NULL,
	"solicitud_id" text,
	"media_id" text NOT NULL,
	"nombre_archivo" text NOT NULL,
	"estado" "estado_importacion_almacen" DEFAULT 'en_curso' NOT NULL,
	"error" text,
	"propuesta" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"vence_lectura_en" timestamp with time zone NOT NULL,
	"vence_propuesta_en" timestamp with time zone,
	"creado_por" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmada_en" timestamp with time zone,
	"confirmada_por" text,
	"descartada_en" timestamp with time zone,
	CONSTRAINT "ck_requisicion_obra_importacion_confirmada" CHECK (("requisicion_obra_importaciones"."estado" = 'confirmada') = ("requisicion_obra_importaciones"."confirmada_en" is not null)
       and ("requisicion_obra_importaciones"."estado" = 'confirmada') = ("requisicion_obra_importaciones"."solicitud_id" is not null)),
	CONSTRAINT "ck_requisicion_obra_importacion_descartada" CHECK (("requisicion_obra_importaciones"."estado" = 'descartada') = ("requisicion_obra_importaciones"."descartada_en" is not null))
);
--> statement-breakpoint
ALTER TABLE "solicitud_compra_renglones" ADD COLUMN "proveedor" text;--> statement-breakpoint
ALTER TABLE "solicitud_compra_renglones" ADD COLUMN "por_cotizar" boolean;--> statement-breakpoint
ALTER TABLE "solicitud_compra_renglones" ADD COLUMN "nota" text;--> statement-breakpoint
ALTER TABLE "solicitudes_compra" ADD COLUMN "importacion_id" text;--> statement-breakpoint
ALTER TABLE "requisicion_obra_importaciones" ADD CONSTRAINT "requisicion_obra_importaciones_obra_id_obras_id_fk" FOREIGN KEY ("obra_id") REFERENCES "public"."obras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requisicion_obra_importaciones" ADD CONSTRAINT "requisicion_obra_importaciones_solicitud_id_solicitudes_compra_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitudes_compra"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requisicion_obra_importaciones" ADD CONSTRAINT "requisicion_obra_importaciones_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requisicion_obra_importaciones" ADD CONSTRAINT "requisicion_obra_importaciones_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "requisicion_obra_importaciones" ADD CONSTRAINT "requisicion_obra_importaciones_confirmada_por_usuarios_id_fk" FOREIGN KEY ("confirmada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_requisicion_obra_importacion_pendientes" ON "requisicion_obra_importaciones" USING btree ("creado_por","estado");--> statement-breakpoint
CREATE INDEX "ix_requisicion_obra_importacion_obra" ON "requisicion_obra_importaciones" USING btree ("obra_id","estado");--> statement-breakpoint
ALTER TABLE "solicitudes_compra" ADD CONSTRAINT "solicitudes_compra_importacion_id_requisicion_obra_importaciones_id_fk" FOREIGN KEY ("importacion_id") REFERENCES "public"."requisicion_obra_importaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_solicitud_compra_importacion" ON "solicitudes_compra" USING btree ("importacion_id") WHERE "solicitudes_compra"."importacion_id" is not null;--> statement-breakpoint
ALTER TABLE "solicitud_compra_renglones" ADD CONSTRAINT "ck_solicitud_compra_renglon_proveedor" CHECK (("solicitud_compra_renglones"."por_cotizar" is null and "solicitud_compra_renglones"."proveedor" is null)
       or ("solicitud_compra_renglones"."por_cotizar" = true and "solicitud_compra_renglones"."proveedor" is null)
       or ("solicitud_compra_renglones"."por_cotizar" = false and length(trim("solicitud_compra_renglones"."proveedor")) > 0));
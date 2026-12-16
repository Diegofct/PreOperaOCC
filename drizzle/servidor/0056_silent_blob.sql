ALTER TABLE "bitacoras_empresa" ADD COLUMN "sin_confirmar" jsonb;--> statement-breakpoint
ALTER TABLE "partes_de_obra" ADD COLUMN "sin_confirmar" jsonb;--> statement-breakpoint
ALTER TABLE "whatsapp_excepciones" ADD COLUMN "en_bitacora" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "whatsapp_excepciones" ADD COLUMN "clase" text;--> statement-breakpoint
ALTER TABLE "whatsapp_excepciones" ADD COLUMN "repetido" boolean;--> statement-breakpoint
ALTER TABLE "whatsapp_excepciones" ADD CONSTRAINT "ck_whatsapp_excepcion_clase" CHECK ("whatsapp_excepciones"."clase" in ('por_revisar', 'posible_repetido', 'sin_identificar', 'por_completar'));
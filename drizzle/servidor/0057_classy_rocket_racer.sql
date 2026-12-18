ALTER TABLE "whatsapp_mensajes" ADD COLUMN "segundo_de" text;--> statement-breakpoint
ALTER TABLE "whatsapp_mensajes" ADD COLUMN "decisiones_de_segundo" jsonb;--> statement-breakpoint
ALTER TABLE "whatsapp_mensajes" ADD CONSTRAINT "whatsapp_mensajes_segundo_de_whatsapp_mensajes_id_fk" FOREIGN KEY ("segundo_de") REFERENCES "public"."whatsapp_mensajes"("id") ON DELETE no action ON UPDATE no action;
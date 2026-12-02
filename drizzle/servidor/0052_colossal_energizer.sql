CREATE TYPE "public"."clasificacion_correo" AS ENUM('pendiente', 'responder', 'sin_respuesta');--> statement-breakpoint
CREATE TYPE "public"."estado_borrador_correo" AS ENUM('redactando', 'listo', 'no_se_pudo', 'reemplazado', 'descartado', 'fuera_de_kontrola', 'aprobado');--> statement-breakpoint
CREATE TYPE "public"."estado_envio_correo" AS ENUM('por_enviar', 'enviando', 'enviado', 'no_se_envio');--> statement-breakpoint
ALTER TYPE "public"."dueno_media" ADD VALUE 'correo';--> statement-breakpoint
CREATE TABLE "correo_adjuntos" (
	"id" text PRIMARY KEY NOT NULL,
	"mensaje_id" text NOT NULL,
	"gmail_adjunto_id" text NOT NULL,
	"nombre" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" bigint,
	"media_id" text,
	"estado" "estado_lectura_drive" DEFAULT 'pendiente' NOT NULL,
	"motivo" text,
	"intentos" integer DEFAULT 0 NOT NULL,
	"leyendo_desde" timestamp with time zone,
	"texto" text,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_salida" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_correo_adjunto_intentos" CHECK ("correo_adjuntos"."intentos" >= 0),
	CONSTRAINT "ck_correo_adjunto_tokens" CHECK ("correo_adjuntos"."tokens_entrada" >= 0 and "correo_adjuntos"."tokens_salida" >= 0)
);
--> statement-breakpoint
CREATE TABLE "correo_borradores" (
	"id" text PRIMARY KEY NOT NULL,
	"hilo_id" text NOT NULL,
	"responde_a" text NOT NULL,
	"estado" "estado_borrador_correo" DEFAULT 'redactando' NOT NULL,
	"texto_propuesto" text,
	"texto" text,
	"fuentes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"faltantes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"advertencias" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"motivo" text,
	"intentos" integer DEFAULT 0 NOT NULL,
	"redactando_desde" timestamp with time zone,
	"pedido_por" text,
	"corregido_por" text,
	"corregido_en" timestamp with time zone,
	"descartado_por" text,
	"descartado_en" timestamp with time zone,
	"motivo_descarte" text,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_salida" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_correo_borrador_intentos" CHECK ("correo_borradores"."intentos" >= 0),
	CONSTRAINT "ck_correo_borrador_tokens" CHECK ("correo_borradores"."tokens_entrada" >= 0 and "correo_borradores"."tokens_salida" >= 0),
	CONSTRAINT "ck_correo_borrador_descarte" CHECK (("correo_borradores"."estado" <> 'descartado') or ("correo_borradores"."motivo_descarte" is not null and length(trim("correo_borradores"."motivo_descarte")) > 0))
);
--> statement-breakpoint
CREATE TABLE "correo_buzones" (
	"id" text PRIMARY KEY NOT NULL,
	"obra_id" text,
	"asociado_por" text,
	"asociado_en" timestamp with time zone,
	"conectado_desde" timestamp with time zone DEFAULT now() NOT NULL,
	"ultima_entrega_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "correo_envios" (
	"id" text PRIMARY KEY NOT NULL,
	"borrador_id" text NOT NULL,
	"texto" text NOT NULL,
	"para" text[] NOT NULL,
	"copia" text[] DEFAULT '{}'::text[] NOT NULL,
	"adjuntos" text[] DEFAULT '{}'::text[] NOT NULL,
	"aprobado_por" text NOT NULL,
	"aprobado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"estado" "estado_envio_correo" DEFAULT 'por_enviar' NOT NULL,
	"motivo" text,
	"enviando_desde" timestamp with time zone,
	"gmail_id" text,
	"enviado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_correo_envio_para" CHECK (cardinality("correo_envios"."para") > 0),
	CONSTRAINT "ck_correo_envio_enviado" CHECK (("correo_envios"."estado" <> 'enviado') or ("correo_envios"."gmail_id" is not null and "correo_envios"."enviado_en" is not null))
);
--> statement-breakpoint
CREATE TABLE "correo_hilos" (
	"id" text PRIMARY KEY NOT NULL,
	"buzon_id" text NOT NULL,
	"gmail_hilo_id" text NOT NULL,
	"asunto" text DEFAULT '' NOT NULL,
	"ultimo_mensaje_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "correo_lista_fija" (
	"id" text PRIMARY KEY NOT NULL,
	"obra_id" text NOT NULL,
	"patron" text NOT NULL,
	"agregado_por" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"eliminado_en" timestamp with time zone,
	"eliminado_por" text,
	CONSTRAINT "ck_correo_lista_fija_patron" CHECK (length(trim("correo_lista_fija"."patron")) > 0)
);
--> statement-breakpoint
CREATE TABLE "correo_mensajes" (
	"id" text PRIMARY KEY NOT NULL,
	"hilo_id" text NOT NULL,
	"gmail_id" text NOT NULL,
	"de" text NOT NULL,
	"para" text[] DEFAULT '{}'::text[] NOT NULL,
	"copia" text[] DEFAULT '{}'::text[] NOT NULL,
	"asunto" text DEFAULT '' NOT NULL,
	"fecha" timestamp with time zone NOT NULL,
	"texto" text DEFAULT '' NOT NULL,
	"encabezados" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"etiquetas" text[] DEFAULT '{}'::text[] NOT NULL,
	"saliente" boolean DEFAULT false NOT NULL,
	"historial" boolean DEFAULT false NOT NULL,
	"clasificacion" "clasificacion_correo" DEFAULT 'pendiente' NOT NULL,
	"motivo_clasificacion" text,
	"por_lista_fija" boolean DEFAULT false NOT NULL,
	"clasificando_desde" timestamp with time zone,
	"tokens_entrada" integer DEFAULT 0 NOT NULL,
	"tokens_salida" integer DEFAULT 0 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_correo_mensaje_tokens" CHECK ("correo_mensajes"."tokens_entrada" >= 0 and "correo_mensajes"."tokens_salida" >= 0)
);
--> statement-breakpoint
ALTER TABLE "correo_adjuntos" ADD CONSTRAINT "correo_adjuntos_mensaje_id_correo_mensajes_id_fk" FOREIGN KEY ("mensaje_id") REFERENCES "public"."correo_mensajes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_adjuntos" ADD CONSTRAINT "correo_adjuntos_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_borradores" ADD CONSTRAINT "correo_borradores_hilo_id_correo_hilos_id_fk" FOREIGN KEY ("hilo_id") REFERENCES "public"."correo_hilos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_borradores" ADD CONSTRAINT "correo_borradores_responde_a_correo_mensajes_id_fk" FOREIGN KEY ("responde_a") REFERENCES "public"."correo_mensajes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_borradores" ADD CONSTRAINT "correo_borradores_pedido_por_usuarios_id_fk" FOREIGN KEY ("pedido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_borradores" ADD CONSTRAINT "correo_borradores_corregido_por_usuarios_id_fk" FOREIGN KEY ("corregido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_borradores" ADD CONSTRAINT "correo_borradores_descartado_por_usuarios_id_fk" FOREIGN KEY ("descartado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_buzones" ADD CONSTRAINT "correo_buzones_obra_id_obras_id_fk" FOREIGN KEY ("obra_id") REFERENCES "public"."obras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_buzones" ADD CONSTRAINT "correo_buzones_asociado_por_usuarios_id_fk" FOREIGN KEY ("asociado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_envios" ADD CONSTRAINT "correo_envios_borrador_id_correo_borradores_id_fk" FOREIGN KEY ("borrador_id") REFERENCES "public"."correo_borradores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_envios" ADD CONSTRAINT "correo_envios_aprobado_por_usuarios_id_fk" FOREIGN KEY ("aprobado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_hilos" ADD CONSTRAINT "correo_hilos_buzon_id_correo_buzones_id_fk" FOREIGN KEY ("buzon_id") REFERENCES "public"."correo_buzones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_lista_fija" ADD CONSTRAINT "correo_lista_fija_obra_id_obras_id_fk" FOREIGN KEY ("obra_id") REFERENCES "public"."obras"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_lista_fija" ADD CONSTRAINT "correo_lista_fija_agregado_por_usuarios_id_fk" FOREIGN KEY ("agregado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_lista_fija" ADD CONSTRAINT "correo_lista_fija_eliminado_por_usuarios_id_fk" FOREIGN KEY ("eliminado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correo_mensajes" ADD CONSTRAINT "correo_mensajes_hilo_id_correo_hilos_id_fk" FOREIGN KEY ("hilo_id") REFERENCES "public"."correo_hilos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_adjunto" ON "correo_adjuntos" USING btree ("mensaje_id","gmail_adjunto_id");--> statement-breakpoint
CREATE INDEX "ix_correo_adjunto_estado" ON "correo_adjuntos" USING btree ("estado");--> statement-breakpoint
CREATE INDEX "ix_correo_borrador_hilo" ON "correo_borradores" USING btree ("hilo_id");--> statement-breakpoint
CREATE INDEX "ix_correo_borrador_estado" ON "correo_borradores" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_buzon_obra" ON "correo_buzones" USING btree ("obra_id") WHERE obra_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_envio_borrador" ON "correo_envios" USING btree ("borrador_id");--> statement-breakpoint
CREATE INDEX "ix_correo_envio_estado" ON "correo_envios" USING btree ("estado");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_hilo" ON "correo_hilos" USING btree ("buzon_id","gmail_hilo_id");--> statement-breakpoint
CREATE INDEX "ix_correo_hilo_ultimo" ON "correo_hilos" USING btree ("ultimo_mensaje_en");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_lista_fija" ON "correo_lista_fija" USING btree ("obra_id","patron") WHERE eliminado_en is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_correo_mensaje" ON "correo_mensajes" USING btree ("hilo_id","gmail_id");--> statement-breakpoint
CREATE INDEX "ix_correo_mensaje_clasificacion" ON "correo_mensajes" USING btree ("clasificacion");--> statement-breakpoint
CREATE INDEX "ix_correo_mensaje_fecha" ON "correo_mensajes" USING btree ("fecha");
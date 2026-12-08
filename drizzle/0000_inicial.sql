CREATE TYPE "public"."status_protocolo" AS ENUM('enviado', 'ativo', 'encerrado');--> statement-breakpoint
CREATE TYPE "public"."tipo_acesso" AS ENUM('link_enviado', 'abriu', 'confirmou', 'errou', 'bloqueou', 'liberado', 'ativou_lembretes', 'instalou');--> statement-breakpoint
CREATE TYPE "public"."tipo_alerta" AS ENUM('sintoma', 'atraso', 'nao_abriu', 'bloqueado');--> statement-breakpoint
CREATE TYPE "public"."verificacao" AS ENUM('cpf', 'celular');--> statement-breakpoint
CREATE TABLE "access_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol_id" uuid NOT NULL,
	"tipo" "tipo_acesso" NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid NOT NULL,
	"protocol_id" uuid NOT NULL,
	"tipo" "tipo_alerta" NOT NULL,
	"dados" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"visto_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "doctors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"nome_exibicao" text NOT NULL,
	"email" text NOT NULL,
	"senha_hash" text NOT NULL,
	"consultorio" text,
	"telefone" text,
	"fuso_padrao" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol_id" uuid NOT NULL,
	"dia" integer NOT NULL,
	"horario_id" text NOT NULL,
	"item_id" text NOT NULL,
	"nome" text NOT NULL,
	"dose_texto" text,
	"detalhe" text,
	"cor" text,
	"previsto_em" timestamp with time zone NOT NULL,
	"marcado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"celular" text NOT NULL,
	"cpf_ultimos4_hmac" text,
	"peso_kg" real,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prn_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol_id" uuid NOT NULL,
	"dia" integer NOT NULL,
	"item_id" text NOT NULL,
	"marcado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "protocols" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid NOT NULL,
	"patient_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"spec" jsonb NOT NULL,
	"status" "status_protocolo" DEFAULT 'enviado' NOT NULL,
	"inicio_em" timestamp with time zone NOT NULL,
	"fuso" text NOT NULL,
	"duracao_min_dias" integer NOT NULL,
	"duracao_max_dias" integer NOT NULL,
	"duracao_final_dias" integer,
	"encerrado_em" timestamp with time zone,
	"expira_em" timestamp with time zone NOT NULL,
	"verificacao" "verificacao" NOT NULL,
	"token_hash" text NOT NULL,
	"acesso_versao" integer DEFAULT 1 NOT NULL,
	"tentativas_erradas" integer DEFAULT 0 NOT NULL,
	"bloqueado_em" timestamp with time zone,
	"alerta_atraso_min" integer DEFAULT 120 NOT NULL,
	"sinais_alerta" text[] DEFAULT '{}'::text[] NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid,
	"protocol_id" uuid,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"standalone" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheduler_state" (
	"id" integer PRIMARY KEY NOT NULL,
	"ultimo_tick" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"doctor_id" uuid NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "slot_notifications" (
	"protocol_id" uuid NOT NULL,
	"dia" integer NOT NULL,
	"horario_id" text NOT NULL,
	"previsto_em" timestamp with time zone NOT NULL,
	"push_em" timestamp with time zone,
	"adiado_ate" timestamp with time zone,
	"adiado_push_em" timestamp with time zone,
	"lembrete2_em" timestamp with time zone,
	"alerta_medico_em" timestamp with time zone,
	CONSTRAINT "slot_notifications_protocol_id_dia_horario_id_pk" PRIMARY KEY("protocol_id","dia","horario_id")
);
--> statement-breakpoint
CREATE TABLE "symptom_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol_id" uuid NOT NULL,
	"dia" integer NOT NULL,
	"texto" text NOT NULL,
	"sinais_encontrados" text[] DEFAULT '{}'::text[] NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"spec" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doses" ADD CONSTRAINT "doses_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prn_logs" ADD CONSTRAINT "prn_logs_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocols" ADD CONSTRAINT "protocols_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocols" ADD CONSTRAINT "protocols_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "slot_notifications" ADD CONSTRAINT "slot_notifications_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "symptom_reports" ADD CONSTRAINT "symptom_reports_protocol_id_protocols_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."protocols"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "public"."doctors"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_protocol_idx" ON "access_events" USING btree ("protocol_id");--> statement-breakpoint
CREATE INDEX "alerts_doctor_idx" ON "alerts" USING btree ("doctor_id","visto_em");--> statement-breakpoint
CREATE UNIQUE INDEX "doctors_email_uq" ON "doctors" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "doses_uq" ON "doses" USING btree ("protocol_id","dia","horario_id","item_id");--> statement-breakpoint
CREATE INDEX "doses_previsto_idx" ON "doses" USING btree ("previsto_em");--> statement-breakpoint
CREATE INDEX "patients_doctor_idx" ON "patients" USING btree ("doctor_id");--> statement-breakpoint
CREATE INDEX "prn_protocol_idx" ON "prn_logs" USING btree ("protocol_id","dia");--> statement-breakpoint
CREATE UNIQUE INDEX "protocols_token_uq" ON "protocols" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "protocols_doctor_idx" ON "protocols" USING btree ("doctor_id","status");--> statement-breakpoint
CREATE INDEX "protocols_patient_idx" ON "protocols" USING btree ("patient_id");--> statement-breakpoint
CREATE UNIQUE INDEX "push_endpoint_uq" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "slot_previsto_idx" ON "slot_notifications" USING btree ("previsto_em");--> statement-breakpoint
CREATE INDEX "symptom_protocol_idx" ON "symptom_reports" USING btree ("protocol_id");
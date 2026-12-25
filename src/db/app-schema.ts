import { relations } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

/* -------------------------------------------------------------------------- */
/*                                   Enums                                    */
/* -------------------------------------------------------------------------- */

export const memberRoleEnum = pgEnum("member_role", ["owner", "admin", "employee"]);
export const punchTypeEnum = pgEnum("punch_type", [
  "entrada",
  "intervalo_inicio",
  "intervalo_fim",
  "saida",
]);
/** `livre` ignora o cerco; `alerta` registra e sinaliza; `bloqueio` recusa. */
export const geofencePolicyEnum = pgEnum("geofence_policy", ["livre", "alerta", "bloqueio"]);
export const locationStatusEnum = pgEnum("location_status", [
  "dentro",
  "fora",
  "sem_localizacao",
  "sem_local_cadastrado",
]);

/* -------------------------------------------------------------------------- */
/*                                Organizações                                */
/* -------------------------------------------------------------------------- */

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Fuso IANA usado para exibir e agrupar registros por dia. */
    timezone: text("timezone").notNull().default("America/Sao_Paulo"),
    geofencePolicy: geofencePolicyEnum("geofence_policy").notNull().default("alerta"),
    /** Código compartilhado pelo gestor para o funcionário entrar na empresa. */
    joinCode: text("join_code").notNull().unique(),
    /** Tolerância (minutos) para ajustes manuais de jornada no relatório. */
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("organizations_join_code_idx").on(table.joinCode)],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: memberRoleEnum("role").notNull().default("employee"),
    /** Matrícula / registro do funcionário na empresa. */
    employeeCode: text("employee_code"),
    position: text("position"),
    department: text("department"),
    /**
     * Sede/local de trabalho vinculado ao funcionário (multiempresa com várias sedes).
     * Nulo = sem sede fixa: pode registrar em qualquer local ativo da empresa.
     * Ao excluir o local, o vínculo é limpo (SET NULL) e o histórico fica preservado.
     */
    workSiteId: uuid("work_site_id").references(() => workSites.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    /** Consentimento LGPD específico para biometria facial (art. 11). */
    biometricConsentAt: timestamp("biometric_consent_at", { withTimezone: true }),
    biometricConsentVersion: text("biometric_consent_version"),
    biometricConsentRevokedAt: timestamp("biometric_consent_revoked_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("memberships_user_id_uq").on(table.userId),
    uniqueIndex("memberships_org_user_uq").on(table.orgId, table.userId),
    index("memberships_org_idx").on(table.orgId),
    index("memberships_work_site_idx").on(table.workSiteId),
  ],
);

/* -------------------------------------------------------------------------- */
/*                            Locais de trabalho                              */
/* -------------------------------------------------------------------------- */

export const workSites = pgTable(
  "work_sites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address"),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    radiusMeters: integer("radius_meters").notNull().default(100),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("work_sites_org_idx").on(table.orgId)],
);

/* -------------------------------------------------------------------------- */
/*                         Reconhecimento facial                              */
/* -------------------------------------------------------------------------- */

/**
 * Guardamos apenas o mapa vetorial do rosto: descritor de aparência (128 números)
 * + mapa geométrico normalizado (68 pontos). NUNCA a foto.
 * Esses vetores não permitem reconstruir a imagem do rosto.
 */
export const faceTemplates = pgTable(
  "face_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    descriptor: jsonb("descriptor").$type<number[]>().notNull(),
    /** Mapa geométrico normalizado (68 pontos → 136 números). Nunca guardamos imagens. */
    geometry: jsonb("geometry").$type<number[]>(),
    modelVersion: text("model_version").notNull().default("urdu/mapa-vetorial@2"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("face_templates_org_user_idx").on(table.orgId, table.userId)],
);

/* -------------------------------------------------------------------------- */
/*                           Registros de ponto                               */
/* -------------------------------------------------------------------------- */

export const timeRecords = pgTable(
  "time_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    workSiteId: uuid("work_site_id").references(() => workSites.id, { onDelete: "set null" }),
    type: punchTypeEnum("type").notNull(),
    /** Marcação oficial: SEMPRE gerada pelo relógio do servidor. */
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    /** Horário informado pelo celular — usado só para detectar adulteração. */
    clientReportedAt: timestamp("client_reported_at", { withTimezone: true }),
    clockDriftSeconds: integer("clock_drift_seconds"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    accuracyMeters: doublePrecision("accuracy_meters"),
    distanceMeters: doublePrecision("distance_meters"),
    locationStatus: locationStatusEnum("location_status").notNull().default("sem_localizacao"),
    /** Distância euclidiana entre o rosto ao vivo e o cadastrado (menor = melhor). */
    faceScore: real("face_score").notNull(),
    faceThreshold: real("face_threshold").notNull(),
    livenessMethod: text("liveness_method").notNull().default("blink"),
    livenessPassed: boolean("liveness_passed").notNull().default(false),
    /** Alertas que o gestor deve revisar (ex.: fora_da_area, relogio_desajustado). */
    flags: jsonb("flags").$type<string[]>().notNull().default([]),
    source: text("source").notNull().default("pwa"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** Cadeia de integridade (hash encadeado por funcionário). */
    prevHash: text("prev_hash"),
    hash: text("hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("time_records_org_recorded_idx").on(table.orgId, table.recordedAt),
    index("time_records_user_recorded_idx").on(table.userId, table.recordedAt),
    uniqueIndex("time_records_hash_uq").on(table.hash),
  ],
);

/* -------------------------------------------------------------------------- */
/*                                Auditoria                                   */
/* -------------------------------------------------------------------------- */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id").references(() => organizations.id, { onDelete: "cascade" }),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: text("ip_address"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("audit_logs_org_created_idx").on(table.orgId, table.createdAt)],
);

/* -------------------------------------------------------------------------- */
/*                                 Relações                                   */
/* -------------------------------------------------------------------------- */

export const organizationsRelations = relations(organizations, ({ many }) => ({
  memberships: many(memberships),
  workSites: many(workSites),
  timeRecords: many(timeRecords),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  organization: one(organizations, {
    fields: [memberships.orgId],
    references: [organizations.id],
  }),
  user: one(user, {
    fields: [memberships.userId],
    references: [user.id],
  }),
  workSite: one(workSites, {
    fields: [memberships.workSiteId],
    references: [workSites.id],
  }),
}));

export const workSitesRelations = relations(workSites, ({ one }) => ({
  organization: one(organizations, {
    fields: [workSites.orgId],
    references: [organizations.id],
  }),
}));

export const timeRecordsRelations = relations(timeRecords, ({ one }) => ({
  organization: one(organizations, {
    fields: [timeRecords.orgId],
    references: [organizations.id],
  }),
  user: one(user, {
    fields: [timeRecords.userId],
    references: [user.id],
  }),
  workSite: one(workSites, {
    fields: [timeRecords.workSiteId],
    references: [workSites.id],
  }),
}));

export type Organization = typeof organizations.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type WorkSite = typeof workSites.$inferSelect;
export type FaceTemplate = typeof faceTemplates.$inferSelect;
export type TimeRecord = typeof timeRecords.$inferSelect;
export type PunchType = (typeof punchTypeEnum.enumValues)[number];
export type MemberRole = (typeof memberRoleEnum.enumValues)[number];
export type GeofencePolicy = (typeof geofencePolicyEnum.enumValues)[number];
export type LocationStatus = (typeof locationStatusEnum.enumValues)[number];

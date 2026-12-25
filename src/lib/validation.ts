import { z } from "zod";
import { PUNCH_TYPES } from "./constants";
import { isValidTimezone } from "./time";

const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} deve ter ao menos ${min} caracteres`)
    .max(max, `${label} pode ter no máximo ${max} caracteres`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} pode ter no máximo ${max} caracteres`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const isoDateString = z
  .string()
  .max(40)
  .refine((v) => !Number.isNaN(Date.parse(v)), "Data/hora inválida");

const timezone = z
  .string()
  .trim()
  .max(64)
  .refine((v) => isValidTimezone(v), "Fuso horário inválido");

export const createOrgSchema = z.object({
  name: trimmed(2, 100, "Nome da empresa"),
  timezone: timezone.optional(),
});

export const joinOrgSchema = z.object({
  code: trimmed(4, 20, "Código da empresa"),
  employeeCode: optionalText(30, "Matrícula"),
});

export const orgSettingsSchema = z.object({
  name: trimmed(2, 100, "Nome da empresa"),
  timezone,
  geofencePolicy: z.enum(["livre", "alerta", "bloqueio"]),
});

export const workSiteSchema = z.object({
  name: trimmed(2, 80, "Nome do local"),
  address: optionalText(200, "Endereço"),
  latitude: z.number().min(-90, "Latitude inválida").max(90, "Latitude inválida"),
  longitude: z.number().min(-180, "Longitude inválida").max(180, "Longitude inválida"),
  radiusMeters: z
    .number()
    .int("O raio deve ser um número inteiro")
    .min(20, "O raio mínimo é 20 metros")
    .max(5000, "O raio máximo é 5000 metros"),
  active: z.boolean().optional(),
});

export const updateEmployeeSchema = z.object({
  role: z.enum(["admin", "employee"]).optional(),
  active: z.boolean().optional(),
  employeeCode: optionalText(30, "Matrícula"),
  position: optionalText(80, "Cargo"),
  department: optionalText(80, "Setor"),
  /** Sede/local vinculado; `null` limpa o vínculo (o funcionário passa a poder registrar em qualquer local ativo). */
  workSiteId: z.uuid("Local de trabalho inválido").nullable().optional(),
});

export const faceEnrollSchema = z.object({
  descriptors: z.array(z.array(z.number())).min(1, "Envie ao menos uma captura").max(3, "Envie no máximo 3 capturas"),
  /** Mapas geométricos normalizados (68 pontos cada), um por captura. */
  geometries: z.array(z.array(z.number())).min(1, "Envie ao menos um mapa geométrico").max(3, "Envie no máximo 3 mapas").optional(),
  consent: z.literal(true, { message: "O consentimento biométrico é obrigatório" }),
  consentVersion: trimmed(1, 20, "Versão do termo"),
});

export const punchSchema = z.object({
  challenge: z.string().min(10, "Desafio inválido").max(512),
  descriptor: z.array(z.number()),
  /** Mapa geométrico normalizado do rosto (136 números). */
  geometry: z.array(z.number()).max(300).optional(),
  liveness: z.object({
    method: z.literal("blink"),
    passed: z.boolean(),
    frames: z.number().int().min(0).max(100000).optional(),
  }),
  type: z.enum(PUNCH_TYPES).optional(),
  location: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().min(0).max(100000).optional().nullable(),
    })
    .nullable()
    .optional(),
  clientTime: isoDateString.optional(),
});

export type PunchInput = z.infer<typeof punchSchema>;
export type WorkSiteInput = z.infer<typeof workSiteSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;

/** Extrai a primeira mensagem de erro legível de um resultado zod. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos";
}

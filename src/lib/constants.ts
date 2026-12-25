/** Constantes de negócio compartilhadas entre servidor e cliente. */

export const APP_NAME = "Urdu ID";

/** Assinatura do ateliê responsável pelo produto. */
export const APP_BY = "Urdume — Ateliê de Software";

/** Versão do termo de consentimento biométrico (LGPD, art. 11, I). */
export const BIOMETRIC_CONSENT_VERSION = "2026-01";

/** Mapa vetorial: descritor de aparência (128 dimensões) + geometria normalizada (68 pontos). */
export const FACE_DESCRIPTOR_LENGTH = 128;
export const FACE_GEOMETRY_POINTS = 68;
export const FACE_GEOMETRY_LENGTH = FACE_GEOMETRY_POINTS * 2;

/** Distância máxima (euclidiana) para considerar o mapa de aparência semelhante. Menor = mais rígido. */
export const FACE_MATCH_THRESHOLD = 0.5;

/**
 * Distância RMS máxima entre os mapas geométricos normalizados (em unidades de
 * distância entre os olhos). Complementa o descritor: as duas provas precisam
 * passar para o rosto ser aceito.
 */
export const FACE_GEOMETRY_MATCH_THRESHOLD = 0.12;

/** Quantidade de capturas exigidas no cadastro facial. */
export const FACE_ENROLLMENT_SAMPLES = 3;

/** Similaridade máxima entre as próprias capturas de cadastro (mesma pessoa). */
export const FACE_ENROLLMENT_MAX_PAIRWISE_DISTANCE = 0.6;
export const FACE_GEOMETRY_ENROLLMENT_MAX_PAIRWISE_DISTANCE = 0.16;

/** Versão do modelo/mapa facial guardado no banco (nunca guardamos imagens). */
export const FACE_MODEL_VERSION = "urdu/mapa-vetorial@2";

/** Diferença máxima (segundos) entre relógio do celular e do servidor antes de alertar. */
export const CLOCK_DRIFT_ALERT_SECONDS = 120;

/** Acima disso (metros) a localização é considerada imprecisa demais. */
export const MAX_ACCEPTABLE_ACCURACY_METERS = 300;

/** Janela mínima entre duas marcações do mesmo tipo (evita toque duplo). */
export const DUPLICATE_PUNCH_WINDOW_SECONDS = 60;

export const PUNCH_TYPES = ["entrada", "intervalo_inicio", "intervalo_fim", "saida"] as const;

export const PUNCH_LABELS: Record<(typeof PUNCH_TYPES)[number], string> = {
  entrada: "Entrada",
  intervalo_inicio: "Início do intervalo",
  intervalo_fim: "Fim do intervalo",
  saida: "Saída",
};

export const ROLE_LABELS = {
  owner: "Dono(a)",
  admin: "Gestor(a)",
  employee: "Funcionário(a)",
} as const;

export const LOCATION_STATUS_LABELS = {
  dentro: "Dentro da área",
  fora: "Fora da área",
  sem_localizacao: "Sem localização",
  sem_local_cadastrado: "Sem local cadastrado",
} as const;

export const GEOFENCE_POLICY_LABELS = {
  livre: "Livre (não valida local)",
  alerta: "Alerta (registra e sinaliza fora da área)",
  bloqueio: "Bloqueio (impede fora da área)",
} as const;

export const FLAG_LABELS: Record<string, string> = {
  fora_da_area: "Fora da área permitida",
  sem_localizacao: "Sem localização",
  precisao_baixa: "Localização imprecisa",
  relogio_desajustado: "Relógio do celular desajustado",
};

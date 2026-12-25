import { DateTime } from "luxon";
import type { PunchType } from "@/db/app-schema";

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("pt-BR", { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** Início (inclusivo) e fim (exclusivo) do dia local no fuso da empresa, em UTC. */
export function dayRangeUtc(tz: string, reference: Date = new Date()): { start: Date; end: Date; dateKey: string } {
  const startLocal = DateTime.fromJSDate(reference, { zone: "utc" }).setZone(tz).startOf("day");
  return {
    start: startLocal.toUTC().toJSDate(),
    end: startLocal.plus({ days: 1 }).toUTC().toJSDate(),
    dateKey: startLocal.toISODate() ?? "",
  };
}

export function dayRangeUtcFromKey(tz: string, dateKey: string): { start: Date; end: Date } | null {
  const parsed = DateTime.fromISO(dateKey, { zone: tz }).startOf("day");
  if (!parsed.isValid) return null;
  return { start: parsed.toUTC().toJSDate(), end: parsed.plus({ days: 1 }).toUTC().toJSDate() };
}

/* ------------------------------ Mês / período ------------------------------ */

/** Valida uma chave de mês no formato `AAAA-MM`. */
export function isValidMonthKey(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) return false;
  const [year, month] = value.split("-").map(Number);
  return year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
}

/** Soma (ou subtrai) meses de uma chave `AAAA-MM`. */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthKeyInTz(date: Date, tz: string): string {
  return DateTime.fromJSDate(date, { zone: "utc" }).setZone(tz).toFormat("yyyy-MM");
}

/** Início (inclusivo) e fim (exclusivo) do mês local em UTC. `null` para chave inválida. */
export function monthRangeUtc(tz: string, monthKey: string): { start: Date; end: Date; monthKey: string } | null {
  if (!isValidMonthKey(monthKey)) return null;
  const startLocal = DateTime.fromISO(`${monthKey}-01`, { zone: tz }).startOf("month");
  if (!startLocal.isValid) return null;
  return {
    start: startLocal.toUTC().toJSDate(),
    end: startLocal.plus({ months: 1 }).toUTC().toJSDate(),
    monthKey,
  };
}

/** Todas as chaves de dia (`AAAA-MM-DD`) do mês local, em ordem. */
export function monthDayKeys(tz: string, monthKey: string): string[] {
  if (!isValidMonthKey(monthKey)) return [];
  const start = DateTime.fromISO(`${monthKey}-01`, { zone: tz }).startOf("month");
  if (!start.isValid) return [];
  const keys: string[] = [];
  for (let day = start; day.year === start.year && day.month === start.month; day = day.plus({ days: 1 })) {
    const key = day.toISODate();
    if (key) keys.push(key);
  }
  return keys;
}

/** "qui." — dia da semana abreviado de uma chave `AAAA-MM-DD`. */
export function formatWeekdayShort(dateKey: string, tz: string): string {
  const d = DateTime.fromISO(dateKey, { zone: tz }).setLocale("pt-BR");
  if (!d.isValid) return "";
  return d.toFormat("ccc");
}

/** "04/12" — dia e mês de uma chave `AAAA-MM-DD`. */
export function formatDayMonth(dateKey: string): string {
  return `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`;
}

/** "janeiro de 2026" (use CSS `first-letter:uppercase` para capitalizar). */
export function formatMonthLong(monthKey: string, tz: string): string {
  const d = DateTime.fromISO(`${monthKey}-01`, { zone: tz }).setLocale("pt-BR");
  if (!d.isValid) return monthKey;
  return d.toFormat("LLLL 'de' yyyy");
}

export function dateKeyInTz(date: Date, tz: string): string {
  return DateTime.fromJSDate(date, { zone: "utc" }).setZone(tz).toISODate() ?? "";
}

export function formatClock(date: Date | string, tz: string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return DateTime.fromJSDate(d, { zone: "utc" }).setZone(tz).toFormat("HH:mm");
}

export function formatDateShort(date: Date | string, tz: string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return DateTime.fromJSDate(d, { zone: "utc" }).setZone(tz).toFormat("dd/MM/yyyy");
}

export function formatDateLong(dateKey: string, tz: string): string {
  const d = DateTime.fromISO(dateKey, { zone: tz });
  if (!d.isValid) return dateKey;
  return d.setLocale("pt-BR").toFormat("cccc, d 'de' LLLL");
}

export function formatDateTimeFull(date: Date | string, tz: string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return DateTime.fromJSDate(d, { zone: "utc" }).setZone(tz).setLocale("pt-BR").toFormat("dd/MM/yyyy 'às' HH:mm:ss");
}

/** "8h 24min" (ou "0min"). */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes}min`;
  return `${hours}h ${String(minutes).padStart(2, "0")}min`;
}

/** "08:24" — formato para CSV / folha. */
export function formatDurationClock(ms: number): string {
  const safe = Math.max(0, Math.round(ms / 60_000));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export const PUNCH_SEQUENCE: readonly PunchType[] = [
  "entrada",
  "intervalo_inicio",
  "intervalo_fim",
  "saida",
];

/** Sugere o próximo tipo de marcação com base no último registro do dia. */
export function nextPunchType(records: ReadonlyArray<{ type: PunchType }>): PunchType {
  const last = records.at(-1)?.type;
  switch (last) {
    case undefined:
    case "saida":
      return "entrada";
    case "entrada":
      return "intervalo_inicio";
    case "intervalo_inicio":
      return "intervalo_fim";
    case "intervalo_fim":
      return "saida";
  }
}

export type DaySummary = {
  workedMs: number;
  intervalMs: number;
  /** Em aberto (funcionário trabalhando) desde este instante. */
  openSince: Date | null;
  /** Em intervalo desde este instante (quando `onBreak`). */
  onBreakSince: Date | null;
  firstIn: Date | null;
  lastOut: Date | null;
  /** Marcações fora de ordem (ex.: duas entradas seguidas). */
  inconsistent: boolean;
};

/**
 * Calcula horas trabalhadas e de intervalo a partir das marcações do dia.
 * Robusto a marcações fora de ordem: sinaliza `inconsistent` e ignora o que
 * não pode ser pareado.
 */
export function summarizeDay(
  records: ReadonlyArray<{ type: PunchType; recordedAt: Date }>,
  options: { now?: Date; countOpen?: boolean } = {},
): DaySummary {
  const now = options.now ?? new Date();
  const countOpen = options.countOpen ?? true;

  let workedMs = 0;
  let intervalMs = 0;
  let openSince: Date | null = null;
  let intervalStart: Date | null = null;
  let firstIn: Date | null = null;
  let lastOut: Date | null = null;
  let inconsistent = false;

  const sorted = [...records].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());

  for (const rec of sorted) {
    const t = rec.recordedAt;
    switch (rec.type) {
      case "entrada":
        if (openSince || intervalStart) {
          inconsistent = true;
        } else {
          openSince = t;
          firstIn ??= t;
        }
        break;
      case "intervalo_inicio":
        if (!openSince || intervalStart) {
          inconsistent = true;
        } else {
          workedMs += Math.max(0, t.getTime() - openSince.getTime());
          openSince = null;
          intervalStart = t;
        }
        break;
      case "intervalo_fim":
        if (!intervalStart) {
          inconsistent = true;
        } else {
          intervalMs += Math.max(0, t.getTime() - intervalStart.getTime());
          intervalStart = null;
          openSince = t;
        }
        break;
      case "saida":
        if (intervalStart) {
          inconsistent = true;
          intervalStart = null;
        }
        if (!openSince) {
          inconsistent = true;
        } else {
          workedMs += Math.max(0, t.getTime() - openSince.getTime());
          openSince = null;
          lastOut = t;
        }
        break;
    }
  }

  if (openSince && countOpen) {
    workedMs += Math.max(0, now.getTime() - openSince.getTime());
  }
  if (intervalStart && countOpen) {
    intervalMs += Math.max(0, now.getTime() - intervalStart.getTime());
  }

  return {
    workedMs,
    intervalMs,
    openSince,
    onBreakSince: intervalStart,
    firstIn,
    lastOut,
    inconsistent,
  };
}

/** Diferença em segundos entre o relógio informado pelo cliente e o do servidor. */
export function computeDriftSeconds(clientReportedAt: Date, serverNow: Date): number {
  return Math.round((clientReportedAt.getTime() - serverNow.getTime()) / 1000);
}

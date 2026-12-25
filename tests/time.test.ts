import { describe, expect, it } from "vitest";
import {
  computeDriftSeconds,
  dateKeyInTz,
  dayRangeUtc,
  dayRangeUtcFromKey,
  formatClock,
  formatDateShort,
  formatDayMonth,
  formatDuration,
  formatDurationClock,
  formatMonthLong,
  formatWeekdayShort,
  isValidMonthKey,
  isValidTimezone,
  monthDayKeys,
  monthKeyInTz,
  monthRangeUtc,
  nextPunchType,
  shiftMonthKey,
  summarizeDay,
} from "@/lib/time";

const TZ = "America/Sao_Paulo";

function at(iso: string): Date {
  return new Date(iso);
}

describe("dayRangeUtc", () => {
  it("calcula meia-noite local em UTC (GMT-3)", () => {
    // 2026-01-15 10:00 em São Paulo = 13:00 UTC
    const { start, end, dateKey } = dayRangeUtc(TZ, at("2026-01-15T13:00:00.000Z"));
    expect(dateKey).toBe("2026-01-15");
    expect(start.toISOString()).toBe("2026-01-15T03:00:00.000Z");
    expect(end.toISOString()).toBe("2026-01-16T03:00:00.000Z");
  });

  it("respeita o dia local para horários noturnos (UTC já é o dia seguinte)", () => {
    // 2026-01-15 02:00 UTC = 2026-01-14 23:00 em São Paulo
    const { start, end, dateKey } = dayRangeUtc(TZ, at("2026-01-15T02:00:00.000Z"));
    expect(dateKey).toBe("2026-01-14");
    expect(start.toISOString()).toBe("2026-01-14T03:00:00.000Z");
    expect(end.toISOString()).toBe("2026-01-15T03:00:00.000Z");
  });

  it("funciona em fuso sem horário de verão atual e em outro fuso (Manaus, GMT-4)", () => {
    const { start, end } = dayRangeUtc("America/Manaus", at("2026-06-10T15:00:00.000Z"));
    expect(start.toISOString()).toBe("2026-06-10T04:00:00.000Z");
    expect(end.toISOString()).toBe("2026-06-11T04:00:00.000Z");
  });
});

describe("dayRangeUtcFromKey", () => {
  it("converte uma data local em intervalo UTC", () => {
    const range = dayRangeUtcFromKey(TZ, "2026-03-01");
    expect(range?.start.toISOString()).toBe("2026-03-01T03:00:00.000Z");
    expect(range?.end.toISOString()).toBe("2026-03-02T03:00:00.000Z");
  });

  it("retorna null para data inválida", () => {
    expect(dayRangeUtcFromKey(TZ, "nao-e-data")).toBeNull();
  });
});

describe("formatação", () => {
  it("dateKeyInTz usa o fuso da empresa", () => {
    expect(dateKeyInTz(at("2026-01-15T02:30:00.000Z"), TZ)).toBe("2026-01-14");
    expect(dateKeyInTz(at("2026-01-15T03:30:00.000Z"), TZ)).toBe("2026-01-15");
  });

  it("formata horário e data no fuso", () => {
    const d = at("2026-01-15T11:05:00.000Z"); // 08:05 em SP
    expect(formatClock(d, TZ)).toBe("08:05");
    expect(formatClock("2026-01-15T02:05:00.000Z", TZ)).toBe("23:05");
    expect(formatDateShort(d, TZ)).toBe("15/01/2026");
  });

  it("formata durações", () => {
    expect(formatDuration(0)).toBe("0min");
    expect(formatDuration(45 * 60_000)).toBe("45min");
    expect(formatDuration((8 * 60 + 24) * 60_000)).toBe("8h 24min");
    expect(formatDurationClock((8 * 60 + 5) * 60_000)).toBe("08:05");
    expect(formatDurationClock(-1000)).toBe("00:00");
  });

  it("valida fusos IANA", () => {
    expect(isValidTimezone("America/Sao_Paulo")).toBe(true);
    expect(isValidTimezone("Marte/Olympus")).toBe(false);
  });
});

describe("nextPunchType", () => {
  it("segue a sequência entrada → intervalo → saída → entrada", () => {
    expect(nextPunchType([])).toBe("entrada");
    expect(nextPunchType([{ type: "entrada" }])).toBe("intervalo_inicio");
    expect(nextPunchType([{ type: "intervalo_inicio" }])).toBe("intervalo_fim");
    expect(nextPunchType([{ type: "intervalo_fim" }])).toBe("saida");
    expect(nextPunchType([{ type: "saida" }])).toBe("entrada");
  });
});

describe("summarizeDay", () => {
  const now = at("2026-01-15T21:00:00.000Z"); // 18:00 em SP

  it("calcula jornada completa com intervalo", () => {
    const records = [
      { type: "entrada" as const, recordedAt: at("2026-01-15T12:00:00.000Z") }, // 09:00
      { type: "intervalo_inicio" as const, recordedAt: at("2026-01-15T15:00:00.000Z") }, // 12:00
      { type: "intervalo_fim" as const, recordedAt: at("2026-01-15T16:00:00.000Z") }, // 13:00
      { type: "saida" as const, recordedAt: at("2026-01-15T21:00:00.000Z") }, // 18:00
    ];
    const s = summarizeDay(records, { now });
    expect(s.workedMs).toBe(8 * 3_600_000);
    expect(s.intervalMs).toBe(1 * 3_600_000);
    expect(s.openSince).toBeNull();
    expect(s.inconsistent).toBe(false);
    expect(s.firstIn?.toISOString()).toBe("2026-01-15T12:00:00.000Z");
    expect(s.lastOut?.toISOString()).toBe("2026-01-15T21:00:00.000Z");
  });

  it("conta o período em aberto até agora quando countOpen é true", () => {
    const records = [{ type: "entrada" as const, recordedAt: at("2026-01-15T12:00:00.000Z") }];
    const s = summarizeDay(records, { now });
    expect(s.workedMs).toBe(9 * 3_600_000);
    expect(s.openSince?.toISOString()).toBe("2026-01-15T12:00:00.000Z");
    expect(s.inconsistent).toBe(false);

    const closed = summarizeDay(records, { now, countOpen: false });
    expect(closed.workedMs).toBe(0);
  });

  it("sinaliza marcações fora de ordem sem gerar horas negativas", () => {
    const records = [
      { type: "entrada" as const, recordedAt: at("2026-01-15T12:00:00.000Z") },
      { type: "entrada" as const, recordedAt: at("2026-01-15T13:00:00.000Z") },
      { type: "saida" as const, recordedAt: at("2026-01-15T18:00:00.000Z") },
    ];
    const s = summarizeDay(records, { now });
    expect(s.inconsistent).toBe(true);
    expect(s.workedMs).toBe(6 * 3_600_000);
  });

  it("sinaliza intervalo sem entrada e saída sem jornada aberta", () => {
    const semEntrada = summarizeDay([{ type: "intervalo_inicio", recordedAt: at("2026-01-15T15:00:00.000Z") }], { now });
    expect(semEntrada.inconsistent).toBe(true);
    expect(semEntrada.workedMs).toBe(0);

    const saidaSolto = summarizeDay([{ type: "saida", recordedAt: at("2026-01-15T18:00:00.000Z") }], { now });
    expect(saidaSolto.inconsistent).toBe(true);
    expect(saidaSolto.workedMs).toBe(0);
  });

  it("ordena marcações recebidas fora de ordem cronológica", () => {
    const records = [
      { type: "saida" as const, recordedAt: at("2026-01-15T18:00:00.000Z") },
      { type: "entrada" as const, recordedAt: at("2026-01-15T12:00:00.000Z") },
    ];
    const s = summarizeDay(records, { now });
    expect(s.workedMs).toBe(6 * 3_600_000);
    expect(s.inconsistent).toBe(false);
  });
});

describe("meses e espelho de ponto", () => {
  it("valida chaves de mês", () => {
    expect(isValidMonthKey("2026-01")).toBe(true);
    expect(isValidMonthKey("2026-12")).toBe(true);
    expect(isValidMonthKey("2026-13")).toBe(false);
    expect(isValidMonthKey("2026-00")).toBe(false);
    expect(isValidMonthKey("2026-1")).toBe(false);
    expect(isValidMonthKey("janeiro")).toBe(false);
    expect(isValidMonthKey("1999-12")).toBe(false);
  });

  it("soma e subtrai meses atravessando o ano", () => {
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftMonthKey("2026-03", -2)).toBe("2026-01");
    expect(shiftMonthKey("2026-08", 0)).toBe("2026-08");
  });

  it("calcula o intervalo UTC do mês no fuso da empresa", () => {
    const jan = monthRangeUtc(TZ, "2026-01");
    expect(jan?.start.toISOString()).toBe("2026-01-01T03:00:00.000Z");
    expect(jan?.end.toISOString()).toBe("2026-02-01T03:00:00.000Z");

    const fev = monthRangeUtc(TZ, "2026-02");
    expect(fev?.start.toISOString()).toBe("2026-02-01T03:00:00.000Z");
    expect(fev?.end.toISOString()).toBe("2026-03-01T03:00:00.000Z");

    expect(monthRangeUtc(TZ, "2026-13")).toBeNull();
  });

  it("lista todos os dias do mês (incluindo fevereiro bissexto)", () => {
    expect(monthDayKeys(TZ, "2026-02")).toHaveLength(28);
    expect(monthDayKeys(TZ, "2024-02")).toHaveLength(29);
    expect(monthDayKeys(TZ, "2026-01").at(-1)).toBe("2026-01-31");
    expect(monthDayKeys(TZ, "2026-01")[0]).toBe("2026-01-01");
    expect(monthDayKeys(TZ, "invalido")).toEqual([]);
  });

  it("descobre o mês corrente no fuso e formata rótulos", () => {
    expect(monthKeyInTz(at("2026-01-31T02:30:00.000Z"), TZ)).toBe("2026-01");
    expect(monthKeyInTz(at("2026-02-01T02:30:00.000Z"), TZ)).toBe("2026-01");
    expect(monthKeyInTz(at("2026-02-01T03:30:00.000Z"), TZ)).toBe("2026-02");
    expect(formatMonthLong("2026-01", TZ)).toBe("janeiro de 2026");
    expect(formatDayMonth("2026-01-05")).toBe("05/01");
    expect(formatWeekdayShort("2026-01-15", TZ)).toMatch(/^qui/);
  });

  it("expõe o início do intervalo em aberto em summarizeDay", () => {
    const now = at("2026-01-15T21:00:00.000Z");
    const records = [
      { type: "entrada" as const, recordedAt: at("2026-01-15T12:00:00.000Z") },
      { type: "intervalo_inicio" as const, recordedAt: at("2026-01-15T15:00:00.000Z") },
    ];
    const s = summarizeDay(records, { now });
    expect(s.openSince).toBeNull();
    expect(s.onBreakSince?.toISOString()).toBe("2026-01-15T15:00:00.000Z");
    expect(s.intervalMs).toBe(6 * 3_600_000);
    expect(s.workedMs).toBe(3 * 3_600_000);

    const closed = summarizeDay([...records, { type: "intervalo_fim", recordedAt: at("2026-01-15T16:00:00.000Z") }], { now });
    expect(closed.onBreakSince).toBeNull();
    expect(closed.openSince?.toISOString()).toBe("2026-01-15T16:00:00.000Z");
  });
});

describe("computeDriftSeconds", () => {
  it("é positiva quando o relógio do celular está adiantado", () => {
    const server = at("2026-01-15T12:00:00.000Z");
    expect(computeDriftSeconds(at("2026-01-15T12:05:00.000Z"), server)).toBe(300);
    expect(computeDriftSeconds(at("2026-01-15T11:59:00.000Z"), server)).toBe(-60);
    expect(computeDriftSeconds(server, server)).toBe(0);
  });
});

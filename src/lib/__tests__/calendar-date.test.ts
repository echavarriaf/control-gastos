import { describe, expect, it } from "vitest";
import { diasCalendario, desplazarDia, desplazarMes, fechaLocalCalendario, fechaPermitida, fechaTeclado, limitarFecha, posicionCalendario } from "../calendar-date";

describe("Shared calendar uses calendar dates without UTC conversion", () => {
  it.each(["America/New_York", "America/Los_Angeles", "Pacific/Kiritimati", "UTC"])("retains dates across DST, month/year and leap boundaries in %s", tz => {
    const anterior = process.env.TZ; process.env.TZ = tz;
    try {
      expect(desplazarDia("2026-03-07", 1)).toBe("2026-03-08");
      expect(desplazarDia("2026-03-08", 1)).toBe("2026-03-09");
      expect(desplazarDia("2026-11-01", 1)).toBe("2026-11-02");
      expect(desplazarDia("2026-12-31", 1)).toBe("2027-01-01");
      expect(desplazarDia("2028-02-28", 1)).toBe("2028-02-29");
      expect(fechaLocalCalendario(new Date(2026, 10, 8, 0, 5))).toBe("2026-11-08");
    } finally { if (anterior === undefined) delete process.env.TZ; else process.env.TZ = anterior; }
  });
  it("clamps month/year navigation at the actual last day", () => {
    expect(desplazarMes("2026-01-31", 1)).toBe("2026-02-28");
    expect(desplazarMes("2028-02-29", 12)).toBe("2029-02-28");
    expect(desplazarMes("2026-12-31", 1)).toBe("2027-01-31");
  });
  it("builds six full Monday-first weeks across month and year boundaries", () => {
    const dias = diasCalendario("2026-11-08");
    expect(dias).toHaveLength(42); expect(dias[0]).toBe("2026-10-26"); expect(dias[41]).toBe("2026-12-06");
    expect(new Set(dias).size).toBe(42);
    expect(diasCalendario("2027-01-01")[0]).toBe("2026-12-28");
  });
  it("keeps invalid/empty dates out of selection and preserves inclusive constraints", () => {
    for (const d of ["", "2026-02-29", "2026-13-01", "2026-1-01"]) expect(fechaPermitida(d)).toBe(false);
    expect(fechaPermitida("2028-02-29", "2028-02-29", "2028-02-29")).toBe(true);
    expect(fechaPermitida("2026-11-07", "2026-11-08")).toBe(false);
    expect(fechaPermitida("2026-11-09", undefined, "2026-11-08")).toBe(false);
    expect(limitarFecha("2026-11-01", "2026-11-08")).toBe("2026-11-08");
  });
  it.each([
    ["ArrowLeft", false, "2026-11-07"], ["ArrowRight", false, "2026-11-09"],
    ["ArrowUp", false, "2026-11-01"], ["ArrowDown", false, "2026-11-15"],
    ["Home", false, "2026-11-02"], ["End", false, "2026-11-08"],
    ["PageUp", false, "2026-10-08"], ["PageDown", false, "2026-12-08"],
    ["PageUp", true, "2025-11-08"], ["PageDown", true, "2027-11-08"],
  ] as const)("implements %s with shift=%s", (key, shift, fecha) => expect(fechaTeclado("2026-11-08", key, shift)).toBe(fecha));
  it("does not intercept typing or selection keys", () => expect(fechaTeclado("2026-11-08", "Enter")).toBeNull());
  it.each([
    { left: 0, top: 0, width: 390, height: 844 },
    { left: 0, top: 0, width: 320, height: 450 },
    { left: 30, top: 120, width: 300, height: 350 },
    { left: 0, top: 0, width: 1280, height: 800 },
  ])("fits the popover inside visual viewport %j", viewport => {
    const r = posicionCalendario({ left: 1000, top: 700, bottom: 740 }, viewport, 500);
    expect(r.width).toBeLessThanOrEqual(344);
    expect(r.left).toBeGreaterThanOrEqual(viewport.left + 12);
    expect(r.left + r.width).toBeLessThanOrEqual(viewport.left + viewport.width - 12);
    expect(r.top + Math.min(500, r.maxHeight)).toBeLessThanOrEqual(viewport.top + viewport.height - 12);
  });
});

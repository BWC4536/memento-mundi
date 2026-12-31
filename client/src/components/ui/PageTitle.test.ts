import { describe, expect, it } from "vitest";
import { brasikaWidth, pageTitleLayout } from "./PageTitle";

describe("título de página", () => {
  it("mide la letra sin quedarse corto y sin pasarse más de un 3 %, que es el ajuste entre pares como VA (anchos reales en em, medidos en el navegador)", () => {
    for (const [text, real] of [["Scrapbooks", 8.136], ["Vive el", 4.55], ["Privacidad", 7.217]] as const) {
      expect(brasikaWidth(text)).toBeGreaterThanOrEqual(real - 0.01);
      expect(brasikaWidth(text)).toBeLessThanOrEqual(real * 1.03);
    }
  });

  it("mantiene enteras las líneas cortas y parte las largas por palabras", () => {
    expect(pageTitleLayout(["Tus", "scrapbooks"]).wraps).toBe(false);
    expect(pageTitleLayout(["Tres semanas en tren por Italia"]).wraps).toBe(true);
  });

  it("sangra las líneas cortas y deja la más ancha pegada al margen, para que no encoja la letra", () => {
    const { indents, fontSize } = pageTitleLayout(["Tus", "scrapbooks"]);
    expect(indents).toEqual([0.9, 0]);
    expect(fontSize).toContain(`100cqw / ${(brasikaWidth("scrapbooks") * 1.01).toFixed(2)}`);
  });

  it("abre el interlineado cuando una J o una tilde pueden tocar la línea vecina", () => {
    expect(pageTitleLayout(["Objetos", "para", "volver"]).leading).toBe("!leading-[1.2]");
    expect(pageTitleLayout(["El", "álbum"]).leading).toBe("!leading-[1.2]");
    expect(pageTitleLayout(["Tu", "pasaporte"]).leading).toBe("!leading-[.97]");
  });

  it("una sola línea no se sangra", () => {
    expect(pageTitleLayout(["Tienda"]).indents).toEqual([0]);
  });
});

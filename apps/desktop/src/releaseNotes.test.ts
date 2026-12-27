import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import { historyFor } from "./releaseNotes";

const data = { versions: [
  { version: "0.1.9", changes: [{ kind: "fixed", es: "nueve", en: "nine" }] },
  { version: "0.1.10", date: "2026-11-04", summary: { es: "resumen", en: "summary" }, changes: [{ kind: "fixed", es: "arreglo", en: "fix" }, { kind: "new", es: "diez", en: "ten" }] },
] };

describe("release history", () => {
  it("lists the versions newest first, in the app's language, with the changes grouped by kind", () => {
    expect(historyFor(data, "0.1.10", "es")[0]).toEqual({ version: "0.1.10", date: "2026-11-04", summary: "resumen", groups: [{ kind: "new", items: ["diez"] }, { kind: "fixed", items: ["arreglo"] }] });
    expect(historyFor(data, "0.1.10", "en").map(notes => notes.version)).toEqual(["0.1.10", "0.1.9"]);
  });

  it("a build between releases never shows a newer one", () => {
    expect(historyFor(data, "0.1.9.5", "es").map(notes => notes.version)).toEqual(["0.1.9"]);
    expect(historyFor(data, "0.1.8", "es")).toEqual([]);
  });

  it("outside the app shows all of it", () => {
    expect(historyFor(data, "0.0.0", "es")).toHaveLength(2);
  });

  it("the shipped changelog starts at the app's version in both languages", () => {
    const shipped = JSON.parse(readFileSync(new URL("../public/changelog.json", import.meta.url), "utf8"));
    for (const locale of ["es", "en"]) {
      expect(historyFor(shipped, packageJson.version, locale)[0]?.version).toBe(packageJson.version);
    }
  });
});

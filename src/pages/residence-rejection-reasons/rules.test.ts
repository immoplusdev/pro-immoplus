import { describe, expect, it } from "vitest";
import { IN_USE_TOOLTIP, canToggleStatus, getDeleteState } from "./rules";

describe("motif système (AUTRE)", () => {
  it("n'est ni désactivable ni supprimable", () => {
    expect(canToggleStatus({ isSystem: true })).toBe(false);
    expect(getDeleteState({ isSystem: true, usageCount: 0 })).toEqual({
      kind: "hidden",
    });
  });
});

describe("suppression", () => {
  it("est bloquée pour un motif déjà utilisé, avec l'infobulle", () => {
    expect(getDeleteState({ isSystem: false, usageCount: 3 })).toEqual({
      kind: "in-use",
      tooltip: IN_USE_TOOLTIP,
    });
    expect(IN_USE_TOOLTIP).toBe("Déjà utilisé : désactivez-le plutôt");
  });

  it("est possible pour un motif jamais utilisé", () => {
    expect(getDeleteState({ isSystem: false, usageCount: 0 })).toEqual({
      kind: "deletable",
    });
    expect(canToggleStatus({ isSystem: false })).toBe(true);
  });
});

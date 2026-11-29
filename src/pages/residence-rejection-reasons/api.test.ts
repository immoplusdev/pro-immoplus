import { describe, expect, it } from "vitest";
import {
  ADMIN_ROLE_REQUIRED_MESSAGE,
  buildRejectPayload,
  canRejectResidence,
  buildReorderPayload,
  formatRejectionDate,
  getFormFieldErrors,
  getRejectErrorAction,
  getSelectableReasons,
  isCommentRequired,
  isRejectFormValid,
  moveRejectionReason,
  normalizeCodeInput,
  rejectResidenceUrl,
  toCreatePayload,
  toUpdatePayload,
} from "./api";
import type { RejectionReason } from "./types";

const reason = (overrides: Partial<RejectionReason>): RejectionReason => ({
  id: overrides.code ?? "id",
  code: "CODE",
  label: "Libellé",
  displayOrder: 1,
  isActive: true,
  isSystem: false,
  usageCount: 0,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
  ...overrides,
});

describe("règle AUTRE ⇒ commentaire obligatoire", () => {
  it("exige un commentaire dès que AUTRE est coché", () => {
    expect(isCommentRequired(["AUTRE"])).toBe(true);
    expect(isCommentRequired(["DOUBLON", "AUTRE"])).toBe(true);
  });

  it("laisse le commentaire facultatif sans AUTRE", () => {
    expect(isCommentRequired(["DOUBLON"])).toBe(false);
    expect(isCommentRequired([])).toBe(false);
    expect(isCommentRequired(undefined)).toBe(false);
  });

  it("bloque l'envoi avec AUTRE et un commentaire vide ou blanc", () => {
    expect(isRejectFormValid({ reasonCodes: ["AUTRE"] })).toBe(false);
    expect(isRejectFormValid({ reasonCodes: ["AUTRE"], comment: "   " })).toBe(
      false
    );
    expect(
      isRejectFormValid({ reasonCodes: ["AUTRE"], comment: "Photos floues" })
    ).toBe(true);
  });

  it("bloque l'envoi sans aucun motif", () => {
    expect(isRejectFormValid({})).toBe(false);
    expect(isRejectFormValid({ reasonCodes: [], comment: "Texte" })).toBe(
      false
    );
    expect(isRejectFormValid({ reasonCodes: ["DOUBLON"] })).toBe(true);
  });

  it("bloque au-delà de 20 motifs ou de 1000 caractères", () => {
    const codes = Array.from({ length: 21 }, (_, i) => `M_${i}`);
    expect(isRejectFormValid({ reasonCodes: codes })).toBe(false);
    expect(
      isRejectFormValid({ reasonCodes: ["DOUBLON"], comment: "a".repeat(1001) })
    ).toBe(false);
    expect(
      isRejectFormValid({ reasonCodes: ["DOUBLON"], comment: "a".repeat(1000) })
    ).toBe(true);
  });
});

describe("buildRejectPayload", () => {
  it("envoie les codes cochés et le commentaire nettoyé", () => {
    expect(
      buildRejectPayload({
        reasonCodes: ["DOUBLON", "AUTRE"],
        comment: "  À corriger \n",
      })
    ).toEqual({
      reasonCodes: ["DOUBLON", "AUTRE"],
      comment: "À corriger",
    });
  });

  it("omet le commentaire vide ou composé d'espaces", () => {
    expect(
      buildRejectPayload({ reasonCodes: ["DOUBLON"], comment: "   " })
    ).toEqual({ reasonCodes: ["DOUBLON"] });
    expect(buildRejectPayload({ reasonCodes: ["DOUBLON"] })).toEqual({
      reasonCodes: ["DOUBLON"],
    });
    expect(
      "comment" in buildRejectPayload({ reasonCodes: ["DOUBLON"], comment: "" })
    ).toBe(false);
  });

  it("dédoublonne les codes", () => {
    expect(
      buildRejectPayload({ reasonCodes: ["DOUBLON", "DOUBLON"] }).reasonCodes
    ).toEqual(["DOUBLON"]);
  });

  it("cible la route de rejet", () => {
    expect(rejectResidenceUrl("https://api", "r1")).toBe(
      "https://api/admin/residences/r1/reject"
    );
  });
});

describe("getSelectableReasons", () => {
  it("ne propose que les motifs actifs, dans l'ordre d'affichage", () => {
    const items = [
      reason({ code: "B", displayOrder: 3 }),
      reason({ code: "OFF", displayOrder: 1, isActive: false }),
      reason({ code: "A", displayOrder: 2 }),
    ];
    expect(getSelectableReasons(items).map((r) => r.code)).toEqual(["A", "B"]);
  });
});

describe("getRejectErrorAction", () => {
  it("désélectionne le motif inconnu ou désactivé (data.code)", () => {
    const error = {
      statusCode: 400,
      code: "REJECTION_REASON_UNKNOWN",
      message: "Motif inconnu",
      data: { code: "DOUBLON" },
    };
    expect(getRejectErrorAction(error)).toEqual({
      kind: "unknown-reason",
      message: "Motif inconnu",
      code: "DOUBLON",
    });
  });

  it("place l'erreur AUTRE sans commentaire sur le champ", () => {
    const error = {
      statusCode: 400,
      code: "REJECTION_COMMENT_REQUIRED",
      message: "Précisez",
    };
    expect(getRejectErrorAction(error)).toEqual({
      kind: "comment-required",
      message: "Précisez",
    });
  });

  it("recharge la liste quand le motif a été supprimé", () => {
    const error = {
      statusCode: 404,
      code: "REJECTION_REASON_NOT_FOUND",
      message: "Introuvable",
    };
    expect(getRejectErrorAction(error).kind).toBe("reload-reasons");
  });

  it("traduit le 403 de rôle", () => {
    const error = {
      statusCode: 403,
      code: "REJECTION_ADMIN_ROLE_REQUIRED",
      message: "Forbidden",
    };
    expect(getRejectErrorAction(error)).toEqual({
      kind: "message",
      message: ADMIN_ROLE_REQUIRED_MESSAGE,
    });
  });

  it("lit le code dans le corps axios brut si besoin", () => {
    const error = {
      message: "x",
      response: { data: { code: "REJECTION_COMMENT_REQUIRED" } },
    };
    expect(getRejectErrorAction(error).kind).toBe("comment-required");
  });
});

describe("gestion du catalogue", () => {
  it("normalise le code saisi", () => {
    expect(normalizeCodeInput("photos floues")).toBe("PHOTOS_FLOUES");
    expect(normalizeCodeInput(undefined)).toBe("");
  });

  it("construit le POST sans displayOrder par défaut", () => {
    expect(
      toCreatePayload({
        code: "pieces manquantes",
        label: "  Pièces manquantes ",
      })
    ).toEqual({
      code: "PIECES_MANQUANTES",
      label: "Pièces manquantes",
    });
    expect(toCreatePayload({ code: "X", label: "X", displayOrder: 3 })).toEqual(
      {
        code: "X",
        label: "X",
        displayOrder: 3,
      }
    );
  });

  it("n'envoie que le libellé au PATCH", () => {
    expect(
      toUpdatePayload({ code: "IGNORE", label: " Nouveau ", displayOrder: 2 })
    ).toEqual({ label: "Nouveau" });
  });

  it("met le 409 de code existant sous le champ code", () => {
    const error = {
      code: "REJECTION_REASON_CODE_ALREADY_EXISTS",
      message: "Code déjà utilisé",
    };
    expect(getFormFieldErrors(error)).toEqual([
      { name: "code", errors: ["Code déjà utilisé"] },
    ]);
    expect(getFormFieldErrors({ code: "OTHER" })).toBeUndefined();
  });

  it("envoie tous les ids, inactifs compris, dans le nouvel ordre", () => {
    const items = [
      reason({ id: "a", code: "A", displayOrder: 1 }),
      reason({ id: "b", code: "B", displayOrder: 2, isActive: false }),
      reason({ id: "c", code: "C", displayOrder: 3 }),
    ];
    const moved = moveRejectionReason(items, "c", "a");
    expect(moved.map((r) => [r.id, r.displayOrder])).toEqual([
      ["c", 1],
      ["a", 2],
      ["b", 3],
    ]);
    expect(buildReorderPayload(moved)).toEqual({ ids: ["c", "a", "b"] });
  });

  it("ne bouge rien pour un id inconnu", () => {
    const items = [reason({ id: "a" })];
    expect(moveRejectionReason(items, "a", "zzz")).toBe(items);
  });
});

describe("formatRejectionDate", () => {
  it("formate en français (TZ=UTC)", () => {
    expect(formatRejectionDate("2026-11-29T14:05:00.000Z")).toBe(
      "29/11/2026 à 14:05"
    );
  });

  it("renvoie la valeur brute si illisible", () => {
    expect(formatRejectionDate("pas une date")).toBe("pas une date");
  });
});

describe("canRejectResidence", () => {
  it("masque « Rejeter » pour une résidence déjà rejetée", () => {
    expect(canRejectResidence("rejete")).toBe(false);
    expect(canRejectResidence("en_attente_validation")).toBe(true);
    expect(canRejectResidence("valide")).toBe(true);
  });
});

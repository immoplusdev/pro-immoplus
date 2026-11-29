import { beforeEach, describe, expect, it, vi } from "vitest";

const { get, put } = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("@/lib/providers/utils/axios", () => ({ axiosInstance: { get, put } }));
vi.mock("@/configs/app.config", () => ({ API_URL: "https://api.test" }));

import {
  getBadgeTagProps,
  getConfirmContent,
  getProDashboardBadges,
  getPublishErrorAction,
  isRemoveDisabled,
  publishProDashboardBadge,
  replaceBadgeRow,
} from "./useProDashboardBadges";
import {
  INVALID_BADGE_FALLBACK_MESSAGE,
  PUBLISH_WARNING,
  REPUBLISH_WARNING,
  type ProDashboardBadgeConfig,
} from "@/types/pro-dashboard-badges.types";

const ROWS: ProDashboardBadgeConfig[] = [
  { serviceKey: "real_estate", badge: null, version: 0 },
  { serviceKey: "residences", badge: "NEW", version: 3 },
  { serviceKey: "transactions", badge: "UPDATE", version: 2 },
];

beforeEach(() => {
  get.mockReset();
  put.mockReset();
});

describe("getBadgeTagProps (rendu des tags)", () => {
  it("NEW : fond #1D4ED8, texte blanc", () => {
    expect(getBadgeTagProps("NEW")).toEqual({
      label: "NEW",
      color: "#1D4ED8",
      style: { color: "#FFFFFF", borderColor: "#1D4ED8" },
    });
  });

  it("UPDATE : fond #B45309, texte blanc", () => {
    expect(getBadgeTagProps("UPDATE")).toEqual({
      label: "UPDATE",
      color: "#B45309",
      style: { color: "#FFFFFF", borderColor: "#B45309" },
    });
  });

  it("null : pas de tag (« Aucun »)", () => {
    expect(getBadgeTagProps(null)).toBeNull();
  });

  it("utilise la couleur personnalisée et adapte le contraste du texte", () => {
    expect(getBadgeTagProps("NEW", "#F5E7A0")).toEqual({
      label: "NEW",
      color: "#F5E7A0",
      style: { color: "#000000", borderColor: "#F5E7A0" },
    });
  });
});

describe("isRemoveDisabled", () => {
  it("désactive « Retirer » sans badge actif", () => {
    expect(isRemoveDisabled({ badge: null })).toBe(true);
  });

  it("l'active avec NEW ou UPDATE", () => {
    expect(isRemoveDisabled({ badge: "NEW" })).toBe(false);
    expect(isRemoveDisabled({ badge: "UPDATE" })).toBe(false);
  });
});

describe("getConfirmContent", () => {
  it("publication d'une nouvelle valeur : avertissement général seul", () => {
    expect(getConfirmContent(ROWS[0], "NEW").lines).toEqual([PUBLISH_WARNING]);
  });

  it("republication de la valeur active : le dit explicitement", () => {
    const content = getConfirmContent(ROWS[1], "NEW");
    expect(content.title).toContain("Republier");
    expect(content.lines).toEqual([REPUBLISH_WARNING, PUBLISH_WARNING]);
  });
});

describe("replaceBadgeRow (mise à jour de la ligne après un PUT)", () => {
  it("remplace uniquement la ligne du service par la réponse", () => {
    const updated: ProDashboardBadgeConfig = { serviceKey: "residences", badge: "NEW", version: 4 };
    const next = replaceBadgeRow(ROWS, updated);
    expect(next).toEqual([ROWS[0], updated, ROWS[2]]);
    expect(next?.[0]).toBe(ROWS[0]);
    expect(next?.[2]).toBe(ROWS[2]);
  });

  it("laisse un cache vide tel quel", () => {
    expect(replaceBadgeRow(undefined, ROWS[0])).toBeUndefined();
  });
});

describe("module API", () => {
  it("getProDashboardBadges déballe `data`", async () => {
    get.mockResolvedValue({ data: { data: ROWS } });
    await expect(getProDashboardBadges()).resolves.toEqual(ROWS);
    expect(get).toHaveBeenCalledWith("https://api.test/admin/pro-dashboard-badges", { signal: undefined });
  });

  it("publishProDashboardBadge envoie { badge } et déballe `data`", async () => {
    const updated = { serviceKey: "residences", badge: "NEW", version: 4 };
    put.mockResolvedValue({ data: { data: updated } });
    await expect(publishProDashboardBadge("residences", "NEW")).resolves.toEqual(updated);
    expect(put).toHaveBeenCalledWith("https://api.test/admin/pro-dashboard-badges/residences", { badge: "NEW" });
  });

  it("publishProDashboardBadge envoie bien { badge: null } pour retirer", async () => {
    put.mockResolvedValue({ data: { data: { serviceKey: "residences", badge: null, version: 5 } } });
    await publishProDashboardBadge("residences", null);
    expect(put).toHaveBeenCalledWith(expect.any(String), { badge: null });
  });

  it("envoie et vérifie une couleur personnalisée", async () => {
    const updated = { serviceKey: "residences", badge: "NEW", badgeBackgroundColor: "#123456", version: 4 };
    put.mockResolvedValue({ data: { data: updated } });
    await expect(publishProDashboardBadge("residences", "NEW", "#123456")).resolves.toEqual(updated);
    expect(put).toHaveBeenCalledWith("https://api.test/admin/pro-dashboard-badges/residences", {
      badge: "NEW",
      badgeBackgroundColor: "#123456",
    });
  });

  it("rejette une réponse sans enveloppe", async () => {
    get.mockResolvedValue({ data: ROWS });
    await expect(getProDashboardBadges()).rejects.toThrow();
  });
});

describe("getPublishErrorAction", () => {
  it("400 : message du serveur, sinon message par défaut", () => {
    expect(getPublishErrorAction({ statusCode: 400, message: "Service du tableau de bord inconnu." })).toEqual({
      kind: "invalid",
      message: "Service du tableau de bord inconnu.",
    });
    expect(getPublishErrorAction({ statusCode: 400, message: "" })).toEqual({
      kind: "invalid",
      message: INVALID_BADGE_FALLBACK_MESSAGE,
    });
  });

  it("401 et 403 : laissés aux mécanismes globaux", () => {
    expect(getPublishErrorAction({ statusCode: 401 }).kind).toBe("unauthenticated");
    expect(getPublishErrorAction({ statusCode: 403 }).kind).toBe("forbidden");
  });

  it("autres erreurs : réessayables", () => {
    expect(getPublishErrorAction({ statusCode: 500 }).kind).toBe("retryable");
    expect(getPublishErrorAction(new Error("Network Error")).kind).toBe("retryable");
  });
});

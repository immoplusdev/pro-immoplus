import { beforeEach, describe, expect, it, vi } from "vitest";
import dayjs from "dayjs";

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/providers/utils/axios", () => ({ axiosInstance: { get, post } }));
vi.mock("@/configs/app.config", () => ({ API_URL: "https://api.test" }));

import {
  abidjanToday,
  addRange,
  datesBetween,
  formatRange,
  formatUpdatedMessage,
  getApiMessage,
  getMonthGrid,
  getNightStatus,
  getNightVisualKind,
  getSkipReasonLabel,
  getUpdateErrorKind,
  groupIntoRanges,
  groupSkipped,
  indexNights,
  isFutureInstant,
  isNightSelectable,
  pruneSelection,
  shiftMonth,
  toggleNight,
  wallClockToUtcIso,
} from "./calendar.helpers";
import { getResidenceNightlyPrices, getResidenceNights, updateResidenceNights } from "./use-residence-calendar";
import { MAX_NIGHTS_PER_REQUEST, type ResidenceNight } from "./calendar.types";

const night = (nightDate: string, status: ResidenceNight["status"], source: ResidenceNight["source"] = "HOST_APP"): ResidenceNight => ({
  nightDate,
  status,
  source,
  confirmationExpiresAt: null,
  reservationId: status === "OCCUPIED" ? "resa-1" : null,
  version: 1,
});

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});

describe("dates civiles", () => {
  it("aujourd'hui = date UTC (Abidjan), pas la date locale du navigateur", () => {
    expect(abidjanToday(new Date("2026-12-05T23:30:00.000Z"))).toBe("2026-12-05");
    expect(abidjanToday(new Date("2026-12-06T00:10:00.000Z"))).toBe("2026-12-06");
  });

  it("grille de décembre 2026 : 6 semaines du lundi 30 nov. au dimanche 10 janv.", () => {
    const grid = getMonthGrid("2026-12");
    expect(grid.from).toBe("2026-11-30");
    expect(grid.to).toBe("2027-01-10");
    expect(grid.days).toHaveLength(42);
  });

  it("grille d'un mois commençant un lundi (mars 2027)", () => {
    expect(getMonthGrid("2027-03").from).toBe("2027-03-01");
  });

  it("navigation entre les mois, passage d'année inclus", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
  });

  it("datesBetween est inclusif et indépendant de l'ordre", () => {
    expect(datesBetween("2026-12-12", "2026-12-10")).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  });
});

describe("mapping des statuts", () => {
  it("une nuit absente vaut NON_CONFIRMED", () => {
    expect(getNightStatus(undefined)).toBe("NON_CONFIRMED");
    expect(getNightVisualKind(undefined)).toBe("NON_CONFIRMED");
  });

  it("distingue le blocage admin du blocage pro", () => {
    expect(getNightVisualKind(night("2026-12-10", "BLOCKED", "ADMIN"))).toBe("BLOCKED_ADMIN");
    expect(getNightVisualKind(night("2026-12-10", "BLOCKED", "HOST_APP"))).toBe("BLOCKED_HOST");
    expect(getNightVisualKind(night("2026-12-10", "BLOCKED", "ICAL"))).toBe("BLOCKED_HOST");
    expect(getNightVisualKind(night("2026-12-10", "CONFIRMED"))).toBe("CONFIRMED");
    expect(getNightVisualKind(night("2026-12-10", "OCCUPIED", "RESERVATION"))).toBe("OCCUPIED");
  });

  it("nuits passées et réservées non sélectionnables", () => {
    const today = "2026-12-05";
    expect(isNightSelectable("2026-12-04", today, undefined)).toBe(false);
    expect(isNightSelectable("2026-12-05", today, undefined)).toBe(true);
    expect(isNightSelectable("2026-12-06", today, night("2026-12-06", "OCCUPIED"))).toBe(false);
    expect(isNightSelectable("2026-12-06", today, night("2026-12-06", "BLOCKED", "ADMIN"))).toBe(true);
  });
});

describe("sélection", () => {
  it("clic : ajoute puis retire une nuit", () => {
    const added = toggleNight(["2026-12-12"], "2026-12-10");
    expect(added).toEqual({ selection: ["2026-12-10", "2026-12-12"], overflow: false });
    expect(toggleNight(added.selection, "2026-12-12").selection).toEqual(["2026-12-10"]);
  });

  it("shift+clic : ajoute la plage en sautant les nuits non sélectionnables, sans perdre les autres plages", () => {
    const occupied = new Set(["2026-12-11"]);
    const result = addRange(["2026-12-01"], "2026-12-10", "2026-12-13", (d) => !occupied.has(d));
    expect(result.selection).toEqual(["2026-12-01", "2026-12-10", "2026-12-12", "2026-12-13"]);
  });

  it(`plafonne la sélection à ${MAX_NIGHTS_PER_REQUEST} nuits`, () => {
    const full = datesBetween("2027-01-01", "2028-01-01").slice(0, MAX_NIGHTS_PER_REQUEST);
    expect(full).toHaveLength(MAX_NIGHTS_PER_REQUEST);
    expect(toggleNight(full, "2028-06-01")).toEqual({ selection: full, overflow: true });
    const tooLong = addRange([], "2027-01-01", "2028-01-05", () => true);
    expect(tooLong).toEqual({ selection: [], overflow: true });
  });

  it("après rechargement, retire les nuits devenues réservées", () => {
    const nights = indexNights([night("2026-12-11", "OCCUPIED")]);
    expect(pruneSelection(["2026-12-10", "2026-12-11"], "2026-12-05", nights)).toEqual(["2026-12-10"]);
  });
});

describe("regroupement en plages", () => {
  it("regroupe les nuits consécutives, quel que soit l'ordre", () => {
    expect(groupIntoRanges(["2026-12-12", "2026-12-10", "2026-12-11", "2026-12-20"])).toEqual([
      { from: "2026-12-10", to: "2026-12-12", count: 3 },
      { from: "2026-12-20", to: "2026-12-20", count: 1 },
    ]);
  });

  it("une plage traverse les fins de mois et d'année", () => {
    expect(groupIntoRanges(["2026-12-31", "2027-01-01"])).toEqual([{ from: "2026-12-31", to: "2027-01-01", count: 2 }]);
  });

  it("libellés", () => {
    expect(formatRange({ from: "2026-12-10", to: "2026-12-12", count: 3 })).toBe("10 → 12 déc. 2026 (3 nuits)");
    expect(formatRange({ from: "2026-12-10", to: "2026-12-10", count: 1 })).toBe("10 déc. 2026 (1 nuit)");
    expect(formatRange({ from: "2026-11-30", to: "2026-12-02", count: 3 })).toBe("30 nov. → 2 déc. 2026 (3 nuits)");
    expect(formatRange({ from: "2026-12-31", to: "2027-01-01", count: 2 })).toBe("31 déc. 2026 → 1 janv. 2027 (2 nuits)");
  });

  it("message de succès", () => {
    expect(formatUpdatedMessage(1)).toBe("1 nuit mise à jour");
    expect(formatUpdatedMessage(3)).toBe("3 nuits mises à jour");
    expect(formatUpdatedMessage(0)).toBe("0 nuit mise à jour");
  });
});

describe("motifs des nuits ignorées", () => {
  it("traduit chaque motif en français", () => {
    expect(getSkipReasonLabel("OCCUPIED")).toBe("réservée (réservation payée)");
    expect(getSkipReasonLabel("ADMIN_BLOCK")).toBe("bloquée par l'admin");
    expect(getSkipReasonLabel("NOT_BLOCKED")).toBe("n'était pas bloquée");
    expect(getSkipReasonLabel("UNCHANGED")).toBe("déjà dans cet état");
    expect(getSkipReasonLabel("STALE")).toBe("information plus récente déjà enregistrée");
    expect(getSkipReasonLabel("INCONNU")).toBe("INCONNU");
  });

  it("regroupe par motif puis par plages", () => {
    expect(
      groupSkipped([
        { nightDate: "2026-12-11", reason: "OCCUPIED" },
        { nightDate: "2026-12-12", reason: "UNCHANGED" },
        { nightDate: "2026-12-10", reason: "OCCUPIED" },
      ]),
    ).toEqual([
      { reason: "OCCUPIED", label: "réservée (réservation payée)", ranges: [{ from: "2026-12-10", to: "2026-12-11", count: 2 }] },
      { reason: "UNCHANGED", label: "déjà dans cet état", ranges: [{ from: "2026-12-12", to: "2026-12-12", count: 1 }] },
    ]);
  });
});

describe("expiration de la confirmation", () => {
  it("l'heure saisie est une heure d'Abidjan, envoyée en ISO UTC", () => {
    expect(wallClockToUtcIso(dayjs("2026-12-12T12:00:00"))).toBe("2026-12-12T12:00:00.000Z");
  });

  it("doit être dans le futur", () => {
    const now = new Date("2026-12-05T10:00:00.000Z");
    expect(isFutureInstant(dayjs("2026-12-05T09:55:00"), now)).toBe(false);
    expect(isFutureInstant(dayjs("2026-12-05T10:05:00"), now)).toBe(true);
  });
});

describe("erreurs du POST", () => {
  const httpError = (statusCode: number, body: Record<string, unknown>) => ({
    statusCode,
    message: body.message,
    code: body.code,
    data: body.data,
    response: { status: statusCode, data: body },
  });

  it("classe les erreurs", () => {
    expect(getUpdateErrorKind(httpError(409, { code: "AVAILABILITY_VERSION_CONFLICT" }))).toBe("version-conflict");
    expect(getUpdateErrorKind(httpError(409, { code: "IDEMPOTENCY_KEY_REUSED" }))).toBe("key-reused");
    expect(getUpdateErrorKind(httpError(404, { code: "RESIDENCE_NOT_FOUND" }))).toBe("not-found");
    expect(getUpdateErrorKind(httpError(400, { code: "VALIDATION_ERROR" }))).toBe("validation");
    expect(getUpdateErrorKind(httpError(400, { message: ["reason should not be empty"] }))).toBe("validation");
    expect(getUpdateErrorKind(new Error("Network Error"))).toBe("other");
  });

  it("message de validation : message + détail métier, ou messages class-validator", () => {
    expect(
      getApiMessage(
        httpError(400, {
          message: "Les données de disponibilité sont invalides.",
          code: "VALIDATION_ERROR",
          data: { detail: "confirmationExpiresAt doit être un horodatage ISO-8601 futur" },
        }),
      ),
    ).toBe("Les données de disponibilité sont invalides. (confirmationExpiresAt doit être un horodatage ISO-8601 futur)");
    expect(getApiMessage(httpError(400, { message: ["reason should not be empty", "nights must be an array"] }))).toBe(
      "reason should not be empty, nights must be an array",
    );
  });
});

describe("API", () => {
  it("GET nights : route admin, plage du mois, nuits déballées", async () => {
    get.mockResolvedValue({
      data: { data: { residenceId: "r1", timezone: "Africa/Abidjan", availabilityVersion: 41, nights: [night("2026-12-10", "BLOCKED", "ADMIN")] } },
    });
    const res = await getResidenceNights("r1", "2026-11-30", "2027-01-10");
    expect(get).toHaveBeenCalledWith("https://api.test/admin/availability/residences/r1/nights", {
      params: { from: "2026-11-30", to: "2027-01-10" },
      signal: undefined,
    });
    expect(res.availabilityVersion).toBe(41);
    expect(res.nights).toHaveLength(1);
  });

  it("GET prix : nightlyPrices de occupied-dates", async () => {
    get.mockResolvedValue({ data: { data: { dates: [], nightlyPrices: [{ date: "2026-12-11", price: 45000, weekend: true }] } } });
    const prices = await getResidenceNightlyPrices("r1", "2026-11-30", "2027-01-11");
    expect(get.mock.calls[0][0]).toBe("https://api.test/reservations/data/residence/occupied-dates/r1");
    expect(prices).toEqual([{ date: "2026-12-11", price: 45000, weekend: true }]);
  });

  it("POST nights : body + Idempotency-Key, `updated` est un nombre", async () => {
    post.mockResolvedValue({
      data: { data: { residenceId: "r1", updated: 2, skipped: [{ nightDate: "2026-12-11", reason: "OCCUPIED" }], availabilityVersion: 42 } },
    });
    const body = { action: "BLOCK" as const, nights: ["2026-12-10", "2026-12-11"], reason: "Demande du pro", availabilityVersion: 41 };
    const res = await updateResidenceNights("r1", body, "key-1");
    expect(post).toHaveBeenCalledWith("https://api.test/admin/availability/residences/r1/nights", body, { idempotencyKey: "key-1" });
    expect(res).toEqual({ residenceId: "r1", updated: 2, skipped: [{ nightDate: "2026-12-11", reason: "OCCUPIED" }], availabilityVersion: 42 });
  });
});

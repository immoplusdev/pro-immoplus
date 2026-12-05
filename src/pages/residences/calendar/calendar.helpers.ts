import dayjs, { type Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import { getApiErrorCode } from "@/lib/helpers/idempotency.helper";
import { getErrorBody, getErrorStatus } from "@/lib/helpers/api-response.helper";
import {
  MAX_NIGHTS_PER_REQUEST,
  SKIP_REASON_LABELS,
  type CivilDate,
  type NightSkipReason,
  type NightStatus,
  type NightVisualKind,
  type ResidenceNight,
  type SkippedNight,
} from "./calendar.types";

dayjs.extend(utc);

/*
 * Dates civiles : Africa/Abidjan = UTC+0 sans heure d'été. On calcule tout en UTC avec dayjs
 * pour qu'aucune date ne bascule selon le fuseau du navigateur.
 */

const CIVIL_FORMAT = "YYYY-MM-DD";
const CIVIL_RE = /^\d{4}-\d{2}-\d{2}$/;

const civil = (date: CivilDate): Dayjs => dayjs.utc(date);

export const isCivilDate = (value: unknown): value is CivilDate =>
  typeof value === "string" && CIVIL_RE.test(value) && civil(value).format(CIVIL_FORMAT) === value;

export const addDays = (date: CivilDate, days: number): CivilDate => civil(date).add(days, "day").format(CIVIL_FORMAT);

/** Nuit du jour à Abidjan : c'est la première nuit modifiable. */
export const abidjanToday = (now: Date = new Date()): CivilDate => dayjs.utc(now).format(CIVIL_FORMAT);

/** Mois affiché, au format YYYY-MM. */
export type CalendarMonth = string;

export const monthOf = (date: CivilDate): CalendarMonth => date.slice(0, 7);

export const shiftMonth = (month: CalendarMonth, delta: number): CalendarMonth =>
  dayjs.utc(`${month}-01`).add(delta, "month").format("YYYY-MM");

/**
 * Grille du mois : 6 semaines complètes, du lundi au dimanche (42 nuits, sous la limite de
 * 92 jours de l'API). Les jours visibles des mois voisins sont donc chargés avec le mois.
 */
export const getMonthGrid = (month: CalendarMonth): { from: CivilDate; to: CivilDate; days: CivilDate[] } => {
  const first = dayjs.utc(`${month}-01`);
  const mondayOffset = (first.day() + 6) % 7;
  const from = first.subtract(mondayOffset, "day").format(CIVIL_FORMAT);
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return { from, to: days[days.length - 1], days };
};

/** Toutes les nuits de `a` à `b` inclus, quel que soit l'ordre des bornes. */
export const datesBetween = (a: CivilDate, b: CivilDate): CivilDate[] => {
  const [start, end] = a <= b ? [a, b] : [b, a];
  const out: CivilDate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
};

// ---------------------------------------------------------------------------
// État des nuits
// ---------------------------------------------------------------------------

export type NightsByDate = Map<CivilDate, ResidenceNight>;

export const indexNights = (nights: ResidenceNight[] | undefined): NightsByDate =>
  new Map((nights ?? []).map((n) => [n.nightDate, n]));

/** Une nuit absente de la réponse vaut NON_CONFIRMED. */
export const getNightStatus = (night: ResidenceNight | undefined): NightStatus => night?.status ?? "NON_CONFIRMED";

export const getNightVisualKind = (night: ResidenceNight | undefined): NightVisualKind => {
  const status = getNightStatus(night);
  if (status === "BLOCKED") return night?.source === "ADMIN" ? "BLOCKED_ADMIN" : "BLOCKED_HOST";
  return status;
};

/** Pas de nuit passée ni réservée dans la sélection. */
export const isNightSelectable = (date: CivilDate, today: CivilDate, night: ResidenceNight | undefined): boolean =>
  date >= today && getNightStatus(night) !== "OCCUPIED";

// ---------------------------------------------------------------------------
// Sélection (liste triée, sans doublon)
// ---------------------------------------------------------------------------

export type SelectionChange = { selection: CivilDate[]; overflow: boolean };

const normalize = (dates: Iterable<CivilDate>): CivilDate[] => [...new Set(dates)].sort();

/** Clic simple : ajoute ou retire la nuit. Refuse l'ajout au-delà de 366 nuits. */
export const toggleNight = (selection: CivilDate[], date: CivilDate): SelectionChange => {
  if (selection.includes(date)) return { selection: selection.filter((d) => d !== date), overflow: false };
  if (selection.length >= MAX_NIGHTS_PER_REQUEST) return { selection, overflow: true };
  return { selection: normalize([...selection, date]), overflow: false };
};

/**
 * Shift+clic : ajoute la plage entre l'ancre et la nuit cliquée (les nuits non sélectionnables
 * sont sautées). La plage est refusée en bloc si elle ferait dépasser 366 nuits.
 */
export const addRange = (
  selection: CivilDate[],
  anchor: CivilDate,
  date: CivilDate,
  isSelectable: (d: CivilDate) => boolean,
): SelectionChange => {
  const next = normalize([...selection, ...datesBetween(anchor, date).filter(isSelectable)]);
  if (next.length > MAX_NIGHTS_PER_REQUEST) return { selection, overflow: true };
  return { selection: next, overflow: false };
};

/** Après un rechargement : retire les nuits devenues réservées ou passées. */
export const pruneSelection = (selection: CivilDate[], today: CivilDate, nights: NightsByDate): CivilDate[] => {
  const next = selection.filter((d) => isNightSelectable(d, today, nights.get(d)));
  return next.length === selection.length ? selection : next;
};

// ---------------------------------------------------------------------------
// Regroupement en plages et libellés
// ---------------------------------------------------------------------------

export interface NightRange {
  from: CivilDate;
  to: CivilDate;
  count: number;
}

/** Regroupe des nuits (dans n'importe quel ordre) en plages de nuits consécutives. */
export const groupIntoRanges = (dates: CivilDate[]): NightRange[] => {
  const ranges: NightRange[] = [];
  for (const date of normalize(dates)) {
    const last = ranges[ranges.length - 1];
    if (last && addDays(last.to, 1) === date) {
      last.to = date;
      last.count += 1;
    } else {
      ranges.push({ from: date, to: date, count: 1 });
    }
  }
  return ranges;
};

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const MONTHS_LONG = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

const parts = (date: CivilDate) => {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
};

/** « 10 déc. 2026 » */
export const formatNight = (date: CivilDate): string => {
  const { y, m, d } = parts(date);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
};

/** « décembre 2026 » */
export const formatMonth = (month: CalendarMonth): string => {
  const { y, m } = parts(`${month}-01`);
  return `${MONTHS_LONG[m - 1]} ${y}`;
};

export const pluralNights = (count: number): string => `${count} nuit${count > 1 ? "s" : ""}`;

/** « 10 → 12 déc. 2026 (3 nuits) », « 30 nov. → 2 déc. 2026 », « 10 déc. 2026 (1 nuit) ». */
export const formatRange = ({ from, to, count }: NightRange): string => {
  const a = parts(from);
  const b = parts(to);
  let label: string;
  if (from === to) label = formatNight(from);
  else if (a.y !== b.y) label = `${formatNight(from)} → ${formatNight(to)}`;
  else if (a.m !== b.m) label = `${a.d} ${MONTHS_SHORT[a.m - 1]} → ${formatNight(to)}`;
  else label = `${a.d} → ${formatNight(to)}`;
  return `${label} (${pluralNights(count)})`;
};

export const formatUpdatedMessage = (updated: number): string =>
  `${updated} nuit${updated > 1 ? "s" : ""} mise${updated > 1 ? "s" : ""} à jour`;

export const getSkipReasonLabel = (reason: string): string =>
  SKIP_REASON_LABELS[reason as NightSkipReason] ?? reason;

/** Nuits ignorées regroupées par motif puis par plages, pour l'Alert de résultat. */
export const groupSkipped = (skipped: SkippedNight[]): { reason: string; label: string; ranges: NightRange[] }[] => {
  const byReason = new Map<string, CivilDate[]>();
  for (const { nightDate, reason } of skipped) {
    byReason.set(reason, [...(byReason.get(reason) ?? []), nightDate]);
  }
  return [...byReason].map(([reason, dates]) => ({
    reason,
    label: getSkipReasonLabel(reason),
    ranges: groupIntoRanges(dates),
  }));
};

// ---------------------------------------------------------------------------
// Instants (confirmation, expiration)
// ---------------------------------------------------------------------------

/**
 * La date-heure saisie est lue comme une heure d'Abidjan (UTC+0), quel que soit le fuseau du
 * navigateur : on reprend les chiffres affichés tels quels et on les envoie en ISO UTC.
 */
export const wallClockToUtcIso = (value: Dayjs): string =>
  dayjs.utc(value.format("YYYY-MM-DDTHH:mm:00")).toISOString();

/** Instant ISO affiché en heure d'Abidjan : « 12/12/2026 à 12:00 ». */
export const formatInstantAbidjan = (iso: string): string => dayjs.utc(iso).format("DD/MM/YYYY [à] HH:mm");

export const isFutureInstant = (value: Dayjs, now: Date = new Date()): boolean =>
  dayjs.utc(wallClockToUtcIso(value)).isAfter(dayjs.utc(now));

// ---------------------------------------------------------------------------
// Erreurs du POST
// ---------------------------------------------------------------------------

export type UpdateErrorKind = "version-conflict" | "key-reused" | "not-found" | "validation" | "forbidden" | "other";

export const getUpdateErrorKind = (error: unknown): UpdateErrorKind => {
  const code = getApiErrorCode(error);
  if (code === "AVAILABILITY_VERSION_CONFLICT") return "version-conflict";
  if (code === "IDEMPOTENCY_KEY_REUSED") return "key-reused";
  const status = getErrorStatus(error);
  if (code === "RESIDENCE_NOT_FOUND" || status === 404) return "not-found";
  if (status === 400) return "validation";
  if (status === 403) return "forbidden";
  return "other";
};

/**
 * Message renvoyé par l'API. Pour un 400 métier (`VALIDATION_ERROR`), le message est générique
 * et la raison précise est dans `data.detail` : on affiche les deux.
 */
export const getApiMessage = (error: unknown): string | undefined => {
  const body = getErrorBody(error);
  const raw = body?.message ?? (error as { message?: unknown } | undefined)?.message;
  const message = Array.isArray(raw) ? raw.join(", ") : typeof raw === "string" && raw ? raw : undefined;
  const data = body?.data ?? (error as { data?: unknown } | undefined)?.data;
  const detail =
    data && typeof data === "object" && typeof (data as { detail?: unknown }).detail === "string"
      ? (data as { detail: string }).detail
      : undefined;
  if (message && detail) return `${message} (${detail})`;
  return message ?? detail;
};

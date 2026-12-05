/**
 * Calendrier admin d'une résidence (disponibilités V2).
 * Contrat : `api-immoplus-v2` — `availability-admin.controller.ts` et `dto/availability.dto.ts`.
 * Toutes les dates de nuit sont des dates civiles YYYY-MM-DD du fuseau Africa/Abidjan (UTC+0).
 */

export type NightStatus = "NON_CONFIRMED" | "CONFIRMED" | "BLOCKED" | "OCCUPIED";

export type AvailabilitySource = "HOST_APP" | "ADMIN" | "DESK" | "WHATSAPP" | "ICAL" | "RESERVATION" | "SYSTEM";

export type NightAction = "BLOCK" | "UNBLOCK" | "CONFIRM";

/** `NOT_OCCUPIED_BY_RESERVATION` existe côté back mais ne concerne pas les actions admin. */
export type NightSkipReason = "OCCUPIED" | "ADMIN_BLOCK" | "STALE" | "NOT_BLOCKED" | "UNCHANGED";

/** Date civile YYYY-MM-DD. */
export type CivilDate = string;

export interface ResidenceNight {
  nightDate: CivilDate;
  status: NightStatus;
  source: AvailabilitySource | null;
  confirmationExpiresAt: string | null;
  reservationId: string | null;
  version: number;
}

/** GET /admin/availability/residences/:residenceId/nights — `data`. */
export interface ResidenceNightsResponse {
  residenceId: string;
  timezone: string;
  availabilityVersion: number;
  nights: ResidenceNight[];
}

/** POST /admin/availability/residences/:residenceId/nights — body. */
export interface UpdateResidenceNightsBody {
  action: NightAction;
  nights: CivilDate[];
  reason: string;
  availabilityVersion: number;
  /** Obligatoire pour CONFIRM : instant ISO-8601 UTC, dans le futur. */
  confirmationExpiresAt?: string;
}

export interface SkippedNight {
  nightDate: CivilDate;
  reason: NightSkipReason | string;
}

/** POST /admin/availability/residences/:residenceId/nights — `data`. */
export interface UpdateResidenceNightsResult {
  residenceId: string;
  /** Nombre de nuits modifiées (pas une liste). */
  updated: number;
  skipped: SkippedNight[];
  availabilityVersion: number;
}

/** GET /reservations/data/residence/occupied-dates/:id — élément de `data.nightlyPrices`. */
export interface NightlyPrice {
  date: CivilDate;
  /** XOF, avant réduction. */
  price: number;
  weekend: boolean;
}

/** Limite du back (`ArrayMaxSize(366)`) : la sélection est plafonnée à cette valeur. */
export const MAX_NIGHTS_PER_REQUEST = 366;
/** Limite du back (`MaxLength(500)`). */
export const MAX_REASON_LENGTH = 500;

export const NIGHT_STATUS_LABELS: Record<NightStatus, string> = {
  NON_CONFIRMED: "Non confirmée",
  CONFIRMED: "Confirmée",
  BLOCKED: "Bloquée",
  OCCUPIED: "Réservée",
};

export const AVAILABILITY_SOURCE_LABELS: Record<AvailabilitySource, string> = {
  HOST_APP: "Application du pro",
  ADMIN: "Admin (backoffice)",
  DESK: "Desk",
  WHATSAPP: "WhatsApp",
  ICAL: "Synchronisation iCal",
  RESERVATION: "Réservation payée",
  SYSTEM: "Système",
};

export const NIGHT_ACTION_LABELS: Record<NightAction, string> = {
  BLOCK: "Bloquer",
  UNBLOCK: "Débloquer",
  CONFIRM: "Confirmer",
};

export const SKIP_REASON_LABELS: Record<NightSkipReason, string> = {
  OCCUPIED: "réservée (réservation payée)",
  ADMIN_BLOCK: "bloquée par l'admin",
  NOT_BLOCKED: "n'était pas bloquée",
  UNCHANGED: "déjà dans cet état",
  STALE: "information plus récente déjà enregistrée",
};

export const ADMIN_BLOCK_WARNING = "Un blocage admin ne pourra pas être levé par le pro depuis son application.";
export const VERSION_CONFLICT_MESSAGE = "Le calendrier a été modifié entre-temps, il a été rechargé.";

/** Apparence d'une cellule : le blocage admin est distingué du blocage fait par le pro. */
export type NightVisualKind = "NON_CONFIRMED" | "CONFIRMED" | "BLOCKED_HOST" | "BLOCKED_ADMIN" | "OCCUPIED";

export const NIGHT_VISUALS: Record<NightVisualKind, { label: string; background: string; border: string; color: string }> = {
  NON_CONFIRMED: { label: "Non confirmée", background: "#F5F5F4", border: "#E5E3DC", color: "#5F5E5A" },
  CONFIRMED: { label: "Confirmée", background: "#E3F4EA", border: "#8FD1AC", color: "#12793A" },
  BLOCKED_HOST: { label: "Bloquée par le pro", background: "#FDECEC", border: "#F0A8A8", color: "#C13838" },
  BLOCKED_ADMIN: { label: "Bloquée par l'admin", background: "#F8D3D3", border: "#C13838", color: "#9B1C1C" },
  OCCUPIED: { label: "Réservée", background: "#E4ECFD", border: "#9DB1F2", color: "#1F37B5" },
};

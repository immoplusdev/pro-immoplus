/**
 * Badges du tableau de bord de l'application pro (GET/PUT /admin/pro-dashboard-badges).
 * Contrat vérifié dans `../api-immoplus-v2/src/infrastructure/features/pro-dashboard-badges`.
 * Ce fichier est la seule source des libellés et des couleurs du module.
 */

export type ProDashboardServiceKey =
  | "real_estate"
  | "residences"
  | "transactions"
  | "scanner"
  | "statistics"
  | "support"
  | "boost";

export type ProDashboardBadge = "NEW" | "UPDATE" | null;

export type ActiveProDashboardBadge = Exclude<ProDashboardBadge, null>;

export interface ProDashboardBadgeConfig {
  serviceKey: ProDashboardServiceKey;
  badge: ProDashboardBadge;
  /** Couleur personnalisée renvoyée par l'API lorsque le badge est actif. */
  badgeBackgroundColor?: string | null;
  badgeTextColor?: string | null;
  version: number;
}

/** Ordre renvoyé par le serveur. */
export const PRO_DASHBOARD_SERVICE_KEYS: readonly ProDashboardServiceKey[] = [
  "real_estate",
  "residences",
  "transactions",
  "scanner",
  "statistics",
  "support",
  "boost",
];

export const PRO_DASHBOARD_SERVICE_LABELS: Record<ProDashboardServiceKey, string> = {
  real_estate: "Immobilier",
  residences: "Résidences",
  transactions: "Transactions",
  scanner: "Scanner",
  statistics: "Statistiques",
  support: "Support",
  boost: "Boost",
};

/** Clé inconnue (serveur plus récent que le front) : on affiche la clé brute. */
export const getServiceLabel = (serviceKey: string): string =>
  PRO_DASHBOARD_SERVICE_LABELS[serviceKey as ProDashboardServiceKey] ?? serviceKey;

export interface BadgeStyle {
  label: string;
  backgroundColor: string;
  textColor: string;
  /** Ce que le badge annonce, pour la description de la page. */
  meaning: string;
}

/** Mêmes couleurs que celles servies à l'app pro (`BADGE_BACKGROUND_COLORS` côté back). */
export const PRO_DASHBOARD_BADGE_STYLES: Record<ActiveProDashboardBadge, BadgeStyle> = {
  NEW: {
    label: "NEW",
    backgroundColor: "#1D4ED8",
    textColor: "#FFFFFF",
    meaning: "annonce un nouveau service",
  },
  UPDATE: {
    label: "UPDATE",
    backgroundColor: "#B45309",
    textColor: "#FFFFFF",
    meaning: "annonce une mise à jour",
  },
};

export const NO_BADGE_LABEL = "Aucun";

export const isHexColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value);

/** Choisit une couleur de texte lisible sur la couleur choisie. */
export const getBadgeTextColor = (background: string): string => {
  if (!isHexColor(background)) return "#FFFFFF";
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(background.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? "#000000" : "#FFFFFF";
};

export const PUBLISH_WARNING =
  "Le badge sera affiché à tous les pros, y compris ceux qui avaient vu la version précédente.";
export const REPUBLISH_WARNING =
  "Ce badge est déjà actif ; republier le réaffichera à tous les pros.";
export const REMOVE_WARNING = "Le badge ne sera plus affiché aux pros.";

export const INVALID_BADGE_FALLBACK_MESSAGE = "Valeur de badge ou service invalide.";
export const GENERIC_PUBLISH_ERROR_MESSAGE = "Impossible d'enregistrer le badge.";

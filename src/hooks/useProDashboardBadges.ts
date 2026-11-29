import { useCallback, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { axiosInstance } from "@/lib/providers/utils/axios";
import { API_URL } from "@/configs/app.config";
import { getErrorStatus } from "@/lib/helpers/api-response.helper";
import {
  GENERIC_PUBLISH_ERROR_MESSAGE,
  INVALID_BADGE_FALLBACK_MESSAGE,
  PRO_DASHBOARD_BADGE_STYLES,
  PUBLISH_WARNING,
  REMOVE_WARNING,
  REPUBLISH_WARNING,
  getServiceLabel,
  getBadgeTextColor,
  isHexColor,
  type ProDashboardBadge,
  type ProDashboardBadgeConfig,
  type ProDashboardServiceKey,
} from "@/types/pro-dashboard-badges.types";

const KEY = ["admin-pro-dashboard-badges"] as const;
const BASE = `${API_URL}/admin/pro-dashboard-badges`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Le back enveloppe toujours la réponse dans `{ data }` (tableau pour le GET, objet pour le PUT). */
function unwrapData<T>(body: unknown): T {
  if (isRecord(body) && "data" in body && body.data != null) return body.data as T;
  throw new Error("Réponse API inattendue : enveloppe `data` absente");
}

/** GET /admin/pro-dashboard-badges : les 7 services, dans l'ordre du serveur. */
export async function getProDashboardBadges(signal?: AbortSignal): Promise<ProDashboardBadgeConfig[]> {
  const res = await axiosInstance.get<unknown>(BASE, { signal });
  const data = unwrapData<ProDashboardBadgeConfig[]>(res.data);
  if (!Array.isArray(data)) throw new Error("Réponse API inattendue : liste de badges attendue");
  return data;
}

/** PUT /admin/pro-dashboard-badges/:serviceKey. Chaque appel crée une version, même à valeur égale. */
export async function publishProDashboardBadge(
  serviceKey: ProDashboardServiceKey,
  badge: ProDashboardBadge,
  badgeBackgroundColor?: string
): Promise<ProDashboardBadgeConfig> {
  const body = badge !== null && badgeBackgroundColor
    ? { badge, badgeBackgroundColor }
    : { badge };
  const res = await axiosInstance.put<unknown>(`${BASE}/${encodeURIComponent(serviceKey)}`, body);
  const row = unwrapData<ProDashboardBadgeConfig>(res.data);
  if (badgeBackgroundColor && row.badgeBackgroundColor?.toUpperCase() !== badgeBackgroundColor.toUpperCase()) {
    throw new Error("L'API n'a pas enregistré la couleur du badge.");
  }
  return row;
}

// ---------------------------------------------------------------------------
// Règles d'affichage (pures, testées)
// ---------------------------------------------------------------------------

/** Props du <Tag> d'un badge actif ; `null` = « Aucun ». */
export function getBadgeTagProps(badge: ProDashboardBadge, backgroundColor?: string | null) {
  if (badge === null) return null;
  const style = PRO_DASHBOARD_BADGE_STYLES[badge];
  if (!style) return null;
  const background = isHexColor(backgroundColor) ? backgroundColor : style.backgroundColor;
  return {
    label: style.label,
    color: background,
    style: { color: getBadgeTextColor(background), borderColor: background },
  };
}

export const isRemoveDisabled = (row: Pick<ProDashboardBadgeConfig, "badge">): boolean => row.badge === null;

/** Texte de la confirmation d'une action sur une ligne. */
export function getConfirmContent(
  row: Pick<ProDashboardBadgeConfig, "badge" | "serviceKey">,
  target: ProDashboardBadge
): { title: string; lines: string[] } {
  const service = getServiceLabel(row.serviceKey);
  if (target === null) {
    return { title: `Retirer le badge de « ${service} » ?`, lines: [REMOVE_WARNING] };
  }
  const isRepublish = row.badge === target;
  return {
    title: `${isRepublish ? "Republier" : "Publier"} le badge ${target} sur « ${service} » ?`,
    lines: isRepublish ? [REPUBLISH_WARNING, PUBLISH_WARNING] : [PUBLISH_WARNING],
  };
}

export function getPublishSuccessMessage(row: ProDashboardBadgeConfig): string {
  const service = getServiceLabel(row.serviceKey);
  return row.badge === null
    ? `Badge retiré de « ${service} » (version ${row.version})`
    : `Badge ${row.badge} publié sur « ${service} » (version ${row.version})`;
}

/** Remplace la ligne du service par la réponse du PUT, sans toucher aux autres. */
export function replaceBadgeRow(
  rows: ProDashboardBadgeConfig[] | undefined,
  updated: ProDashboardBadgeConfig
): ProDashboardBadgeConfig[] | undefined {
  if (!rows) return rows;
  return rows.map((row) => (row.serviceKey === updated.serviceKey ? updated : row));
}

export type PublishErrorAction =
  /** 400 : message du serveur s'il y en a un. */
  | { kind: "invalid"; message: string }
  /** 401 : l'intercepteur axios rafraîchit le token ou redirige vers /login. */
  | { kind: "unauthenticated" }
  /** 403 : page « Accès refusé ». */
  | { kind: "forbidden" }
  /** Autres : message générique avec « Réessayer ». */
  | { kind: "retryable"; message: string };

export function getPublishErrorAction(error: unknown): PublishErrorAction {
  if (error instanceof Error && error.message === "L'API n'a pas enregistré la couleur du badge.") {
    return { kind: "invalid", message: error.message };
  }
  const status = getErrorStatus(error);
  if (status === 401) return { kind: "unauthenticated" };
  if (status === 403) return { kind: "forbidden" };
  if (status === 400) {
    const message = isRecord(error) && typeof error.message === "string" ? error.message.trim() : "";
    return { kind: "invalid", message: message || INVALID_BADGE_FALLBACK_MESSAGE };
  }
  return { kind: "retryable", message: GENERIC_PUBLISH_ERROR_MESSAGE };
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Pas de retry sur 4xx : rejouer ne changerait rien (et 401 est géré par l'intercepteur). */
const retryOnlyTransient = (failureCount: number, error: unknown) => {
  const status = getErrorStatus(error);
  return (status === undefined || status >= 500) && failureCount < 2;
};

export function useProDashboardBadges() {
  return useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => getProDashboardBadges(signal),
    refetchOnWindowFocus: false,
    retry: retryOnlyTransient,
  });
}

export type PublishResult =
  | { ok: true; row: ProDashboardBadgeConfig }
  | { ok: false; error: unknown };

/**
 * PUT d'un badge. Plusieurs lignes peuvent être en cours en même temps ; une ligne déjà en cours
 * ignore un second envoi (sinon double version). En succès, seule la ligne est remplacée dans le cache.
 */
export function usePublishProDashboardBadge() {
  const queryClient = useQueryClient();
  /** Service en cours → valeur envoyée (pour mettre le bon bouton en loading). */
  const [pending, setPendingState] = useState<ReadonlyMap<ProDashboardServiceKey, ProDashboardBadge>>(
    () => new Map()
  );
  // Source de vérité synchrone (l'état React n'est à jour qu'au rendu suivant).
  const inFlight = useRef(new Set<ProDashboardServiceKey>());

  const setPending = useCallback((serviceKey: ProDashboardServiceKey, badge: ProDashboardBadge | undefined) => {
    if (badge !== undefined) inFlight.current.add(serviceKey);
    else inFlight.current.delete(serviceKey);
    setPendingState((prev) => {
      const next = new Map(prev);
      if (badge !== undefined) next.set(serviceKey, badge);
      else next.delete(serviceKey);
      return next;
    });
  }, []);

  const publish = useCallback(
    async (serviceKey: ProDashboardServiceKey, badge: ProDashboardBadge, badgeBackgroundColor?: string): Promise<PublishResult | undefined> => {
      if (inFlight.current.has(serviceKey)) return undefined;
      setPending(serviceKey, badge);
      try {
        const row = await publishProDashboardBadge(serviceKey, badge, badgeBackgroundColor);
        queryClient.setQueryData<ProDashboardBadgeConfig[]>(KEY, (rows) => replaceBadgeRow(rows, row));
        return { ok: true, row };
      } catch (error) {
        return { ok: false, error };
      } finally {
        setPending(serviceKey, undefined);
      }
    },
    [queryClient, setPending]
  );

  return { publish, pending, isAnyPending: pending.size > 0 };
}

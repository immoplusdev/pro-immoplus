import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { axiosInstance } from "@/lib/providers/utils/axios";
import { API_URL } from "@/configs/app.config";
import { getErrorStatus, unwrapEnvelopeData } from "@/lib/helpers/api-response.helper";
import { useIdempotentSubmit } from "@/hooks/useIdempotentSubmit";
import type { IdempotentSubmitResult } from "@/lib/helpers/idempotency.helper";
import { addDays, getMonthGrid, getUpdateErrorKind, type CalendarMonth } from "./calendar.helpers";
import type {
  NightlyPrice,
  ResidenceNightsResponse,
  UpdateResidenceNightsBody,
  UpdateResidenceNightsResult,
} from "./calendar.types";

const KEY = "residence-calendar";

export const residenceCalendarKeys = {
  all: [KEY] as const,
  nights: (residenceId: string) => [KEY, "nights", residenceId] as const,
  nightsOfMonth: (residenceId: string, month: CalendarMonth) => [KEY, "nights", residenceId, month] as const,
  prices: (residenceId: string, month: CalendarMonth) => [KEY, "prices", residenceId, month] as const,
};

const id = (residenceId: string) => encodeURIComponent(residenceId);
const nightsUrl = (residenceId: string) => `${API_URL}/admin/availability/residences/${id(residenceId)}/nights`;

/** Pas de retry sur 4xx (403, 404, 400) : rejouer ne changerait rien. */
const retryOnlyTransient = (failureCount: number, error: unknown) => {
  const status = getErrorStatus(error);
  return (status === undefined || status >= 500) && failureCount < 2;
};

/** GET /admin/availability/residences/:id/nights — 92 jours max, `from` et `to` inclus. */
export async function getResidenceNights(
  residenceId: string,
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<ResidenceNightsResponse> {
  const res = await axiosInstance.get<unknown>(nightsUrl(residenceId), { params: { from, to }, signal });
  const data = unwrapEnvelopeData<Partial<ResidenceNightsResponse>>(res.data);
  return {
    residenceId: data.residenceId ?? residenceId,
    timezone: data.timezone ?? "Africa/Abidjan",
    availabilityVersion: typeof data.availabilityVersion === "number" ? data.availabilityVersion : 0,
    nights: Array.isArray(data.nights) ? data.nights : [],
  };
}

/** GET /reservations/data/residence/occupied-dates/:id — `nightlyPrices` (`to` exclu). Affichage seul. */
export async function getResidenceNightlyPrices(
  residenceId: string,
  from: string,
  toExclusive: string,
  signal?: AbortSignal,
): Promise<NightlyPrice[]> {
  const res = await axiosInstance.get<unknown>(
    `${API_URL}/reservations/data/residence/occupied-dates/${id(residenceId)}`,
    { params: { from, to: toExclusive }, signal },
  );
  const data = unwrapEnvelopeData<{ nightlyPrices?: NightlyPrice[] }>(res.data);
  return Array.isArray(data.nightlyPrices) ? data.nightlyPrices : [];
}

/** POST /admin/availability/residences/:id/nights — `Idempotency-Key` obligatoire. */
export async function updateResidenceNights(
  residenceId: string,
  body: UpdateResidenceNightsBody,
  idempotencyKey: string,
): Promise<UpdateResidenceNightsResult> {
  const res = await axiosInstance.post<unknown>(nightsUrl(residenceId), body, { idempotencyKey });
  const data = unwrapEnvelopeData<Partial<UpdateResidenceNightsResult>>(res.data);
  return {
    residenceId: data.residenceId ?? residenceId,
    updated: typeof data.updated === "number" ? data.updated : 0,
    skipped: Array.isArray(data.skipped) ? data.skipped : [],
    availabilityVersion: typeof data.availabilityVersion === "number" ? data.availabilityVersion : body.availabilityVersion,
  };
}

/** État des nuits du mois affiché (grille de 6 semaines, voisins inclus). */
export function useResidenceNights(residenceId: string | undefined, month: CalendarMonth) {
  return useQuery({
    queryKey: residenceCalendarKeys.nightsOfMonth(residenceId ?? "", month),
    queryFn: ({ signal }) => {
      const { from, to } = getMonthGrid(month);
      return getResidenceNights(residenceId as string, from, to, signal);
    },
    enabled: !!residenceId,
    keepPreviousData: true,
    retry: retryOnlyTransient,
  });
}

/** Prix par nuit du mois affiché ; une erreur n'empêche pas d'afficher le calendrier. */
export function useResidenceNightlyPrices(residenceId: string | undefined, month: CalendarMonth) {
  return useQuery({
    queryKey: residenceCalendarKeys.prices(residenceId ?? "", month),
    queryFn: ({ signal }) => {
      const { from, to } = getMonthGrid(month);
      return getResidenceNightlyPrices(residenceId as string, from, addDays(to, 1), signal);
    },
    enabled: !!residenceId,
    keepPreviousData: true,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * Modification de nuits : une clé d'idempotence par intention (réutilisée seulement pour renvoyer
 * exactement la même requête après une erreur réseau), nouvelle clé après `IDEMPOTENCY_KEY_REUSED`
 * avec un seul renvoi automatique. Les nuits de la résidence sont rechargées après un succès ou un
 * conflit de version.
 */
export function useUpdateResidenceNights(residenceId: string | undefined) {
  const queryClient = useQueryClient();
  const { submit, isSubmitting } = useIdempotentSubmit((body: UpdateResidenceNightsBody, key: string) =>
    updateResidenceNights(residenceId as string, body, key),
  );

  const refreshNights = useCallback(
    () => queryClient.invalidateQueries(residenceCalendarKeys.nights(residenceId ?? "")),
    [queryClient, residenceId],
  );

  const update = useCallback(
    async (body: UpdateResidenceNightsBody): Promise<IdempotentSubmitResult<UpdateResidenceNightsResult>> => {
      let result = await submit(body);
      // La clé a déjà servi pour un autre contenu : le submitter l'a oubliée, on renvoie une fois.
      if (result.status === "error" && getUpdateErrorKind(result.error) === "key-reused") {
        result = await submit(body);
      }
      if (result.status === "success" || (result.status === "error" && getUpdateErrorKind(result.error) === "version-conflict")) {
        await refreshNights();
      }
      return result;
    },
    [submit, refreshNights],
  );

  return { update, isSubmitting, refreshNights };
}

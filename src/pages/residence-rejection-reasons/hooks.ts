import { useCallback, useRef } from "react";
import {
  useApiUrl,
  useCustomMutation,
  useInvalidate,
  useList,
  type HttpError,
} from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";
import {
  REJECTION_REASONS_RESOURCE,
  buildReorderPayload,
  buildRejectPayload,
  errorNotification,
  getRejectionErrorCode,
  rejectResidenceUrl,
  rejectionReasonOrderUrl,
  rejectionReasonStatusUrl,
  sortByDisplayOrder,
} from "./api";
import { INACTIVE_INFO_MESSAGE, INVALID_ORDER_MESSAGE } from "./rules";
import type {
  RejectResidenceFormValues,
  RejectedResidence,
  RejectionReason,
} from "./types";

export const useInvalidateRejectionReasons = () => {
  const invalidate = useInvalidate();
  return useCallback(
    () =>
      invalidate({
        resource: REJECTION_REASONS_RESOURCE,
        invalidates: ["list"],
      }),
    [invalidate]
  );
};

/** GET /admin/residence-rejection-reasons : actifs et inactifs, triés par ordre. */
export const useRejectionReasons = (options?: { enabled?: boolean }) => {
  const query = useList<RejectionReason, HttpError>({
    resource: REJECTION_REASONS_RESOURCE,
    pagination: { mode: "off" },
    // Erreur affichée dans la page ou la modale, pas en notification.
    errorNotification: false,
    queryOptions: { enabled: options?.enabled ?? true },
  });
  const items = query.data?.data;
  return { ...query, items: items ? sortByDisplayOrder(items) : undefined };
};

/** PATCH /:id/status. La promesse ne rejette jamais : `true` si le statut a été enregistré. */
export const useSetRejectionReasonStatus = () => {
  const apiUrl = useApiUrl();
  const invalidateList = useInvalidateRejectionReasons();
  const { mutate } = useCustomMutation<RejectionReason>();

  return useCallback(
    (reason: Pick<RejectionReason, "id">, isActive: boolean) =>
      new Promise<boolean>((resolve) => {
        mutate(
          {
            url: rejectionReasonStatusUrl(apiUrl, reason.id),
            method: "patch",
            values: { isActive },
            successNotification: isActive
              ? { type: "success", message: "Motif activé" }
              : {
                  type: "success",
                  message: "Motif désactivé",
                  description: INACTIVE_INFO_MESSAGE,
                },
            errorNotification: errorNotification(
              isActive
                ? "Impossible d'activer le motif"
                : "Impossible de désactiver le motif"
            ),
          },
          {
            onSuccess: () => {
              invalidateList();
              resolve(true);
            },
            onError: () => {
              invalidateList();
              resolve(false);
            },
          }
        );
      }),
    [apiUrl, invalidateList, mutate]
  );
};

export type ReorderResult =
  | { ok: true; items: RejectionReason[] }
  | { ok: false };

/** PUT /order avec tous les ids. En cas d'erreur, la liste est rechargée (ordre serveur). */
export const useReorderRejectionReasons = () => {
  const apiUrl = useApiUrl();
  const invalidateList = useInvalidateRejectionReasons();
  const { mutate, isLoading } = useCustomMutation<RejectionReason[]>();

  const reorder = useCallback(
    (items: Pick<RejectionReason, "id">[]) =>
      new Promise<ReorderResult>((resolve) => {
        mutate(
          {
            url: rejectionReasonOrderUrl(apiUrl),
            method: "put",
            values: buildReorderPayload(items),
            successNotification: {
              type: "success",
              message: "Ordre enregistré",
            },
            errorNotification: (error) =>
              getRejectionErrorCode(error) === "REJECTION_REASON_INVALID_ORDER"
                ? { type: "error", message: INVALID_ORDER_MESSAGE }
                : errorNotification("Impossible d'enregistrer l'ordre")(error),
          },
          {
            onSuccess: ({ data }) => {
              resolve({ ok: true, items: sortByDisplayOrder(data) });
              invalidateList();
            },
            onError: () => {
              invalidateList();
              resolve({ ok: false });
            },
          }
        );
      }),
    [apiUrl, invalidateList, mutate]
  );

  return { reorder, isReordering: isLoading };
};

const RESIDENCE_STATUS_STATS_PATH =
  "statistics/residences/par-statut-validation";

export type RejectResult =
  | { ok: true; residence: RejectedResidence }
  | { ok: false; error: unknown };

/**
 * POST /admin/residences/:id/reject. Pas de double envoi : un second appel pendant l'envoi est ignoré.
 * Notifications laissées à la modale (succès en `message`, erreurs selon le code).
 */
export const useRejectResidence = () => {
  const apiUrl = useApiUrl();
  const invalidate = useInvalidate();
  const invalidateReasons = useInvalidateRejectionReasons();
  const queryClient = useQueryClient();
  const { mutate, isLoading } = useCustomMutation<RejectedResidence>();
  const inFlight = useRef(false);

  const reject = useCallback(
    (residenceId: string, values: RejectResidenceFormValues) =>
      new Promise<RejectResult | undefined>((resolve) => {
        if (inFlight.current) {
          resolve(undefined);
          return;
        }
        inFlight.current = true;
        mutate(
          {
            url: rejectResidenceUrl(apiUrl, residenceId),
            method: "post",
            values: buildRejectPayload(values),
            successNotification: false,
            errorNotification: false,
          },
          {
            onSuccess: ({ data }) => {
              inFlight.current = false;
              // Les usageCount ont changé ; la résidence a changé de statut.
              invalidateReasons();
              invalidate({
                resource: "residences",
                invalidates: ["list", "detail"],
                id: residenceId,
              });
              // Compteurs des onglets (valide / en validation / rejetée).
              queryClient.invalidateQueries({
                predicate: (query) =>
                  JSON.stringify(query.queryKey).includes(
                    RESIDENCE_STATUS_STATS_PATH
                  ),
              });
              resolve({ ok: true, residence: data });
            },
            onError: (error) => {
              inFlight.current = false;
              resolve({ ok: false, error });
            },
          }
        );
      }),
    [apiUrl, invalidate, invalidateReasons, mutate, queryClient]
  );

  return { reject, isRejecting: isLoading };
};

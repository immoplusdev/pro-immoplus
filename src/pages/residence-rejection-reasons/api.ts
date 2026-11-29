import { arrayMove } from "@dnd-kit/sortable";
import type {
  CreateRejectionReasonPayload,
  RejectResidenceFormValues,
  RejectResidencePayload,
  RejectionErrorCode,
  RejectionReason,
  RejectionReasonFormValues,
  ReorderRejectionReasonsPayload,
  UpdateRejectionReasonPayload,
} from "./types";

export const REJECTION_REASONS_RESOURCE = "admin/residence-rejection-reasons";

export const REJECTION_REASON_CODE_PATTERN = /^[A-Z0-9_]+$/;
export const REJECTION_REASON_CODE_MAX_LENGTH = 50;
export const REJECTION_REASON_LABEL_MAX_LENGTH = 150;
export const REJECTION_REASON_DISPLAY_ORDER_MAX = 10000;
export const REJECTION_COMMENT_MAX_LENGTH = 1000;
export const REJECTION_MAX_REASONS = 20;

/** Motif système : son choix rend le commentaire obligatoire. */
export const OTHER_REASON_CODE = "AUTRE";

export const rejectionReasonStatusUrl = (apiUrl: string, id: string) =>
  `${apiUrl}/${REJECTION_REASONS_RESOURCE}/${id}/status`;

export const rejectionReasonOrderUrl = (apiUrl: string) =>
  `${apiUrl}/${REJECTION_REASONS_RESOURCE}/order`;

export const rejectResidenceUrl = (apiUrl: string, residenceId: string) =>
  `${apiUrl}/admin/residences/${residenceId}/reject`;

/** Saisie du code : majuscules, espaces remplacés par `_`. */
export const normalizeCodeInput = (value: string | undefined): string =>
  (value ?? "").toUpperCase().replace(/\s/g, "_");

const toDisplayOrder = (value: number | null | undefined): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 1
    ? value
    : undefined;

export const toCreatePayload = (
  values: RejectionReasonFormValues
): CreateRejectionReasonPayload => {
  const displayOrder = toDisplayOrder(values.displayOrder);
  return {
    code: normalizeCodeInput(values.code),
    label: (values.label ?? "").trim(),
    ...(displayOrder !== undefined ? { displayOrder } : {}),
  };
};

/** PATCH /:id depuis la modale : seul le libellé est modifiable (l'ordre passe par le glisser-déposer). */
export const toUpdatePayload = (
  values: RejectionReasonFormValues
): UpdateRejectionReasonPayload =>
  typeof values.label === "string" ? { label: values.label.trim() } : {};

/** `ids` = tous les motifs, inactifs compris, une seule fois chacun, dans le nouvel ordre. */
export const buildReorderPayload = (
  items: Pick<RejectionReason, "id">[]
): ReorderRejectionReasonsPayload => ({
  ids: Array.from(new Set(items.map((item) => item.id))),
});

/** Déplace `activeId` à la place de `overId` et renumérote `displayOrder` (comme le back). */
export const moveRejectionReason = (
  items: RejectionReason[],
  activeId: string,
  overId: string
): RejectionReason[] => {
  const from = items.findIndex((item) => item.id === activeId);
  const to = items.findIndex((item) => item.id === overId);
  if (from === -1 || to === -1 || from === to) return items;
  return arrayMove(items, from, to).map((item, index) => ({
    ...item,
    displayOrder: index + 1,
  }));
};

export const sortByDisplayOrder = <
  T extends Pick<RejectionReason, "displayOrder">
>(
  items: T[]
): T[] => [...items].sort((a, b) => a.displayOrder - b.displayOrder);

/** Motifs proposés dans la modale de rejet : actifs uniquement, dans l'ordre d'affichage. */
export const getSelectableReasons = (
  items: RejectionReason[]
): RejectionReason[] =>
  sortByDisplayOrder(items.filter((item) => item.isActive));

/** Bouton « Rejeter » : absent pour une résidence déjà rejetée. */
export const canRejectResidence = (statusValidation?: string | null): boolean =>
  statusValidation !== "rejete";

/** Règle « AUTRE ⇒ commentaire obligatoire ». */
export const isCommentRequired = (reasonCodes: string[] | undefined): boolean =>
  (reasonCodes ?? []).includes(OTHER_REASON_CODE);

/** Corps du POST /reject : codes cochés (sans doublon) et commentaire nettoyé, omis s'il est vide. */
export const buildRejectPayload = (
  values: RejectResidenceFormValues
): RejectResidencePayload => {
  const reasonCodes = Array.from(new Set(values.reasonCodes ?? []));
  const comment = (values.comment ?? "").trim();
  return comment ? { reasonCodes, comment } : { reasonCodes };
};

/** Le formulaire de rejet peut-il être envoyé ? (au moins un motif, commentaire si AUTRE). */
export const isRejectFormValid = (
  values: RejectResidenceFormValues
): boolean => {
  const { reasonCodes, comment } = buildRejectPayload(values);
  if (reasonCodes.length < 1 || reasonCodes.length > REJECTION_MAX_REASONS)
    return false;
  if ((comment?.length ?? 0) > REJECTION_COMMENT_MAX_LENGTH) return false;
  return !isCommentRequired(reasonCodes) || !!comment;
};

/** « 29/11/2026 à 14:05 » (heure locale) ; la valeur brute si la date est illisible. */
export const formatRejectionDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const day = new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
  return `${day} à ${time}`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** `code` métier conservé par `toHttpError` (repli sur le corps axios brut). */
export const getRejectionErrorCode = (
  error: unknown
): RejectionErrorCode | undefined => {
  if (!isRecord(error)) return undefined;
  if (typeof error.code === "string" && error.code.startsWith("REJECTION_")) {
    return error.code as RejectionErrorCode;
  }
  const response = error.response;
  if (
    isRecord(response) &&
    isRecord(response.data) &&
    typeof response.data.code === "string"
  ) {
    return response.data.code as RejectionErrorCode;
  }
  return undefined;
};

export const getErrorMessage = (error: unknown): string | undefined =>
  isRecord(error) && typeof error.message === "string" && error.message
    ? error.message
    : undefined;

/** `data.code` d'un 400 `REJECTION_REASON_UNKNOWN` : motif inconnu ou désactivé entre-temps. */
export const getUnknownReasonCode = (error: unknown): string | undefined => {
  if (!isRecord(error) || !isRecord(error.data)) return undefined;
  const { code } = error.data;
  return typeof code === "string" ? code : undefined;
};

export const ADMIN_ROLE_REQUIRED_MESSAGE =
  "Action réservée aux administrateurs";
export const CODE_ALREADY_EXISTS_MESSAGE = "Ce code existe déjà";
export const GENERIC_ERROR_MESSAGE = "Une erreur est survenue.";

/** Message affiché pour une erreur : 403 traduit, sinon le `message` déjà traduit par le back. */
export const describeError = (error: unknown): string => {
  if (getRejectionErrorCode(error) === "REJECTION_ADMIN_ROLE_REQUIRED")
    return ADMIN_ROLE_REQUIRED_MESSAGE;
  if (isRecord(error) && error.statusCode === 403)
    return ADMIN_ROLE_REQUIRED_MESSAGE;
  return getErrorMessage(error) ?? GENERIC_ERROR_MESSAGE;
};

/** Notification d'erreur refine ; `false` si l'erreur est déjà affichée ailleurs. */
export const errorNotification =
  (
    title: string,
    isHandledElsewhere: (error: unknown) => boolean = () => false
  ) =>
  (error?: unknown) =>
    isHandledElsewhere(error)
      ? (false as const)
      : {
          type: "error" as const,
          message: title,
          description: describeError(error),
        };

/** 409 sur le code à la création : affiché sous le champ. */
export const getFormFieldErrors = (
  error: unknown
): { name: "code"; errors: string[] }[] | undefined => {
  if (getRejectionErrorCode(error) !== "REJECTION_REASON_CODE_ALREADY_EXISTS")
    return undefined;
  return [
    {
      name: "code",
      errors: [getErrorMessage(error) ?? CODE_ALREADY_EXISTS_MESSAGE],
    },
  ];
};

/** Ce que la modale de rejet fait d'une erreur du POST /reject. */
export type RejectErrorAction =
  /** Motif inconnu ou désactivé : message, liste rechargée, code désélectionné. */
  | { kind: "unknown-reason"; message: string; code?: string }
  /** AUTRE sans commentaire : erreur sous le champ commentaire. */
  | { kind: "comment-required"; message: string }
  /** Motif supprimé entre-temps : liste rechargée. */
  | { kind: "reload-reasons"; message: string }
  | { kind: "message"; message: string };

export const getRejectErrorAction = (error: unknown): RejectErrorAction => {
  const message = describeError(error);
  switch (getRejectionErrorCode(error)) {
    case "REJECTION_REASON_UNKNOWN":
      return {
        kind: "unknown-reason",
        message,
        code: getUnknownReasonCode(error),
      };
    case "REJECTION_COMMENT_REQUIRED":
      return { kind: "comment-required", message };
    case "REJECTION_REASON_NOT_FOUND":
      return { kind: "reload-reasons", message };
    default:
      return { kind: "message", message };
  }
};

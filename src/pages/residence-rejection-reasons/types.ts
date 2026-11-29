/** Motif de rejet d'une résidence (catalogue géré dans le backoffice). */
export interface RejectionReason {
  id: string;
  /** ^[A-Z0-9_]+$, 50 caractères max, jamais modifiable. */
  code: string;
  /** 1 à 150 caractères. */
  label: string;
  /** 1..n */
  displayOrder: number;
  isActive: boolean;
  /** true uniquement pour AUTRE : ni désactivable ni supprimable. */
  isSystem: boolean;
  /** Nombre de rejets qui citent ce motif. */
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Dernier rejet d'une résidence, renseigné tant qu'elle est `rejete`. */
export interface LastRejection {
  /** Libellés au moment du rejet. */
  reasons: { code: string; label: string }[];
  comment: string | null;
  rejectedAt: string;
}

export type RejectionErrorCode =
  | "REJECTION_REASON_REQUIRED"
  | "REJECTION_REASON_UNKNOWN"
  | "REJECTION_COMMENT_REQUIRED"
  | "REJECTION_REASON_NOT_FOUND"
  | "REJECTION_REASON_CODE_ALREADY_EXISTS"
  | "REJECTION_REASON_SYSTEM_LOCKED"
  | "REJECTION_REASON_IN_USE"
  | "REJECTION_REASON_INVALID_ORDER"
  | "REJECTION_ADMIN_ROLE_REQUIRED";

/** Valeurs de la modale de création / modification. */
export interface RejectionReasonFormValues {
  code?: string;
  label?: string;
  displayOrder?: number | null;
}

export interface CreateRejectionReasonPayload {
  code: string;
  label: string;
  displayOrder?: number;
}

/** PATCH /:id : seuls champs acceptés (le back refuse tout champ inconnu). */
export interface UpdateRejectionReasonPayload {
  label?: string;
  displayOrder?: number;
}

export interface ReorderRejectionReasonsPayload {
  ids: string[];
}

/** Valeurs de la modale de rejet d'une résidence. */
export interface RejectResidenceFormValues {
  reasonCodes?: string[];
  comment?: string;
}

export interface RejectResidencePayload {
  reasonCodes: string[];
  comment?: string;
}

/** Réponse du POST /admin/residences/:id/reject (même format que le PATCH résidence). */
export interface RejectedResidence {
  id: string;
  statusValidation: string;
  lastRejection: LastRejection | null;
  [key: string]: unknown;
}

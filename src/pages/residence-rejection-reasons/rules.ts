import type { RejectionReason } from "./types";

export const RENAME_INFO_MESSAGE =
  "Renommer un motif ne modifie pas les rejets déjà envoyés.";
export const INACTIVE_INFO_MESSAGE =
  "Un motif désactivé n'est plus proposé lors d'un rejet mais reste dans l'historique";
export const IN_USE_TOOLTIP = "Déjà utilisé : désactivez-le plutôt";
export const SYSTEM_LOCK_TOOLTIP =
  "Motif système : ni supprimable ni désactivable";
export const INVALID_ORDER_MESSAGE = "La liste a changé entre-temps, réessayez";
export const COMMENT_HELP =
  "Le commentaire est envoyé par e-mail, notification et fil support, mais pas par SMS.";
export const COMMENT_REQUIRED_MESSAGE = "Précisez le motif";
export const REJECT_SUCCESS_MESSAGE =
  "Résidence rejetée, le propriétaire a été prévenu";
export const REASON_REQUIRED_MESSAGE = "Choisissez au moins un motif";

export const inUseMessage = (usageCount: number) =>
  `Ce motif a été utilisé ${usageCount} fois : il ne peut pas être supprimé. Le désactiver à la place ?`;

/** Le motif système (AUTRE) n'est jamais désactivable. */
export const canToggleStatus = (reason: Pick<RejectionReason, "isSystem">) =>
  !reason.isSystem;

export type DeleteState =
  /** Motif système : action masquée. */
  | { kind: "hidden" }
  /** Déjà utilisé : bouton désactivé avec infobulle. */
  | { kind: "in-use"; tooltip: string }
  | { kind: "deletable" };

export const getDeleteState = (
  reason: Pick<RejectionReason, "isSystem" | "usageCount">
): DeleteState => {
  if (reason.isSystem) return { kind: "hidden" };
  if (reason.usageCount > 0) return { kind: "in-use", tooltip: IN_USE_TOOLTIP };
  return { kind: "deletable" };
};

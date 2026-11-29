import React, { useState } from "react";
import { Button, type ButtonProps } from "antd";
import { CloseCircleOutlined } from "@ant-design/icons";
import { canRejectResidence } from "@/pages/residence-rejection-reasons/api";
import type { RejectedResidence } from "@/pages/residence-rejection-reasons/types";
import { RejectResidenceModal } from "./reject-residence-modal";

interface RejectResidenceButtonProps {
  residenceId?: string;
  residenceName?: string;
  statusValidation?: string | null;
  onRejected?: (residence: RejectedResidence) => void;
  size?: ButtonProps["size"];
  hideText?: boolean;
}

/** Bouton « Rejeter » + modale de rejet avec motifs (Admin, Financier, Commercial). */
export const RejectResidenceButton: React.FC<RejectResidenceButtonProps> = ({
  residenceId,
  residenceName,
  statusValidation,
  onRejected,
  size,
  hideText,
}) => {
  const [open, setOpen] = useState(false);

  if (!residenceId || !canRejectResidence(statusValidation)) return null;

  return (
    <>
      <Button
        danger
        size={size}
        icon={<CloseCircleOutlined />}
        aria-label="Rejeter la résidence"
        title={hideText ? "Rejeter" : undefined}
        onClick={() => setOpen(true)}
      >
        {hideText ? null : "Rejeter"}
      </Button>
      <RejectResidenceModal
        residenceId={residenceId}
        residenceName={residenceName}
        open={open}
        onClose={() => setOpen(false)}
        onRejected={onRejected}
      />
    </>
  );
};

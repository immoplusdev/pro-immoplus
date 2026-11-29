import React from "react";
import { Alert, Space, Tag, Typography } from "antd";
import { StatusValidationResidence } from "@/core/domain/residences";
import { formatRejectionDate } from "@/pages/residence-rejection-reasons/api";
import type { LastRejection } from "@/pages/residence-rejection-reasons/types";

interface LastRejectionAlertProps {
  statusValidation?: string | null;
  lastRejection?: LastRejection | null;
}

/** Dernier rejet d'une résidence rejetée (motifs et commentaire tels qu'envoyés au propriétaire). */
export const LastRejectionAlert: React.FC<LastRejectionAlertProps> = ({
  statusValidation,
  lastRejection,
}) => {
  if (statusValidation !== StatusValidationResidence.Rejete) return null;

  // Résidence rejetée avant l'introduction des motifs.
  if (!lastRejection) {
    return (
      <Alert
        type="error"
        showIcon
        message="Résidence rejetée"
        description="Motif non renseigné (rejet antérieur)"
      />
    );
  }

  return (
    <Alert
      type="error"
      showIcon
      message={`Rejetée le ${formatRejectionDate(lastRejection.rejectedAt)}`}
      description={
        <Space direction="vertical" size={8} style={{ width: "100%" }}>
          <Space size={[4, 4]} wrap>
            {lastRejection.reasons.map((reason) => (
              <Tag key={reason.code} color="red">
                {reason.label}
              </Tag>
            ))}
          </Space>
          {lastRejection.comment && (
            <Typography.Paragraph style={{ margin: 0, whiteSpace: "pre-wrap" }}>
              <Typography.Text strong>Commentaire : </Typography.Text>
              {lastRejection.comment}
            </Typography.Paragraph>
          )}
        </Space>
      }
    />
  );
};

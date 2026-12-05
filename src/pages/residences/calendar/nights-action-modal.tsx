import React, { useEffect, useMemo } from "react";
import { Alert, DatePicker, Form, Input, Modal, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { formatRange, groupIntoRanges, isFutureInstant, pluralNights } from "./calendar.helpers";
import {
  ADMIN_BLOCK_WARNING,
  MAX_REASON_LENGTH,
  NIGHT_ACTION_LABELS,
  type CivilDate,
  type NightAction,
} from "./calendar.types";

export interface NightsActionFormValues {
  reason: string;
  confirmationExpiresAt?: Dayjs;
}

interface Props {
  action: NightAction | null;
  nights: CivilDate[];
  submitting: boolean;
  onCancel: () => void;
  onSubmit: (values: NightsActionFormValues) => void;
}

const TITLES: Record<NightAction, string> = {
  BLOCK: "Bloquer des nuits",
  UNBLOCK: "Débloquer des nuits",
  CONFIRM: "Confirmer des nuits",
};

const MAX_LISTED_RANGES = 12;

export const NightsActionModal: React.FC<Props> = ({ action, nights, submitting, onCancel, onSubmit }) => {
  const [form] = Form.useForm<NightsActionFormValues>();
  const ranges = useMemo(() => groupIntoRanges(nights), [nights]);

  // Le motif saisi est conservé si la modale est rouverte (ex. après un conflit de version) ;
  // la date d'expiration ne vaut que pour une confirmation.
  useEffect(() => {
    if (action && action !== "CONFIRM") form.setFieldValue("confirmationExpiresAt", undefined);
  }, [action, form]);

  return (
    <Modal
      open={!!action}
      title={action ? TITLES[action] : undefined}
      okText={action ? NIGHT_ACTION_LABELS[action] : undefined}
      cancelText="Annuler"
      okButtonProps={{ loading: submitting, danger: action === "BLOCK" }}
      cancelButtonProps={{ disabled: submitting }}
      closable={!submitting}
      maskClosable={!submitting}
      onCancel={onCancel}
      onOk={() => form.submit()}
      forceRender
    >
      <Typography.Paragraph style={{ marginBottom: 8 }}>
        <strong>{pluralNights(nights.length)}</strong> sélectionnée{nights.length > 1 ? "s" : ""} :
      </Typography.Paragraph>
      <ul style={{ paddingLeft: 20, marginBottom: 16 }}>
        {ranges.slice(0, MAX_LISTED_RANGES).map((r) => (
          <li key={r.from}>{formatRange(r)}</li>
        ))}
        {ranges.length > MAX_LISTED_RANGES && <li>… et {ranges.length - MAX_LISTED_RANGES} autre(s) plage(s)</li>}
      </ul>

      {action === "BLOCK" && <Alert type="warning" showIcon message={ADMIN_BLOCK_WARNING} style={{ marginBottom: 16 }} />}

      <Form form={form} layout="vertical" onFinish={onSubmit} disabled={submitting} requiredMark>
        <Form.Item
          name="reason"
          label="Motif"
          rules={[
            { required: true, whitespace: true, message: "Le motif est obligatoire." },
            { max: MAX_REASON_LENGTH, message: `${MAX_REASON_LENGTH} caractères maximum.` },
          ]}
        >
          <Input.TextArea
            rows={3}
            maxLength={MAX_REASON_LENGTH}
            showCount
            placeholder="Ex. : demande du pro par téléphone"
          />
        </Form.Item>

        {action === "CONFIRM" && (
          <Form.Item
            name="confirmationExpiresAt"
            label="Confirmation valable jusqu'au"
            extra="Heure d'Abidjan (UTC+0)."
            rules={[
              { required: true, message: "La date de fin de validité est obligatoire." },
              {
                validator: (_, value?: Dayjs) =>
                  !value || isFutureInstant(value)
                    ? Promise.resolve()
                    : Promise.reject(new Error("La date doit être dans le futur.")),
              },
            ]}
          >
            <DatePicker
              showTime={{ format: "HH:mm", minuteStep: 5 }}
              format="DD/MM/YYYY HH:mm"
              style={{ width: "100%" }}
              disabledDate={(d) => d.isBefore(dayjs().startOf("day"))}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

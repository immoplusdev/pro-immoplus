import React, { useEffect } from "react";
import {
  Alert,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Typography,
  type FormInstance,
  type FormProps,
  type ModalProps,
} from "antd";
import {
  REJECTION_REASON_CODE_MAX_LENGTH,
  REJECTION_REASON_CODE_PATTERN,
  REJECTION_REASON_DISPLAY_ORDER_MAX,
  REJECTION_REASON_LABEL_MAX_LENGTH,
  normalizeCodeInput,
  toCreatePayload,
  toUpdatePayload,
} from "../api";
import { RENAME_INFO_MESSAGE } from "../rules";
import type { RejectionReason, RejectionReasonFormValues } from "../types";

interface RejectionReasonFormModalProps {
  mode: "create" | "edit";
  /** Motif modifié (mode `edit`). */
  record?: RejectionReason;
  modalProps: ModalProps;
  formProps: FormProps<RejectionReasonFormValues>;
  form: FormInstance<RejectionReasonFormValues>;
}

/** Modale d'ajout / modification, branchée sur `useModalForm`. En modification, seul le libellé change. */
export const RejectionReasonFormModal: React.FC<
  RejectionReasonFormModalProps
> = ({ mode, record, modalProps, formProps, form }) => {
  const isEdit = mode === "edit";

  // Pas de GET /:id côté back : le formulaire de modification est rempli depuis la ligne.
  useEffect(() => {
    if (!modalProps.open) return;
    form.resetFields();
    if (isEdit && record) form.setFieldsValue({ label: record.label });
  }, [modalProps.open, record, isEdit, form]);

  const handleFinish = (values: RejectionReasonFormValues) =>
    formProps.onFinish?.(
      isEdit ? toUpdatePayload(values) : toCreatePayload(values)
    );

  return (
    <Modal
      {...modalProps}
      title={isEdit ? "Modifier le motif" : "Ajouter un motif"}
      width={560}
      okText="Enregistrer"
      cancelText="Annuler"
      forceRender
    >
      <Form<RejectionReasonFormValues>
        {...formProps}
        form={form}
        layout="vertical"
        onFinish={handleFinish}
      >
        {isEdit ? (
          <>
            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label="Code">
                <Typography.Text code>{record?.code}</Typography.Text>
              </Descriptions.Item>
            </Descriptions>
            <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
              Le code n'est pas modifiable.
            </Typography.Paragraph>
            <Alert
              type="info"
              showIcon
              message={RENAME_INFO_MESSAGE}
              style={{ marginBottom: 16 }}
            />
          </>
        ) : (
          <Form.Item
            name="code"
            label="Code"
            normalize={normalizeCodeInput}
            extra="Majuscules, chiffres et _ uniquement. Non modifiable après création."
            rules={[
              { required: true, message: "Le code est obligatoire" },
              {
                pattern: REJECTION_REASON_CODE_PATTERN,
                message: "Majuscules, chiffres et _ uniquement",
              },
              {
                max: REJECTION_REASON_CODE_MAX_LENGTH,
                message: `${REJECTION_REASON_CODE_MAX_LENGTH} caractères maximum`,
              },
            ]}
          >
            <Input
              maxLength={REJECTION_REASON_CODE_MAX_LENGTH}
              placeholder="PIECES_MANQUANTES"
              autoComplete="off"
            />
          </Form.Item>
        )}

        <Form.Item
          name="label"
          label="Libellé"
          rules={[
            {
              required: true,
              whitespace: true,
              message: "Le libellé est obligatoire",
            },
            {
              max: REJECTION_REASON_LABEL_MAX_LENGTH,
              message: `${REJECTION_REASON_LABEL_MAX_LENGTH} caractères maximum`,
            },
          ]}
        >
          <Input showCount maxLength={REJECTION_REASON_LABEL_MAX_LENGTH} />
        </Form.Item>

        {!isEdit && (
          <Form.Item
            name="displayOrder"
            label="Ordre d'affichage"
            extra="Facultatif : par défaut, le motif est ajouté en fin de liste."
          >
            <InputNumber
              min={1}
              max={REJECTION_REASON_DISPLAY_ORDER_MAX}
              precision={0}
              style={{ width: "100%" }}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

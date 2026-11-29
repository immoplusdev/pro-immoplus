import React, { useEffect, useMemo } from "react";
import {
  Alert,
  App,
  Button,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Typography,
} from "antd";
import {
  REJECTION_COMMENT_MAX_LENGTH,
  REJECTION_MAX_REASONS,
  buildRejectPayload,
  describeError,
  getRejectErrorAction,
  getSelectableReasons,
  isCommentRequired,
  isRejectFormValid,
} from "@/pages/residence-rejection-reasons/api";
import {
  useRejectResidence,
  useRejectionReasons,
} from "@/pages/residence-rejection-reasons/hooks";
import {
  COMMENT_HELP,
  COMMENT_REQUIRED_MESSAGE,
  REASON_REQUIRED_MESSAGE,
  REJECT_SUCCESS_MESSAGE,
} from "@/pages/residence-rejection-reasons/rules";
import type {
  RejectResidenceFormValues,
  RejectedResidence,
  RejectionReason,
} from "@/pages/residence-rejection-reasons/types";

/** Au-delà, les cases à cocher deviennent un Select multiple. */
const CHECKBOX_LIST_MAX = 10;

interface RejectResidenceModalProps {
  residenceId: string;
  residenceName?: string;
  open: boolean;
  onClose: () => void;
  onRejected?: (residence: RejectedResidence) => void;
}

/** Rejet d'une résidence : au moins un motif actif, commentaire obligatoire avec AUTRE. */
export const RejectResidenceModal: React.FC<RejectResidenceModalProps> = ({
  residenceId,
  residenceName,
  open,
  onClose,
  onRejected,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm<RejectResidenceFormValues>();
  const { items, isLoading, isFetching, error, refetch } = useRejectionReasons({
    enabled: open,
  });
  const { reject, isRejecting } = useRejectResidence();

  const selectable = useMemo(() => getSelectableReasons(items ?? []), [items]);
  const reasonCodes = Form.useWatch("reasonCodes", form);
  const comment = Form.useWatch("comment", form);
  const values: RejectResidenceFormValues = { reasonCodes, comment };
  const commentRequired = isCommentRequired(reasonCodes);
  const canSubmit = isRejectFormValid(values) && !isRejecting;

  useEffect(() => {
    if (open) form.resetFields();
  }, [open, form]);

  // Un motif désactivé ou supprimé entre-temps est retiré de la sélection.
  useEffect(() => {
    const current = form.getFieldValue("reasonCodes") as string[] | undefined;
    if (!current?.length) return;
    const allowed = new Set(selectable.map((reason) => reason.code));
    const kept = current.filter((code) => allowed.has(code));
    if (kept.length !== current.length)
      form.setFieldsValue({ reasonCodes: kept });
  }, [selectable, form]);

  const handleSubmit = async () => {
    if (isRejecting) return;
    let validated: RejectResidenceFormValues;
    try {
      validated = await form.validateFields();
    } catch {
      return;
    }
    const result = await reject(residenceId, validated);
    if (!result) return;

    if (result.ok) {
      message.success(REJECT_SUCCESS_MESSAGE);
      onRejected?.(result.residence);
      onClose();
      return;
    }

    const action = getRejectErrorAction(result.error);
    switch (action.kind) {
      case "unknown-reason":
        message.error(action.message);
        if (action.code) {
          const current =
            (form.getFieldValue("reasonCodes") as string[] | undefined) ?? [];
          form.setFieldsValue({
            reasonCodes: current.filter((code) => code !== action.code),
          });
        }
        refetch();
        break;
      case "comment-required":
        form.setFields([{ name: "comment", errors: [action.message] }]);
        break;
      case "reload-reasons":
        message.error(action.message);
        refetch();
        break;
      default:
        message.error(action.message);
    }
  };

  const selectedReasons: RejectionReason[] = selectable.filter((reason) =>
    reasonCodes?.includes(reason.code)
  );
  const preview = buildRejectPayload(values);

  const renderReasonsField = () => {
    if (selectable.length > CHECKBOX_LIST_MAX) {
      return (
        <Select
          mode="multiple"
          placeholder="Choisissez un ou plusieurs motifs"
          optionFilterProp="label"
          maxCount={REJECTION_MAX_REASONS}
          options={selectable.map((reason) => ({
            value: reason.code,
            label: reason.label,
          }))}
        />
      );
    }
    return (
      <Checkbox.Group style={{ width: "100%" }}>
        <Space direction="vertical">
          {selectable.map((reason) => (
            <Checkbox key={reason.code} value={reason.code}>
              {reason.label}
            </Checkbox>
          ))}
        </Space>
      </Checkbox.Group>
    );
  };

  return (
    <Modal
      open={open}
      title={
        residenceName ? `Rejeter « ${residenceName} »` : "Rejeter la résidence"
      }
      width={620}
      onCancel={isRejecting ? undefined : onClose}
      maskClosable={!isRejecting}
      closable={!isRejecting}
      destroyOnClose
      footer={[
        <Button key="cancel" onClick={onClose} disabled={isRejecting}>
          Annuler
        </Button>,
        <Button
          key="submit"
          type="primary"
          danger
          loading={isRejecting}
          disabled={!canSubmit}
          onClick={handleSubmit}
        >
          Rejeter
        </Button>,
      ]}
    >
      <Form<RejectResidenceFormValues>
        form={form}
        layout="vertical"
        disabled={isRejecting}
      >
        {error ? (
          <Alert
            type="error"
            showIcon
            message="Impossible de charger les motifs"
            description={describeError(error)}
            action={
              <Button size="small" onClick={() => refetch()}>
                Réessayer
              </Button>
            }
          />
        ) : isLoading ? (
          <div style={{ textAlign: "center", padding: 24 }}>
            <Spin />
          </div>
        ) : selectable.length === 0 ? (
          <Empty description="Aucun motif actif : ajoutez-en depuis la page « Motifs de rejet »." />
        ) : (
          <>
            <Form.Item
              name="reasonCodes"
              label={
                <Space>
                  Motifs
                  {isFetching && <Spin size="small" />}
                </Space>
              }
              rules={[
                {
                  required: true,
                  type: "array",
                  min: 1,
                  message: REASON_REQUIRED_MESSAGE,
                },
                {
                  type: "array",
                  max: REJECTION_MAX_REASONS,
                  message: `${REJECTION_MAX_REASONS} motifs maximum`,
                },
              ]}
            >
              {renderReasonsField()}
            </Form.Item>

            <Form.Item
              name="comment"
              label={
                commentRequired
                  ? COMMENT_REQUIRED_MESSAGE
                  : "Commentaire (facultatif)"
              }
              extra={COMMENT_HELP}
              dependencies={["reasonCodes"]}
              rules={[
                {
                  required: commentRequired,
                  whitespace: true,
                  message: COMMENT_REQUIRED_MESSAGE,
                },
                {
                  max: REJECTION_COMMENT_MAX_LENGTH,
                  message: `${REJECTION_COMMENT_MAX_LENGTH} caractères maximum`,
                },
              ]}
            >
              <Input.TextArea
                rows={4}
                showCount
                maxLength={REJECTION_COMMENT_MAX_LENGTH}
              />
            </Form.Item>
          </>
        )}
      </Form>

      {selectedReasons.length > 0 && (
        <Alert
          type="warning"
          style={{ marginTop: 8 }}
          message="Aperçu de ce que recevra le propriétaire"
          description={
            <Space direction="vertical" size={4} style={{ width: "100%" }}>
              <Typography.Text>
                Votre résidence a été rejetée pour les motifs suivants :
              </Typography.Text>
              <ul style={{ margin: 0, paddingLeft: 20 }}>
                {selectedReasons.map((reason) => (
                  <li key={reason.code}>{reason.label}</li>
                ))}
              </ul>
              {preview.comment && (
                <Typography.Paragraph
                  style={{ margin: 0, whiteSpace: "pre-wrap" }}
                >
                  <Typography.Text strong>Commentaire : </Typography.Text>
                  {preview.comment}
                </Typography.Paragraph>
              )}
            </Space>
          }
        />
      )}
    </Modal>
  );
};

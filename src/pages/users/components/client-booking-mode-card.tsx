import { useState } from "react";
import { Alert, App, Button, Card, Descriptions, Form, Input, Modal, Select, Space, Spin, Tag, Typography } from "antd";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_URL } from "@/configs/app.config";
import { extractErrorMessage } from "@/lib/helpers";
import { axiosInstance } from "@/lib/providers/utils/axios";

type BookingMode = "PAY_NOW" | "REQUEST";
type BookingModeChoice = BookingMode | "AUTO";

interface ClientBookingMode {
  clientId: string;
  effective: {
    mode: BookingMode;
    level: "NORMAL" | "CRITIQUE" | "GLOBAL_POLICY" | "ADMIN_OVERRIDE";
    reasonCode: string;
    reason: string;
  };
  override: null | {
    mode: BookingMode | null;
    reason: string;
    updatedBy: string;
    updatedAt: string;
  };
}

interface BookingModeForm {
  mode: BookingModeChoice;
  reason: string;
}

interface ResetRiskForm {
  reason: string;
}

interface ResetRiskResult extends ClientBookingMode {
  resetEventId: string;
  countedCancellations30d: number;
}

const reasonRules = [{
  validator: (_: unknown, value: string) => {
    const length = value?.trim().length ?? 0;
    return length >= 1 && length <= 1000
      ? Promise.resolve()
      : Promise.reject(new Error("Indiquez un motif de 1 à 1 000 caractères"));
  },
}];

const modeLabel: Record<BookingMode, string> = {
  PAY_NOW: "Paiement immédiat",
  REQUEST: "Demande de réservation",
};

const levelLabel: Record<ClientBookingMode["effective"]["level"], string> = {
  NORMAL: "Mode standard",
  CRITIQUE: "Risque client",
  GLOBAL_POLICY: "Politique globale",
  ADMIN_OVERRIDE: "Choix administrateur",
};

export function ClientBookingModeCard({ clientId, canEdit }: { clientId: string; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [form] = Form.useForm<BookingModeForm>();
  const [resetForm] = Form.useForm<ResetRiskForm>();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const queryKey = ["client-booking-mode", clientId];
  const url = `${API_URL}/admin/clients/${encodeURIComponent(clientId)}/booking-mode`;

  const bookingMode = useQuery({
    queryKey,
    queryFn: async () => {
      const response = await axiosInstance.get<{ data: ClientBookingMode }>(url);
      return response.data.data;
    },
    retry: false,
  });

  const update = useMutation({
    mutationFn: async (values: BookingModeForm) => {
      const response = await axiosInstance.patch<{ data: ClientBookingMode }>(url, {
        mode: values.mode === "AUTO" ? null : values.mode,
        reason: values.reason.trim(),
      });
      return response.data.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setOpen(false);
      form.resetFields();
      message.success("Mode de réservation enregistré");
    },
    onError: (error) => message.error(extractErrorMessage(error, "Impossible de modifier le mode de réservation")),
  });

  const resetRisk = useMutation({
    mutationFn: async (values: ResetRiskForm) => {
      const response = await axiosInstance.post<{ data: ResetRiskResult }>(
        `${API_URL}/admin/clients/${encodeURIComponent(clientId)}/payment-risk/reset`,
        { reason: values.reason.trim() },
      );
      return response.data.data;
    },
    onSuccess: (result) => {
      queryClient.setQueryData<ClientBookingMode>(queryKey, {
        clientId: result.clientId,
        effective: result.effective,
        override: result.override,
      });
      setResetOpen(false);
      resetForm.resetFields();
      message.success("Compteur de risque remis à zéro");
    },
    onError: (error) => message.error(extractErrorMessage(error, "Impossible de remettre le risque à zéro")),
  });

  const data = bookingMode.data;

  return (
    <Card
      title="Mode de réservation du client"
      style={{ marginTop: 24, border: "1px solid #E8E9EE", borderRadius: 10 }}
      extra={canEdit && data ? <Space wrap>
        <Button disabled={resetRisk.isPending} onClick={() => {
          form.setFieldsValue({ mode: data.override?.mode ?? "AUTO", reason: "" });
          setOpen(true);
        }}>Modifier</Button>
        <Button danger disabled={update.isPending || resetRisk.isPending} onClick={() => setResetOpen(true)}>
          Remettre à zéro le risque
        </Button>
      </Space> : null}
    >
      {bookingMode.isLoading ? <Spin /> : bookingMode.isError ? (
        <Alert
          type="error"
          showIcon
          message="Impossible de charger le mode de réservation"
          description={extractErrorMessage(bookingMode.error, "Vérifiez votre accès à cette information.")}
          action={<Button size="small" onClick={() => bookingMode.refetch()}>Réessayer</Button>}
        />
      ) : data ? (
        <>
          <Descriptions column={{ xs: 1, sm: 2 }} size="small" bordered>
            <Descriptions.Item label="Mode actuel">
              <Tag color={data.effective.mode === "PAY_NOW" ? "blue" : "green"}>
                {modeLabel[data.effective.mode]}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Source">{levelLabel[data.effective.level]}</Descriptions.Item>
            <Descriptions.Item label="Explication" span={2}>{data.effective.reason}</Descriptions.Item>
            <Descriptions.Item label="Choix administrateur">
              {data.override?.mode ? modeLabel[data.override.mode] : "Calcul automatique"}
            </Descriptions.Item>
            <Descriptions.Item label="Dernière modification">
              {data.override ? new Date(data.override.updatedAt).toLocaleString("fr-FR") : "Aucune"}
            </Descriptions.Item>
            {data.override && <Descriptions.Item label="Motif du dernier choix" span={2}>{data.override.reason}</Descriptions.Item>}
          </Descriptions>
          <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
            Le mode actuel est calculé par le serveur. Un choix administrateur peut être enregistré sans être appliqué si une règle prioritaire l’empêche.
          </Typography.Paragraph>
        </>
      ) : null}

      {canEdit && <Modal
        title="Modifier le mode de réservation"
        open={open}
        okText="Enregistrer"
        okButtonProps={{ loading: update.isPending }}
        onOk={() => form.submit()}
        onCancel={() => { if (!update.isPending) { setOpen(false); form.resetFields(); } }}
        cancelButtonProps={{ disabled: update.isPending }}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={(values) => update.mutate(values)}>
          <Form.Item name="mode" label="Choix individuel" rules={[{ required: true, message: "Choisissez un mode" }]}>
            <Select options={[
              { value: "AUTO", label: "Calcul automatique" },
              { value: "PAY_NOW", label: "Paiement immédiat" },
              { value: "REQUEST", label: "Demande de réservation" },
            ]} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Motif du changement"
            rules={reasonRules}
          >
            <Input.TextArea rows={3} maxLength={1000} showCount placeholder="Expliquez la raison de ce choix" />
          </Form.Item>
        </Form>
        <Typography.Text type="secondary">Le mode actuel sera mis à jour après l’enregistrement.</Typography.Text>
      </Modal>}

      {canEdit && <Modal
        title="Remettre à zéro le risque de réservation ?"
        open={resetOpen}
        okText="Confirmer la remise à zéro"
        okButtonProps={{ danger: true, loading: resetRisk.isPending }}
        cancelButtonProps={{ disabled: resetRisk.isPending }}
        onOk={() => resetForm.submit()}
        onCancel={() => { if (!resetRisk.isPending) { setResetOpen(false); resetForm.resetFields(); } }}
        forceRender
      >
        <Typography.Paragraph>
          Le compteur utilisé pour déterminer le mode de réservation sera remis à zéro et tout choix manuel sera retiré. Les réservations existantes et les statistiques du client ne seront pas modifiées.
        </Typography.Paragraph>
        <Form form={resetForm} layout="vertical" onFinish={(values) => resetRisk.mutate(values)}>
          <Form.Item name="reason" label="Motif de la remise à zéro" rules={reasonRules}>
            <Input.TextArea rows={3} maxLength={1000} showCount placeholder="Expliquez la raison de cette remise à zéro" />
          </Form.Item>
        </Form>
        <Typography.Text type="secondary">
          Le mode actuel peut rester « Paiement immédiat » si la politique globale l’impose.
        </Typography.Text>
      </Modal>}
    </Card>
  );
}

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Card, Descriptions, Form, Input, InputNumber, message, Modal, Space, Spin, Switch, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { axiosInstance } from "@/lib/providers/utils/axios";
import { API_URL } from "@/configs/app.config";

type Envelope<T> = { data: T };
type Page<T> = { items: T[]; total: number; page: number; limit: number };
type ProCode = { user_id?: string; userId?: string; code: string; active: boolean | number; referrals?: number; firstName?: string; lastName?: string; disabled_reason?: string | null };
type Relationship = { id: string; referrer_user_id: string; referred_user_id: string; referral_code: string; status: string; rewardStatus?: string; validatedListings?: number; reservationId?: string | null; firstPaidReservationAt?: string | null };
type Reward = { id: string; relationship_id: string; reservation_id: string; referrer_user_id: string; referred_user_id: string; amount: number; currency: string; status: string; created_at: string };
type Config = { enabled: boolean; referrerRewardAmount: number; referredWelcomeBonusAmount: number; qualificationEvent: string; currency: string };
const BASE = `${API_URL}/admin/pro-referrals`;
const unwrap = <T,>(response: { data: Envelope<T> }) => response.data.data;
const isActive = (value: boolean | number | undefined) => value === true || value === 1 || value === "1" as any;

async function getAllPages<T>(path: string, params: Record<string, unknown> = {}) {
  const first = unwrap(await axiosInstance.get<Envelope<Page<T>>>(`${BASE}/${path}`, { params: { ...params, page: 1, limit: 100 } }));
  const rows = [...(first.items || [])];
  const pages = Math.ceil((first.total || rows.length) / 100);
  for (let page = 2; page <= pages; page++) {
    const next = unwrap(await axiosInstance.get<Envelope<Page<T>>>(`${BASE}/${path}`, { params: { ...params, page, limit: 100 } }));
    rows.push(...(next.items || []));
  }
  return rows;
}

export const ProReferralTab: React.FC<{ userId: string }> = ({ userId }) => {
  const queryClient = useQueryClient();
  const [configForm] = Form.useForm<Config>();
  const [reverseTarget, setReverseTarget] = useState<Reward | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const key = ["admin-pro-referral-user", userId];
  const dataQuery = useQuery(key, async () => {
    const [codeRows, relationships, rewards, config] = await Promise.all([
      getAllPages<ProCode>("codes", { search: userId }),
      getAllPages<Relationship>("relationships"),
      getAllPages<Reward>("rewards"),
      axiosInstance.get<Envelope<Config>>(`${BASE}/config`).then(unwrap),
    ]);
    return {
      codes: codeRows.filter((row) => (row.userId || row.user_id) === userId),
      relationships: relationships.filter((row) => row.referrer_user_id === userId || row.referred_user_id === userId),
      rewards: rewards.filter((row) => row.referrer_user_id === userId || row.referred_user_id === userId),
      config,
    };
  }, { enabled: !!userId, retry: false, onSuccess: (data) => configForm.setFieldsValue(data.config) });

  const refresh = () => queryClient.invalidateQueries({ queryKey: key });
  const configMutation = useMutation(async (values: Config) => unwrap(await axiosInstance.patch<Envelope<Config>>(`${BASE}/config`, values)), {
    onSuccess: (config) => { configForm.setFieldsValue(config); message.success("Configuration du parrainage enregistrée"); refresh(); },
    onError: () => message.error("Impossible d’enregistrer la configuration"),
  });
  const codeMutation = useMutation(async (input: { code: string; active: boolean }) => axiosInstance.patch(`${BASE}/codes/${encodeURIComponent(input.code)}`, { status: input.active ? "ACTIVE" : "DISABLED", reason: input.active ? undefined : "Désactivé depuis la fiche utilisateur" }), {
    onSuccess: () => { message.success("Statut du code mis à jour"); refresh(); },
    onError: () => message.error("Impossible de modifier le code"),
  });
  const reverseMutation = useMutation(async () => {
    if (!reverseTarget || !reverseReason.trim()) throw new Error("Motif obligatoire");
    return axiosInstance.post(`${BASE}/rewards/${encodeURIComponent(reverseTarget.id)}/reverse`, { reason: reverseReason.trim() });
  }, {
    onSuccess: () => { message.success("Récompense annulée et débitée du coffre"); setReverseTarget(null); setReverseReason(""); refresh(); },
    onError: () => message.error("Impossible d’annuler cette récompense"),
  });

  const relationships = dataQuery.data?.relationships ?? [];
  const rewards = dataQuery.data?.rewards ?? [];
  const relationshipColumns: ColumnsType<Relationship> = useMemo(() => [
    { title: "Rôle du pro", render: (_, row) => row.referrer_user_id === userId ? "Parrain" : "Filleul" },
    { title: "Code utilisé", dataIndex: "referral_code" },
    { title: "Statut", dataIndex: "status", render: (value: string, row) => <Tag color={row.rewardStatus === "CREDITED" ? "green" : "default"}>{row.rewardStatus || value || "En attente"}</Tag> },
    { title: "Biens validés", dataIndex: "validatedListings" },
    { title: "Première réservation payée", dataIndex: "firstPaidReservationAt", render: (value?: string) => value ? new Date(value).toLocaleDateString("fr-FR") : "—" },
  ], [userId]);
  const rewardColumns: ColumnsType<Reward> = useMemo(() => [
    { title: "Bénéficiaire", render: (_, row) => row.referrer_user_id === userId ? "Parrain" : "Filleul" },
    { title: "Montant", dataIndex: "amount", render: (value: number, row) => `${Number(value).toLocaleString("fr-FR")} ${row.currency || "XOF"}` },
    { title: "Statut", dataIndex: "status", render: (value: string) => <Tag color={value === "CREDITED" ? "green" : value === "REVERSED" ? "red" : "default"}>{value}</Tag> },
    { title: "Date", dataIndex: "created_at", render: (value: string) => value ? new Date(value).toLocaleDateString("fr-FR") : "—" },
    { title: "Réservation", dataIndex: "reservation_id", render: (value?: string) => value || "—" },
    { title: "Action", render: (_, row) => row.status === "CREDITED" ? <Button danger size="small" onClick={() => setReverseTarget(row)}>Annuler la récompense</Button> : "—" },
  ], [userId]);

  if (dataQuery.isLoading) return <div style={{ padding: 32, textAlign: "center" }}><Spin /></div>;
  if (dataQuery.isError || !dataQuery.data) return <Alert type="error" showIcon message="Impossible de charger le parrainage professionnel" description="Vérifiez que le compte possède la permission Professional Referrals et que les routes admin sont disponibles." action={<Button onClick={() => dataQuery.refetch()}>Réessayer</Button>} />;
  const { config, codes } = dataQuery.data;
  return <Space direction="vertical" size="middle" style={{ display: "flex" }}>
    <Alert type="info" showIcon message="Code propre et statut de filleul sont distincts" description="NOT_REFERRED signifie que ce pro n’a pas été inscrit avec le code d’un autre professionnel. Cela n’empêche pas son propre code de fonctionner." />
    <Card title="Code de parrainage de ce professionnel" size="small">
      {codes.length ? <Table rowKey="code" size="small" pagination={false} dataSource={codes} columns={[
        { title: "Code", dataIndex: "code" },
        { title: "Statut", dataIndex: "active", render: (value: boolean | number) => <Tag color={isActive(value) ? "green" : "red"}>{isActive(value) ? "Actif" : "Désactivé"}</Tag> },
        { title: "Filleuls", dataIndex: "referrals", render: (value?: number) => value ?? 0 },
        { title: "Gestion", render: (_, row: ProCode) => <Switch checked={isActive(row.active)} loading={codeMutation.isLoading} checkedChildren="Actif" unCheckedChildren="Désactivé" onChange={(active) => codeMutation.mutate({ code: row.code, active })} /> },
      ]} /> : <Typography.Text type="secondary">Aucun code trouvé pour ce professionnel.</Typography.Text>}
    </Card>
    <Card title="Programme professionnel — configuration globale" size="small">
      <Form form={configForm} layout="vertical" onFinish={(values) => configMutation.mutate({ ...config, ...values })}>
        <Space align="start" wrap>
          <Form.Item name="enabled" label="Programme actif" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="referrerRewardAmount" label="Récompense du parrain (XOF)" rules={[{ required: true }]}><InputNumber min={0} precision={0} /></Form.Item>
          <Form.Item name="referredWelcomeBonusAmount" label="Bonus de bienvenue du filleul (XOF)" rules={[{ required: true }]}><InputNumber min={0} precision={0} /></Form.Item>
          <Form.Item name="qualificationEvent" label="Condition de qualification"><Input disabled /></Form.Item>
        </Space>
        <Button type="primary" htmlType="submit" loading={configMutation.isLoading}>Enregistrer la configuration</Button>
      </Form>
    </Card>
    <Card title={`Parrainages liés à ce pro (${relationships.length})`} size="small">
      <Table rowKey="id" size="small" dataSource={relationships} columns={relationshipColumns} pagination={{ pageSize: 8 }} locale={{ emptyText: "Aucun parrainage lié à ce compte" }} />
    </Card>
    <Card title={`Récompenses liées à ce pro (${rewards.length})`} size="small">
      <Table rowKey="id" size="small" dataSource={rewards} columns={rewardColumns} pagination={{ pageSize: 8 }} locale={{ emptyText: "Aucune récompense enregistrée" }} />
    </Card>
    <Modal title="Annuler cette récompense ?" open={!!reverseTarget} onCancel={() => { setReverseTarget(null); setReverseReason(""); }} onOk={() => reverseMutation.mutate()} confirmLoading={reverseMutation.isLoading} okText="Annuler la récompense" okButtonProps={{ danger: true, disabled: !reverseReason.trim() }}>
      <Alert type="warning" showIcon message={reverseTarget ? `${Number(reverseTarget.amount).toLocaleString("fr-FR")} ${reverseTarget.currency || "XOF"} seront débités du coffre du parrain.` : "Cette récompense sera débitée du coffre du parrain."} />
      <Input.TextArea style={{ marginTop: 16 }} rows={3} value={reverseReason} onChange={(event) => setReverseReason(event.target.value)} placeholder="Motif obligatoire" maxLength={500} />
    </Modal>
  </Space>;
};

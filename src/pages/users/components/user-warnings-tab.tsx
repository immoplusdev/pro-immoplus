import { useState } from "react";
import { Alert, App, Button, Card, Empty, Input, InputNumber, Popconfirm, Skeleton, Space, Table, Tag, Typography } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { useCreateProReliabilityWarning, useProReliabilityWarnings, useResolveProReliabilityWarning } from "@/hooks/useProReliabilityWarnings";
import type { ProManualWarning } from "@/hooks/useProReliabilityWarnings";

const { Text } = Typography;

export function UserWarningsTab({ userId }: { userId: string }) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [reason, setReason] = useState("");
  const [resolutionAdvice, setResolutionAdvice] = useState("");
  const [pointsDeduction, setPointsDeduction] = useState(0);
  const warnings = useProReliabilityWarnings(userId);
  const create = useCreateProReliabilityWarning(userId);
  const resolve = useResolveProReliabilityWarning();
  const activeWarnings = warnings.data?.manualWarnings ?? [];

  const handleCreate = () => {
    if (!reason.trim() || !resolutionAdvice.trim()) return;
    create.mutate({ reason, resolutionAdvice, pointsDeduction }, {
      onSuccess: () => {
        setReason("");
        setResolutionAdvice("");
        setPointsDeduction(0);
        message.success("Avertissement envoyé au professionnel");
      },
      onError: () => message.error("Impossible de créer l’avertissement"),
    });
  };

  const columns = [
    { title: "Motif", dataIndex: "reason", key: "reason" },
    { title: "À faire", dataIndex: "resolutionAdvice", key: "resolutionAdvice", render: (value: string | null) => value || "—" },
    { title: "Score", key: "pointsDeduction", width: 150, render: (_: unknown, record: ProManualWarning) => record.pointsDeduction ? <Text type="danger">{record.pointsBefore} → {record.pointsAfter} (−{record.pointsDeduction})</Text> : "Aucun retrait" },
    { title: "Résidence", dataIndex: "residenceName", key: "residenceName", render: (name: string | null) => name || "Tout le compte" },
    { title: "Créé le", dataIndex: "createdAt", key: "createdAt", width: 160, render: (date: string) => dayjs(date).format("DD/MM/YYYY HH:mm") },
    {
      title: "Action",
      key: "action",
      width: 130,
      render: (_: unknown, record: ProManualWarning) => (
        <Popconfirm title="Lever cet avertissement ?" onConfirm={() => resolve.mutate(record.id, {
          onSuccess: () => message.success("Avertissement levé"),
          onError: () => message.error("Impossible de lever l’avertissement"),
        })}>
          <Button size="small" danger loading={resolve.isLoading && resolve.variables === record.id}>Lever</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%", marginTop: 16 }}>
      <Card title="Créer un avertissement" size="small">
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text type="secondary">Score de fiabilité actuel : <strong>{warnings.data?.points ?? "—"}/{warnings.data?.maxPoints ?? 100}</strong>. L’avertissement concernera tout le compte.</Text>
          <Text strong>Motif communiqué au professionnel</Text>
          <Input.TextArea maxLength={500} showCount rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Décrivez précisément le problème" />
          <Text strong>Comment corriger la situation</Text>
          <Input.TextArea maxLength={1000} showCount rows={3} value={resolutionAdvice} onChange={(event) => setResolutionAdvice(event.target.value)} placeholder="Indiquez une action concrète à effectuer" />
          <Space align="center"><Text strong>Points de fiabilité à retirer</Text><InputNumber min={0} max={100} value={pointsDeduction} onChange={(value) => setPointsDeduction(value ?? 0)} /></Space>
          <Text type="secondary">0 : simple avertissement. Un retrait est définitif à l’envoi ; la levée de l’avertissement ne restitue pas automatiquement les points.</Text>
          <Button type="primary" onClick={handleCreate} disabled={!reason.trim() || !resolutionAdvice.trim()} loading={create.isLoading}>Envoyer l’avertissement</Button>
        </Space>
      </Card>
      <Card title={<Space>Avertissements actifs <Tag color="orange">{activeWarnings.length}</Tag></Space>} size="small">
        {warnings.isLoading ? <Skeleton active /> : warnings.isError ? (
          <Alert type="error" showIcon message="Impossible de charger les avertissements" action={<Button size="small" onClick={() => warnings.refetch()}>Réessayer</Button>} />
        ) : activeWarnings.length ? (
          <Table rowKey="id" dataSource={activeWarnings} columns={columns} pagination={false} scroll={{ x: true }} />
        ) : (
          <Empty description="Aucun avertissement actif" />
        )}
      </Card>
      <Button type="link" onClick={() => navigate(`/admin/warnings?proId=${encodeURIComponent(userId)}`)}>Voir la gestion globale des avertissements</Button>
    </Space>
  );
}

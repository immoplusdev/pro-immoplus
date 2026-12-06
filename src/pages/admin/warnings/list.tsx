import { useMemo, useState } from "react";
import { Alert, App, Button, Card, Empty, Input, Popconfirm, Select, Space, Table, Tag, Typography } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import { useAllProReliabilityWarnings, useResolveProReliabilityWarning } from "@/hooks/useProReliabilityWarnings";
import type { ProManualWarning, WarningStatus } from "@/hooks/useProReliabilityWarnings";

const { Title, Text } = Typography;

export function ProWarningsAdminPage() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const rawStatus = searchParams.get("status");
  const status: WarningStatus | undefined = rawStatus === "ACTIVE" || rawStatus === "RESOLVED" ? rawStatus : undefined;
  const proId = searchParams.get("proId") ?? undefined;
  const query = useAllProReliabilityWarnings(status);
  const resolve = useResolveProReliabilityWarning();
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (query.data ?? []).filter((warning) => {
      if (proId && warning.proId !== proId) return false;
      return !needle || [warning.proFirstName, warning.proLastName, warning.proEmail, warning.proPhoneNumber, warning.reason, warning.resolutionAdvice, warning.residenceName].some((value) => value?.toLowerCase().includes(needle));
    });
  }, [query.data, search, proId]);

  const columns = [
    {
      title: "Professionnel",
      key: "pro",
      render: (_: unknown, row: ProManualWarning) => (
        <Space direction="vertical" size={0}>
          <Button type="link" style={{ padding: 0, height: "auto" }} onClick={() => navigate(`/users/edit/${row.proId}?tab=avertissements`)}>
            {[row.proFirstName, row.proLastName].filter(Boolean).join(" ") || "Professionnel"}
          </Button>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.proEmail || row.proPhoneNumber || row.proId}</Text>
        </Space>
      ),
    },
    { title: "Motif", dataIndex: "reason", key: "reason" },
    { title: "À faire", dataIndex: "resolutionAdvice", key: "resolutionAdvice", render: (value: string | null) => value || "—" },
    { title: "Score", key: "pointsDeduction", width: 150, render: (_: unknown, row: ProManualWarning) => row.pointsDeduction ? <Text type="danger">{row.pointsBefore} → {row.pointsAfter} (−{row.pointsDeduction})</Text> : "Aucun retrait" },
    { title: "Résidence", dataIndex: "residenceName", key: "residenceName", render: (name: string | null) => name || "Tout le compte" },
    { title: "Créé le", dataIndex: "createdAt", key: "createdAt", width: 160, render: (date: string) => dayjs(date).format("DD/MM/YYYY HH:mm") },
    { title: "Statut", dataIndex: "status", key: "status", width: 120, render: (value: WarningStatus) => <Tag color={value === "ACTIVE" ? "orange" : "default"}>{value === "ACTIVE" ? "Actif" : "Levé"}</Tag> },
    {
      title: "Action",
      key: "action",
      width: 130,
      render: (_: unknown, row: ProManualWarning) => row.status === "ACTIVE" ? (
        <Popconfirm title="Lever cet avertissement ?" onConfirm={() => resolve.mutate(row.id, {
          onSuccess: () => message.success("Avertissement levé"),
          onError: () => message.error("Impossible de lever l’avertissement"),
        })}>
          <Button size="small" danger loading={resolve.isLoading && resolve.variables === row.id}>Lever</Button>
        </Popconfirm>
      ) : <Text type="secondary">—</Text>,
    },
  ];

  return (
    <Card>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>Avertissements professionnels</Title>
          <Text type="secondary">Consultez et levez les avertissements manuels adressés aux pros.</Text>
        </div>
        <Space wrap>
          <Input.Search allowClear placeholder="Rechercher un pro ou un motif" style={{ width: 320 }} value={search} onChange={(event) => setSearch(event.target.value)} />
          <Select
            aria-label="Statut"
            value={status ?? "ALL"}
            style={{ width: 180 }}
            options={[{ value: "ALL", label: "Tous les statuts" }, { value: "ACTIVE", label: "Actifs" }, { value: "RESOLVED", label: "Levés" }]}
            onChange={(value) => setSearchParams((previous) => {
              const next = new URLSearchParams(previous);
              if (value === "ALL") next.delete("status");
              else next.set("status", value);
              return next;
            }, { replace: true })}
          />
          {proId && <Button onClick={() => setSearchParams((previous) => {
            const next = new URLSearchParams(previous);
            next.delete("proId");
            return next;
          }, { replace: true })}>Tous les professionnels</Button>}
          <Button onClick={() => query.refetch()} loading={query.isFetching}>Actualiser</Button>
        </Space>
        {query.isError ? (
          <Alert type="error" showIcon message="Impossible de charger les avertissements" description="Vérifiez que l’API expose la route admin/pro-reliability/warnings." action={<Button size="small" onClick={() => query.refetch()}>Réessayer</Button>} />
        ) : (
            <Table<ProManualWarning>
            rowKey="id"
            loading={query.isLoading || resolve.isLoading}
            dataSource={rows}
            columns={columns}
            locale={{ emptyText: <Empty description="Aucun avertissement" /> }}
            pagination={{ pageSize: 20, showSizeChanger: true, pageSizeOptions: ["20", "50", "100"], showTotal: (total) => `${total} avertissement(s)` }}
            scroll={{ x: 1000 }}
          />
        )}
      </Space>
    </Card>
  );
}

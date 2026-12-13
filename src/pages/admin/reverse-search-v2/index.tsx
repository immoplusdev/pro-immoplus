import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Spin, Table, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { API_URL } from "@/configs/app.config";
import { axiosInstance } from "@/lib/providers/utils/axios";

const { Title, Text } = Typography;
const BASE = `${API_URL}/admin/reverse-searches/v2`;

type Session = { sessionId: string; status: string; customerId: string | null; guest: boolean; seriesId: string; createdAt: string; wavesCount: number; paymentsCount: number };
type Candidate = { listingId: string; position: number; title?: string; score?: number; control: null | { decision: string; targetWave?: number | null; availableFromAt?: string | null; priority?: number; reason: string } };
type CandidateResponse = { sessionId: string; seriesId: string; nextWaveNumber: number; waveSize: number; candidates: Candidate[] };
type Envelope<T> = { data: T };

export function ReverseSearchV2AdminPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [candidates, setCandidates] = useState<CandidateResponse>();
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [editing, setEditing] = useState<Candidate>();
  const [form] = Form.useForm();

  const loadSessions = useCallback(async () => {
    setBusy(true);
    try {
      const response = await axiosInstance.get<Envelope<{ items: Session[] }>>(`${BASE}/sessions`, { params: { page: 1, limit: 100 } });
      setSessions(response.data?.data?.items ?? []);
    } catch {
      message.error("Impossible de charger les sessions Reverse Search V2.");
    } finally { setBusy(false); }
  }, []);

  const loadCandidates = useCallback(async (sessionId: string) => {
    setSelected(sessionId);
    setLoadingCandidates(true);
    try {
      const { data } = await axiosInstance.get<Envelope<CandidateResponse>>(`${BASE}/sessions/${encodeURIComponent(sessionId)}/candidates`);
      setCandidates(data.data);
    } catch {
      setCandidates(undefined);
      message.error("Impossible de charger les candidates de cette session.");
    } finally { setLoadingCandidates(false); }
  }, []);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const openControl = (candidate: Candidate, decision: "INCLUDE" | "EXCLUDE" | "DEFER") => {
    setEditing(candidate);
    form.setFieldsValue({ decision, reason: candidate.control?.reason, priority: candidate.control?.priority ?? 0, targetWave: candidate.control?.targetWave ?? (candidates?.nextWaveNumber ?? 1) + 1, availableFromAt: candidate.control?.availableFromAt ? dayjs(candidate.control.availableFromAt) : null });
  };

  const submitControl = async () => {
    if (!selected || !editing) return;
    try {
      const values = await form.validateFields();
      const body = { ...values, availableFromAt: values.availableFromAt ? values.availableFromAt.toISOString() : null };
      await axiosInstance.patch(`${BASE}/sessions/${encodeURIComponent(selected)}/candidates/${encodeURIComponent(editing.listingId)}`, body, { idempotencyKey: crypto.randomUUID() });
      message.success("Contrôle enregistré.");
      setEditing(undefined);
      await loadCandidates(selected);
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      message.error("La décision n’a pas pu être enregistrée. Vérifiez votre permission et réessayez.");
    }
  };

  const columns: ColumnsType<Candidate> = [
    { title: "Position", dataIndex: "position", width: 90 },
    { title: "Résidence", dataIndex: "title", render: (value: string | undefined, row) => <><Text strong>{value || row.listingId}</Text><br /><Text type="secondary">{row.listingId}</Text></> },
    { title: "Score", dataIndex: "score", width: 90, render: (value?: number) => value == null ? "—" : Math.round(value) },
    { title: "Contrôle actuel", dataIndex: "control", width: 150, render: (control: Candidate["control"]) => control ? <Tag color={control.decision === "INCLUDE" ? "green" : control.decision === "EXCLUDE" ? "red" : "orange"}>{control.decision}</Tag> : <Text type="secondary">Automatique</Text> },
    { title: "Disponibilité prévue", dataIndex: "control", width: 190, render: (control: Candidate["control"]) => control?.availableFromAt ? dayjs(control.availableFromAt).format("DD/MM/YYYY HH:mm") : "—" },
    { title: "Actions", width: 245, render: (_: unknown, row) => <Space wrap><Button size="small" onClick={() => openControl(row, "INCLUDE")}>Inclure</Button><Button size="small" onClick={() => openControl(row, "DEFER")}>Reporter</Button><Button size="small" danger onClick={() => openControl(row, "EXCLUDE")}>Exclure</Button></Space> },
  ];

  return <div style={{ padding: 24 }}>
    <Space align="center" style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }}><div><Title level={3} style={{ margin: 0 }}>Reverse Search V2</Title><Text type="secondary">Sessions et contrôle des résidences proposées dans les prochaines vagues.</Text></div><Button onClick={() => void loadSessions()}>Actualiser</Button></Space>
    <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Les décisions ne modifient pas les vagues déjà créées. Chaque modification exige un motif et est journalisée." />
    <Card title="Sessions récentes" style={{ marginBottom: 20 }}>
      <Table rowKey="sessionId" loading={busy} dataSource={sessions} size="small" pagination={{ pageSize: 10 }} scroll={{ x: 760 }} columns={[
        { title: "Session", dataIndex: "sessionId", ellipsis: true }, { title: "Statut", dataIndex: "status", width: 130 }, { title: "Série", dataIndex: "seriesId", ellipsis: true }, { title: "Vagues", dataIndex: "wavesCount", width: 80 }, { title: "Paiements", dataIndex: "paymentsCount", width: 100 }, { title: "Créée le", dataIndex: "createdAt", width: 160, render: (value: string) => value ? dayjs(value).format("DD/MM/YYYY HH:mm") : "—" }, { title: "", width: 130, render: (_: unknown, row: Session) => <Button type={selected === row.sessionId ? "primary" : "default"} size="small" onClick={() => void loadCandidates(row.sessionId)}>Voir candidates</Button> },
      ]} />
    </Card>
    {selected && <Card title={`Candidates · ${selected}`} extra={candidates && <Text type="secondary">Prochaine vague : {candidates.nextWaveNumber} · Taille : {candidates.waveSize}</Text>}>
      {loadingCandidates ? <Spin /> : candidates ? <Table rowKey="listingId" dataSource={candidates.candidates} columns={columns} size="small" pagination={{ pageSize: 10 }} scroll={{ x: 900 }} /> : <Text type="secondary">Aucune candidate à afficher.</Text>}
    </Card>}
    <Modal title="Contrôler cette résidence" open={!!editing} onCancel={() => setEditing(undefined)} onOk={() => void submitControl()} okText="Enregistrer" destroyOnClose>
      <Form form={form} layout="vertical">
        <Form.Item name="decision" label="Décision" rules={[{ required: true }]}><Select options={[{ value: "INCLUDE", label: "Inclure dans la prochaine vague" }, { value: "DEFER", label: "Reporter à une vague ultérieure" }, { value: "EXCLUDE", label: "Exclure de cette série" }]} /></Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "DEFER" ? <Form.Item name="targetWave" label="Vague cible"><InputNumber min={candidates?.nextWaveNumber ?? 1} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") !== "EXCLUDE" ? <Form.Item name="availableFromAt" label="Disponible à partir du (facultatif)"><DatePicker showTime style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "INCLUDE" ? <Form.Item name="priority" label="Priorité (0 à 10000)"><InputNumber min={0} max={10000} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item name="reason" label="Motif obligatoire" rules={[{ required: true, min: 3, max: 500, message: "Le motif doit contenir entre 3 et 500 caractères." }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

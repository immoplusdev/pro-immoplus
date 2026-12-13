import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Spin, Table, Tag, Typography, message } from "antd";
import axios from "axios";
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
type ResidenceOption = { residenceId: string; name?: string | null; commune?: string | null; address?: string | null; pricePerNight?: number };
type ResidenceSearchResponse = { sessionId: string; query: string; total: number; residences: ResidenceOption[] };

function apiErrorText(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return fallback;
  const raw = error.response?.data as { message?: string | string[]; code?: string; error?: string | { code?: string; message?: string | string[]; details?: unknown } } | undefined;
  const nested = raw?.error;
  const body = nested && typeof nested === "object" ? nested : raw;
  const detail = Array.isArray(body?.message) ? body?.message.join(" · ") : body?.message;
  const status = error.response?.status ? `HTTP ${error.response.status}` : undefined;
  return [status, body?.code, detail || (typeof nested === "string" ? nested : undefined) || error.message].filter(Boolean).join(" — ") || fallback;
}

export function ReverseSearchV2AdminPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [candidates, setCandidates] = useState<CandidateResponse>();
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [editing, setEditing] = useState<Candidate>();
  const [manualInclude, setManualInclude] = useState(false);
  const [residenceSearch, setResidenceSearch] = useState("");
  const [residenceOptions, setResidenceOptions] = useState<ResidenceOption[]>([]);
  const [searchingResidences, setSearchingResidences] = useState(false);
  const [residenceSearchFailed, setResidenceSearchFailed] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    const query = residenceSearch.trim();
    if (!manualInclude || !selected || query.length < 2) {
      setResidenceOptions([]);
      setSearchingResidences(false);
      setResidenceSearchFailed(false);
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setSearchingResidences(true);
      setResidenceSearchFailed(false);
      try {
        const { data } = await axiosInstance.get<Envelope<ResidenceSearchResponse>>(
          `${BASE}/sessions/${encodeURIComponent(selected)}/residences/search`,
          { params: { q: query, limit: 20 }, signal: controller.signal },
        );
        setResidenceOptions(data.data?.residences ?? []);
      } catch {
        if (!controller.signal.aborted) {
          setResidenceOptions([]);
          setResidenceSearchFailed(true);
        }
      } finally {
        if (!controller.signal.aborted) setSearchingResidences(false);
      }
    }, 250);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [manualInclude, residenceSearch, selected]);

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
    } catch (error) {
      setCandidates(undefined);
      message.error(apiErrorText(error, "Impossible de charger les candidates de cette session."));
    } finally { setLoadingCandidates(false); }
  }, []);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const openControl = (candidate: Candidate, decision: "INCLUDE" | "EXCLUDE" | "DEFER") => {
    setManualInclude(false);
    setEditing(candidate);
    form.resetFields();
    form.setFieldsValue({ residenceId: candidate.listingId, decision, reason: candidate.control?.reason, priority: candidate.control?.priority ?? 0, targetWave: candidate.control?.targetWave ?? (candidates?.nextWaveNumber ?? 1) + 1, availableFromAt: candidate.control?.availableFromAt ? dayjs(candidate.control.availableFromAt) : null });
  };

  const openManualInclude = () => {
    setManualInclude(true);
    setEditing({ listingId: "", position: 0, control: null });
    form.resetFields();
    setResidenceSearch("");
    form.setFieldsValue({ decision: "INCLUDE", priority: 0, availableFromAt: null, residenceIds: [] });
  };

  const submitControl = async () => {
    if (!selected || !editing) return;
    try {
      const values = await form.validateFields();
      const { residenceId, ...rest } = values;
      const body = { ...rest, availableFromAt: values.availableFromAt ? values.availableFromAt.toISOString() : null };
      if (manualInclude) {
        const residenceIds: string[] = values.residenceIds;
        const failed: { id: string; error: unknown }[] = [];
        let succeeded = 0;
        for (const id of residenceIds) {
          try {
            await axiosInstance.patch(
              `${BASE}/sessions/${encodeURIComponent(selected)}/candidates/${encodeURIComponent(id)}`,
              { decision: "INCLUDE", reason: values.reason, priority: values.priority ?? 0, availableFromAt: values.availableFromAt ? values.availableFromAt.toISOString() : null },
              { idempotencyKey: crypto.randomUUID() },
            );
            succeeded += 1;
          } catch (error) { failed.push({ id, error }); }
        }
        if (succeeded) message.success(`${succeeded} résidence(s) ajoutée(s) à la prochaine vague.`);
        if (failed.length) message.error(`${failed.length} résidence(s) refusée(s) : ${failed.map((item) => `${item.id} (${apiErrorText(item.error, "erreur API")})`).join(" ; ")}`);
        if (succeeded === 0) return;
        if (failed.length) {
          form.setFieldValue("residenceIds", failed.map((item) => item.id));
          await loadCandidates(selected);
          return;
        }
      } else {
        await axiosInstance.patch(`${BASE}/sessions/${encodeURIComponent(selected)}/candidates/${encodeURIComponent(residenceId || editing.listingId)}`, body, { idempotencyKey: crypto.randomUUID() });
        message.success("Contrôle enregistré.");
      }
      setEditing(undefined);
      setManualInclude(false);
      await loadCandidates(selected);
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      message.error(apiErrorText(error, "La décision n’a pas pu être enregistrée."));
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
    {selected && <Card title={`Candidates · ${selected}`} extra={<Space><Button onClick={openManualInclude}>Ajouter par identifiant</Button>{candidates && <Text type="secondary">Prochaine vague : {candidates.nextWaveNumber} · Taille : {candidates.waveSize}</Text>}</Space>}>
      {loadingCandidates ? <Spin /> : candidates ? <Table rowKey="listingId" dataSource={candidates.candidates} columns={columns} size="small" pagination={{ pageSize: 10 }} scroll={{ x: 900 }} locale={{ emptyText: "Aucune candidate automatiquement éligible. Vous pouvez ajouter une résidence par identifiant." }} /> : <Text type="secondary">L’aperçu n’a pas pu être chargé. L’erreur API affichée indique maintenant la cause.</Text>}
    </Card>}
    <Modal title={manualInclude ? "Ajouter une résidence à la prochaine vague" : "Contrôler cette résidence"} open={!!editing} onCancel={() => { setEditing(undefined); setManualInclude(false); }} onOk={() => void submitControl()} okText="Enregistrer" destroyOnClose>
      <Form form={form} layout="vertical">
        {manualInclude ? <Form.Item name="residenceIds" label="Résidences à ajouter" rules={[{ required: true, type: "array", min: 1, message: "Sélectionnez au moins une résidence." }]}>
          <Select
            mode="multiple"
            showSearch
            filterOption={false}
            onSearch={setResidenceSearch}
            loading={searchingResidences}
            placeholder="Rechercher une résidence admissible (nom, adresse ou identifiant)"
            notFoundContent={residenceSearch.trim().length < 2 ? "Saisissez au moins 2 caractères" : searchingResidences ? "Recherche…" : residenceSearchFailed ? "Recherche impossible" : "Aucune résidence admissible pour ce séjour"}
            options={residenceOptions.map((residence) => {
              const place = [residence.commune, residence.address].filter(Boolean).join(" · ");
              return { value: residence.residenceId, label: `${residence.name || "Sans nom"}${place ? ` · ${place}` : ""} · ${residence.residenceId}` };
            })}
          />
        </Form.Item> : null}
        {manualInclude ? <><Form.Item name="decision" hidden><Input /></Form.Item><Text type="secondary">Décision : inclusion dans la prochaine vague. L’API vérifiera l’admissibilité et la disponibilité de la résidence.</Text></> : <Form.Item name="decision" label="Décision" rules={[{ required: true }]}><Select options={[{ value: "INCLUDE", label: "Inclure dans la prochaine vague" }, { value: "DEFER", label: "Reporter à une vague ultérieure" }, { value: "EXCLUDE", label: "Exclure de cette série" }]} /></Form.Item>}
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "DEFER" ? <Form.Item name="targetWave" label="Vague cible"><InputNumber min={candidates?.nextWaveNumber ?? 1} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") !== "EXCLUDE" ? <Form.Item name="availableFromAt" label="Disponible à partir du (facultatif)"><DatePicker showTime style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "INCLUDE" ? <Form.Item name="priority" label="Priorité (0 à 10000)"><InputNumber min={0} max={10000} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item name="reason" label="Motif obligatoire" rules={[{ required: true, min: 3, max: 500, message: "Le motif doit contenir entre 3 et 500 caractères." }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

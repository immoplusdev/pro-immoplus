import { useCallback, useEffect, useState } from "react";
import { Alert, Button, Card, Checkbox, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Spin, Table, Tabs, Tag, Typography, message } from "antd";
import axios from "axios";
import { useList } from "@refinedev/core";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { API_URL } from "@/configs/app.config";
import { axiosInstance } from "@/lib/providers/utils/axios";
import { AvailabilityConfirmationTab } from "./availability-confirmation-tab";

const { Title, Text } = Typography;
const BASE = `${API_URL}/admin/reverse-searches/v2`;

type Session = { sessionId: string; status: string; customerId: string | null; guest: boolean; seriesId: string; createdAt: string; wavesCount: number; paymentsCount: number };
type Candidate = { listingId: string; position: number; title?: string; score?: number; control: null | { decision: string; targetWave?: number | null; availableFromAt?: string | null; priority?: number; reason: string } };
type CandidateResponse = { sessionId: string; seriesId: string; nextWaveNumber: number; waveSize: number; criteria: { checkIn: string; checkOut: string; guests: number }; candidates: Candidate[] };
type Envelope<T> = { data: T };
type ResidenceOption = { id: string; nom?: string | null; ville?: { nom?: string | null } | string | null; commune?: { nom?: string | null } | string | null; statusValidation?: string | null; residenceDisponible?: boolean | number | null };
type ResidenceEligibility = { residenceId: string; stay: { checkIn: string; checkOut: string; guests: number }; checks: { validated: boolean; active: boolean; capacity: boolean; hostEligible: boolean; stayAvailable: boolean }; blockers: string[] };
type TestScenario = { scenarioId: string; residenceIds: string[]; residenceCount: number; commune: string | null; checkIn: string; checkOut: string; guests: number; address: string; latitude: number; longitude: number; requiresAdminConfirmation: boolean };

const relationName = (value: ResidenceOption["ville"]) => typeof value === "object" && value ? value.nom : typeof value === "string" ? value : null;
const isValidatedAndActive = (residence: ResidenceOption) =>
  residence.statusValidation?.toLowerCase() === "valide" &&
  (residence.residenceDisponible === true || Number(residence.residenceDisponible) === 1);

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
  const [testPrepareOpen, setTestPrepareOpen] = useState(false);
  const [testPrepareResult, setTestPrepareResult] = useState<Record<string, unknown>>();
  const [testScenarios, setTestScenarios] = useState<TestScenario[]>([]);
  const [loadingTestScenarios, setLoadingTestScenarios] = useState(false);
  const [residenceSearch, setResidenceSearch] = useState("");
  const [selectedResidenceIds, setSelectedResidenceIds] = useState<string[]>([]);
  const [eligibilityByResidence, setEligibilityByResidence] = useState<Record<string, ResidenceEligibility | null>>({});
  const [loadingEligibility, setLoadingEligibility] = useState(false);
  const [form] = Form.useForm();
  const [testPrepareForm] = Form.useForm();
  const residenceSearchQuery = useList<ResidenceOption>({
    resource: "residences",
    pagination: { current: 1, pageSize: 20 },
    filters: [{ field: "q", operator: "contains", value: residenceSearch.trim() }],
    queryOptions: { enabled: (manualInclude || testPrepareOpen) && residenceSearch.trim().length >= 2, keepPreviousData: true },
  });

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
    setSelectedResidenceIds([]);
    setEligibilityByResidence({});
    form.setFieldsValue({ decision: "INCLUDE", priority: 0, availableFromAt: null, residenceIds: [], forceHostEligibility: false, forceAvailability: false });
  };

  const openTestPreparation = () => {
    setTestPrepareResult(undefined);
    setResidenceSearch("");
    testPrepareForm.resetFields();
    testPrepareForm.setFieldsValue({ guests: 1, reason: "Préparation d'un scénario de test mobile" });
    setTestPrepareOpen(true);
  };

  const prepareMobileTest = async () => {
    try {
      const values = await testPrepareForm.validateFields();
      const response = await axiosInstance.post<Envelope<Record<string, unknown>>>(
        `${BASE}/test-residences/prepare`,
        {
          residenceIds: values.residenceIds,
          checkIn: values.stayRange[0].format("YYYY-MM-DD"),
          checkOut: values.stayRange[1].format("YYYY-MM-DD"),
          guests: values.guests,
          reason: values.reason,
        },
        { idempotencyKey: crypto.randomUUID() },
      );
      setTestPrepareResult(response.data.data);
      message.success("Résidences préparées. Copiez les critères dans le scénario mobile.");
    } catch (error) {
      if (error && typeof error === "object" && "errorFields" in error) return;
      message.error(apiErrorText(error, "Impossible de préparer les résidences de test."));
    }
  };

  const findTestScenarios = async () => {
    try {
      const values = testPrepareForm.getFieldsValue();
      setLoadingTestScenarios(true);
      const { data } = await axiosInstance.post<Envelope<{ scenarios: TestScenario[] }>>(`${BASE}/test-residences/scenarios`, {
        from: values.dateRange?.[0]?.format("YYYY-MM-DD"),
        to: values.dateRange?.[1]?.add(1, "day").format("YYYY-MM-DD"),
        guests: values.guests ?? 1,
      });
      setTestScenarios(data.data.scenarios ?? []);
      if (!data.data.scenarios?.length) message.info("Aucun scénario préparables trouvé sur cette période. Essayez d’élargir les dates.");
    } catch (error) { message.error(apiErrorText(error, "Impossible de rechercher des scénarios.")); }
    finally { setLoadingTestScenarios(false); }
  };

  const selectTestScenario = (scenario: TestScenario) => {
    testPrepareForm.setFieldsValue({ residenceIds: scenario.residenceIds, stayRange: [dayjs(scenario.checkIn), dayjs(scenario.checkOut)], guests: scenario.guests });
    message.success(`${scenario.residenceCount} résidence(s) sélectionnée(s) pour ${scenario.commune ?? "la zone"}.`);
  };

  const inspectResidences = async (ids: string[]) => {
    setSelectedResidenceIds(ids);
    setEligibilityByResidence({});
    if (!selected || ids.length === 0) return;
    setLoadingEligibility(true);
    try {
      const entries = await Promise.all(ids.map(async (id) => {
        try {
          const { data } = await axiosInstance.get<Envelope<ResidenceEligibility>>(
            `${BASE}/sessions/${encodeURIComponent(selected)}/residences/${encodeURIComponent(id)}/eligibility`,
          );
          return [id, data.data] as const;
        } catch {
          return [id, null] as const;
        }
      }));
      setEligibilityByResidence(Object.fromEntries(entries));
    } finally {
      setLoadingEligibility(false);
    }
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
              { decision: "INCLUDE", reason: values.reason, priority: values.priority ?? 0, availableFromAt: values.availableFromAt ? values.availableFromAt.toISOString() : null, forceHostEligibility: values.forceHostEligibility === true, forceAvailability: values.forceAvailability === true },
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
    <Space align="center" style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }}><div><Title level={3} style={{ margin: 0 }}>Reverse Search V2</Title><Text type="secondary">Sessions, disponibilité et contrôle des résidences proposées.</Text></div><Space><Button onClick={openTestPreparation}>Préparer un test mobile</Button><Button onClick={() => void loadSessions()}>Actualiser</Button></Space></Space>
    <Tabs items={[
      {
        key: "sessions",
        label: "Sessions et candidates",
        children: <>
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Les décisions ne modifient pas les vagues déjà créées. Chaque modification exige un motif et est journalisée." />
          <Card title="Sessions récentes" style={{ marginBottom: 20 }}>
            <Table rowKey="sessionId" loading={busy} dataSource={sessions} size="small" pagination={{ pageSize: 10 }} scroll={{ x: 760 }} columns={[
              { title: "Session", dataIndex: "sessionId", ellipsis: true }, { title: "Statut", dataIndex: "status", width: 130 }, { title: "Série", dataIndex: "seriesId", ellipsis: true }, { title: "Vagues", dataIndex: "wavesCount", width: 80 }, { title: "Paiements", dataIndex: "paymentsCount", width: 100 }, { title: "Créée le", dataIndex: "createdAt", width: 160, render: (value: string) => value ? dayjs(value).format("DD/MM/YYYY HH:mm") : "—" }, { title: "", width: 130, render: (_: unknown, row: Session) => <Button type={selected === row.sessionId ? "primary" : "default"} size="small" onClick={() => void loadCandidates(row.sessionId)}>Voir candidates</Button> },
            ]} />
          </Card>
          {selected && <Card title={`Candidates · ${selected}`} extra={<Space><Button onClick={openManualInclude}>Ajouter par identifiant</Button>{candidates && <Text type="secondary">Prochaine vague : {candidates.nextWaveNumber} · Taille : {candidates.waveSize}</Text>}</Space>}>
            {loadingCandidates ? <Spin /> : candidates ? <Table rowKey="listingId" dataSource={candidates.candidates} columns={columns} size="small" pagination={{ pageSize: 10 }} scroll={{ x: 900 }} locale={{ emptyText: "Aucune candidate automatiquement éligible. Vous pouvez ajouter une résidence par identifiant." }} /> : <Text type="secondary">L’aperçu n’a pas pu être chargé. L’erreur API affichée indique maintenant la cause.</Text>}
          </Card>}
        </>,
      },
      {
        key: "availability",
        label: "Confirmer une disponibilité",
        children: <AvailabilityConfirmationTab sessions={sessions} onUpdated={loadCandidates} />,
      },
    ]} />
    <Modal title={manualInclude ? "Ajouter une résidence à la prochaine vague" : "Contrôler cette résidence"} open={!!editing} onCancel={() => { setEditing(undefined); setManualInclude(false); }} onOk={() => void submitControl()} okText="Enregistrer" destroyOnClose>
      <Form form={form} layout="vertical">
        {manualInclude ? <Form.Item name="residenceIds" label="Résidences à ajouter" rules={[{ required: true, type: "array", min: 1, message: "Sélectionnez au moins une résidence." }]}>
          <Select
            mode="multiple"
            showSearch
            filterOption={false}
            onSearch={setResidenceSearch}
            onChange={(ids: string[]) => void inspectResidences(ids)}
            loading={residenceSearchQuery.isFetching}
            placeholder="Rechercher dans toutes les résidences (2 caractères minimum)"
            notFoundContent={residenceSearch.trim().length < 2 ? "Saisissez au moins 2 caractères" : residenceSearchQuery.isFetching ? "Recherche…" : residenceSearchQuery.isError ? "Recherche impossible" : "Aucune résidence trouvée"}
            options={(residenceSearchQuery.data?.data ?? []).filter(isValidatedAndActive).map((residence) => {
              const place = [relationName(residence.ville), relationName(residence.commune)].filter(Boolean).join(" · ");
              return { value: residence.id, label: `${residence.nom || "Sans nom"}${place ? ` · ${place}` : ""} · ${residence.id}` };
            })}
          />
        </Form.Item> : null}
        {manualInclude && selectedResidenceIds.length > 0 ? <>
          <div style={{ marginBottom: 12 }}>
            <Text strong>Contrôles pour le séjour de la session</Text>
            {loadingEligibility ? <div><Spin size="small" /> <Text type="secondary"> Vérification des critères…</Text></div> : null}
            {selectedResidenceIds.map((id) => {
              const status = eligibilityByResidence[id];
              return <div key={id} style={{ marginTop: 8 }}>
                <Text>{id}: </Text>{status ? <>
                  <Tag color={status.checks.hostEligible ? "green" : "red"}>Hôte V2 {status.checks.hostEligible ? "admis" : "non admis"}</Tag>
                  <Tag color={status.checks.stayAvailable ? "green" : "red"}>Nuits {status.checks.stayAvailable ? "confirmées" : "à vérifier"}</Tag>
                  {!status.checks.validated || !status.checks.active || !status.checks.capacity ? <Tag color="red">Validation, statut ou capacité bloquant</Tag> : null}
                  {status.blockers.length ? <Text type="secondary">{status.blockers.join(", ")}</Text> : null}
                </> : <Text type="secondary">Critères indisponibles pour cette résidence.</Text>}
              </div>;
            })}
          </div>
          <Form.Item name="forceHostEligibility" valuePropName="checked"><Checkbox>Forcer l’admission de l’hôte au programme V2</Checkbox></Form.Item>
          <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="L’admission V2 s’applique à toutes les résidences de cet hôte." />
          <Form.Item name="forceAvailability" valuePropName="checked"><Checkbox>Confirmer administrativement les nuits du séjour</Checkbox></Form.Item>
          <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Confirmez les nuits uniquement après vérification réelle auprès de l’hôte. Une nuit occupée ne sera jamais remplacée." />
          <Form.Item name="decision" hidden><Input /></Form.Item>
          <Text type="secondary">L’ajout ne contourne pas la validation, la publication ni la capacité du logement.</Text>
        </> : manualInclude ? <><Form.Item name="decision" hidden><Input /></Form.Item><Text type="secondary">Sélectionnez des résidences pour voir les critères de cette session.</Text></> : <Form.Item name="decision" label="Décision" rules={[{ required: true }]}><Select options={[{ value: "INCLUDE", label: "Inclure dans la prochaine vague" }, { value: "DEFER", label: "Reporter à une vague ultérieure" }, { value: "EXCLUDE", label: "Exclure de cette série" }]} /></Form.Item>}
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "DEFER" ? <Form.Item name="targetWave" label="Vague cible"><InputNumber min={candidates?.nextWaveNumber ?? 1} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") !== "EXCLUDE" ? <Form.Item name="availableFromAt" label="Disponible à partir du (facultatif)"><DatePicker showTime style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.decision !== b.decision}>{({ getFieldValue }) => getFieldValue("decision") === "INCLUDE" ? <Form.Item name="priority" label="Priorité (0 à 10000)"><InputNumber min={0} max={10000} precision={0} style={{ width: "100%" }} /></Form.Item> : null}</Form.Item>
        <Form.Item name="reason" label="Motif obligatoire" rules={[{ required: true, min: 3, max: 500, message: "Le motif doit contenir entre 3 et 500 caractères." }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
      </Form>
    </Modal>
    <Modal
      title="Préparer des résidences réelles pour le mobile"
      open={testPrepareOpen}
      onCancel={() => { setTestPrepareOpen(false); setTestPrepareResult(undefined); }}
      okText={testPrepareResult ? "Terminé" : "Préparer et générer les critères"}
      cancelText={testPrepareResult ? "Fermer" : "Annuler"}
      onOk={testPrepareResult ? () => { setTestPrepareOpen(false); setTestPrepareResult(undefined); } : () => void prepareMobileTest()}
      destroyOnClose
      width={720}
    >
      {testPrepareResult ? <>
        <Alert type="success" showIcon style={{ marginBottom: 12 }} message="Les hôtes et nuits sélectionnés sont préparés. Aucune session n’a été créée." description="Copiez cet objet criteria dans PATCH /sessions/{sessionId}/criteria après avoir créé une session mobile invitée." />
        <Input.TextArea readOnly rows={12} value={JSON.stringify(testPrepareResult, null, 2)} />
        <Button style={{ marginTop: 8 }} onClick={() => { const criteria = testPrepareResult.criteria; void navigator.clipboard.writeText(JSON.stringify(criteria, null, 2)); message.success("Critères copiés."); }}>Copier uniquement criteria</Button>
      </> : <>
        <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Cette opération modifie les données dev réelles." description="L’admission V2 est globale à l’hôte et reste active jusqu’à révocation manuelle. Les nuits choisies seront confirmées jusqu’à expiration après le séjour. Les nuits occupées ou avec réservation ne seront pas forcées." />
        <Form form={testPrepareForm} layout="vertical">
          <Form.Item name="dateRange" label="Période de recherche des scénarios" rules={[{ required: true, message: "Choisissez une période." }]}><DatePicker.RangePicker style={{ width: "100%" }} disabledDate={(date) => date.isBefore(dayjs(), "day")} /></Form.Item>
          <Form.Item name="guests" label="Voyageurs" initialValue={1}><InputNumber min={1} max={20} precision={0} style={{ width: "100%" }} /></Form.Item>
          <Button onClick={() => void findTestScenarios()} loading={loadingTestScenarios} style={{ marginBottom: 12 }}>Rechercher automatiquement des scénarios</Button>
          {testScenarios.length ? <div style={{ marginBottom: 16 }}><Text strong>Scénarios trouvés — sélectionnez-en un :</Text>{testScenarios.map((scenario) => <Card key={scenario.scenarioId} size="small" style={{ marginTop: 8 }} title={`${scenario.commune ?? "Zone"} · ${scenario.checkIn} → ${scenario.checkOut}`} extra={<Button type="link" onClick={() => selectTestScenario(scenario)}>Utiliser</Button>}><Text>{scenario.residenceCount} résidences · {scenario.guests} voyageur(s)</Text>{scenario.requiresAdminConfirmation ? <Tag color="orange" style={{ marginLeft: 8 }}>Confirmation admin requise à la préparation</Tag> : <Tag color="green" style={{ marginLeft: 8 }}>Nuits déjà confirmées</Tag>}</Card>)}</div> : null}
          <Form.Item name="residenceIds" label="Résidences à préparer (dans le rayon de 5 km du centre du scénario, communes différentes admises)" rules={[{ required: true, type: "array", min: 1, max: 20 }]}>
            <Select mode="multiple" showSearch filterOption={false} onSearch={setResidenceSearch} loading={residenceSearchQuery.isFetching} placeholder="Rechercher les résidences validées (2 caractères minimum)" notFoundContent={residenceSearch.trim().length < 2 ? "Saisissez au moins 2 caractères" : residenceSearchQuery.isFetching ? "Recherche…" : "Aucune résidence validée trouvée"} options={(residenceSearchQuery.data?.data ?? []).filter(isValidatedAndActive).map((residence) => ({ value: residence.id, label: `${residence.nom || "Sans nom"} · ${relationName(residence.commune) || relationName(residence.ville) || ""} · ${residence.id}` }))} />
          </Form.Item>
          <Form.Item name="stayRange" label="Dates du séjour de test" rules={[{ required: true, message: "Choisissez les dates du séjour." }]}><DatePicker.RangePicker style={{ width: "100%" }} disabledDate={(date) => date.isBefore(dayjs(), "day")} /></Form.Item>
          <Form.Item name="reason" label="Motif obligatoire" rules={[{ required: true, min: 3, max: 500 }]}><Input.TextArea rows={2} maxLength={500} /></Form.Item>
          <Form.Item name="confirmRealChanges" valuePropName="checked" rules={[{ validator: (_, value) => value ? Promise.resolve() : Promise.reject(new Error("Confirmez que vous comprenez les changements sur les données dev réelles.")) }]}><Checkbox>Je confirme la préparation réelle des hôtes et disponibilités sur l’environnement dev.</Checkbox></Form.Item>
        </Form>
      </>}
    </Modal>
  </div>;
}

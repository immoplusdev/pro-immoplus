import { useMemo, useState } from "react";
import { Alert, Button, Card, Checkbox, Form, Input, Select, Space, Spin, Tag, Typography, message } from "antd";
import axios from "axios";
import { useList } from "@refinedev/core";
import { API_URL } from "@/configs/app.config";
import { axiosInstance } from "@/lib/providers/utils/axios";

const { Text } = Typography;
const BASE = `${API_URL}/admin/reverse-searches/v2`;

type SessionOption = {
  sessionId: string;
  status: string;
  createdAt: string;
};
type ResidenceOption = {
  id: string;
  nom?: string | null;
  ville?: { nom?: string | null } | string | null;
  commune?: { nom?: string | null } | string | null;
  statusValidation?: string | null;
  residenceDisponible?: boolean | number | null;
};
type Eligibility = {
  residenceId: string;
  stay: { checkIn: string; checkOut: string; guests: number };
  checks: {
    validated: boolean;
    active: boolean;
    capacity: boolean;
    hostEligible: boolean;
    stayAvailable: boolean;
  };
  blockers: string[];
};
type Envelope<T> = { data: T };

const FORCEABLE_BLOCKERS = new Set([
  "HOST_NOT_ELIGIBLE",
  "NIGHT_NOT_CONFIRMED",
  "CONFIRMATION_EXPIRED",
  "NIGHT_BLOCKED",
  "MANUAL_BLOCK",
]);

const relationName = (value: ResidenceOption["ville"]) =>
  typeof value === "object" && value ? value.nom : typeof value === "string" ? value : null;
const isValidatedAndActive = (residence: ResidenceOption) =>
  residence.statusValidation?.toLowerCase() === "valide" &&
  (residence.residenceDisponible === true || Number(residence.residenceDisponible) === 1);

function apiErrorText(error: unknown) {
  if (!axios.isAxiosError(error)) return "L’action a échoué.";
  const body = error.response?.data as { error?: { code?: string; message?: string }; message?: string } | undefined;
  const nested = body?.error;
  return [nested?.code, nested?.message ?? body?.message ?? error.message].filter(Boolean).join(" — ");
}

export function AvailabilityConfirmationTab({
  sessions,
  onUpdated,
}: {
  sessions: SessionOption[];
  onUpdated: (sessionId: string) => Promise<void>;
}) {
  const [sessionId, setSessionId] = useState<string>();
  const [search, setSearch] = useState("");
  const [residenceId, setResidenceId] = useState<string>();
  const [eligibility, setEligibility] = useState<Eligibility>();
  const [reason, setReason] = useState("");
  const [forceHostEligibility, setForceHostEligibility] = useState(false);
  const [loadingEligibility, setLoadingEligibility] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const residenceSearch = useList<ResidenceOption>({
    resource: "residences",
    pagination: { current: 1, pageSize: 20 },
    filters: [{ field: "q", operator: "contains", value: search.trim() }],
    queryOptions: {
      enabled: search.trim().length >= 2,
      keepPreviousData: true,
    },
  });
  const residenceOptions = useMemo(
    () => (residenceSearch.data?.data ?? []).filter(isValidatedAndActive).map((residence) => {
      const place = [relationName(residence.ville), relationName(residence.commune)].filter(Boolean).join(" · ");
      return {
        value: residence.id,
        label: `${residence.nom || "Sans nom"}${place ? ` · ${place}` : ""} · ${residence.id}`,
      };
    }),
    [residenceSearch.data?.data],
  );

  const selectSession = (nextSessionId?: string) => {
    setSessionId(nextSessionId);
    setResidenceId(undefined);
    setEligibility(undefined);
    setReason("");
    setForceHostEligibility(false);
  };

  const inspectResidence = async (nextResidenceId?: string) => {
    setResidenceId(nextResidenceId);
    setEligibility(undefined);
    setReason("");
    setForceHostEligibility(false);
    if (!sessionId || !nextResidenceId) return;
    setLoadingEligibility(true);
    try {
      const { data } = await axiosInstance.get<Envelope<Eligibility>>(
        `${BASE}/sessions/${encodeURIComponent(sessionId)}/residences/${encodeURIComponent(nextResidenceId)}/eligibility`,
      );
      setEligibility(data.data);
    } catch (error) {
      message.error(axios.isAxiosError(error) ? apiErrorText(error) : "Impossible de lire l’éligibilité.");
    } finally {
      setLoadingEligibility(false);
    }
  };

  const nonForceableBlockers = eligibility?.blockers.filter((blocker) => !FORCEABLE_BLOCKERS.has(blocker)) ?? [];
  const basicChecksPass = !!eligibility?.checks.validated && !!eligibility?.checks.active && !!eligibility?.checks.capacity;
  const canSubmit = !!sessionId && !!residenceId && !!eligibility && basicChecksPass && nonForceableBlockers.length === 0 && (!eligibility.blockers.includes("HOST_NOT_ELIGIBLE") || forceHostEligibility) && reason.trim().length >= 3;

  const confirmAndInclude = async () => {
    if (!canSubmit || !sessionId || !residenceId) return;
    setSubmitting(true);
    try {
      await axiosInstance.patch(
        `${BASE}/sessions/${encodeURIComponent(sessionId)}/candidates/${encodeURIComponent(residenceId)}`,
        {
          decision: "INCLUDE",
          reason: reason.trim(),
          priority: 0,
          forceAvailability: true,
          forceHostEligibility,
        },
        { idempotencyKey: crypto.randomUUID() },
      );
      message.success("Disponibilité confirmée et résidence incluse dans la prochaine vague.");
      await onUpdated(sessionId);
      setResidenceId(undefined);
      setEligibility(undefined);
      setReason("");
      setForceHostEligibility(false);
    } catch (error) {
      message.error(apiErrorText(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card title="Confirmer une résidence pour une session">
      {sessions.length === 0 ? <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Aucune session Reverse Search V2 n’est disponible." /> : null}
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Cette action confirme administrativement les nuits demandées et ajoute la résidence à la prochaine vague. Elle n’affecte pas les vagues déjà affichées."
      />
      <Form layout="vertical">
        <Form.Item label="Session Reverse Search V2" required>
          <Select
            showSearch
            optionFilterProp="label"
            value={sessionId}
            onChange={selectSession}
            placeholder="Choisir une session"
            options={sessions.map((session) => ({
              value: session.sessionId,
              label: `${session.sessionId} · ${session.status} · ${new Date(session.createdAt).toLocaleString("fr-FR")}`,
            }))}
          />
        </Form.Item>
        <Form.Item label="Résidence" required>
          <Select
            showSearch
            filterOption={false}
            value={residenceId}
            onSearch={setSearch}
            onChange={(value) => void inspectResidence(value)}
            disabled={!sessionId}
            loading={residenceSearch.isFetching}
            placeholder={sessionId ? "Rechercher une résidence (2 caractères minimum)" : "Choisissez d’abord une session"}
            notFoundContent={search.trim().length < 2 ? "Saisissez au moins 2 caractères" : residenceSearch.isFetching ? "Recherche…" : "Aucune résidence validée trouvée"}
            options={residenceOptions}
          />
        </Form.Item>
      </Form>

      {loadingEligibility ? <Spin size="small" /> : null}
      {eligibility ? <>
        <Space wrap style={{ marginBottom: 12 }}>
          <Tag color={eligibility.checks.validated ? "green" : "red"}>Validée</Tag>
          <Tag color={eligibility.checks.active ? "green" : "red"}>Active</Tag>
          <Tag color={eligibility.checks.capacity ? "green" : "red"}>Capacité</Tag>
          <Tag color={eligibility.checks.hostEligible ? "green" : "orange"}>Hôte V2 {eligibility.checks.hostEligible ? "admis" : "non admis"}</Tag>
          <Tag color={eligibility.checks.stayAvailable ? "green" : "orange"}>Nuits {eligibility.checks.stayAvailable ? "confirmées" : "à confirmer"}</Tag>
        </Space>
        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          Séjour : {eligibility.stay.checkIn} → {eligibility.stay.checkOut} · {eligibility.stay.guests} voyageur(s)
          {eligibility.blockers.length ? ` · Blocages : ${eligibility.blockers.join(", ")}` : " · Aucun blocage détecté"}
        </Text>
        {!basicChecksPass || nonForceableBlockers.length > 0 ? <Alert type="error" showIcon style={{ marginBottom: 12 }} message="Cette résidence ne peut pas être incluse pour ce séjour : validation, statut, capacité ou conflit bloquant." /> : null}
        {eligibility.blockers.includes("HOST_NOT_ELIGIBLE") ? <>
          <Checkbox checked={forceHostEligibility} onChange={(event) => setForceHostEligibility(event.target.checked)}>
            Admettre également l’hôte au programme V2
          </Checkbox>
          <Alert type="warning" showIcon style={{ margin: "8px 0 12px" }} message="L’admission V2 s’applique à toutes les résidences de cet hôte." />
        </> : null}
        <Form layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item label="Motif de confirmation" required help="Le motif est conservé dans le journal des actions admin.">
            <Input.TextArea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} showCount placeholder="Ex. Disponibilité vérifiée pour les dates de la session" />
          </Form.Item>
        </Form>
        <Button type="primary" disabled={!canSubmit} loading={submitting} onClick={() => void confirmAndInclude()}>
          Confirmer les nuits et inclure dans la prochaine vague
        </Button>
        <Text type="secondary" style={{ display: "block", marginTop: 8 }}>
          Les nuits déjà occupées, les holds et les réservations concurrentes ne sont jamais forcés.
        </Text>
      </> : null}
    </Card>
  );
}

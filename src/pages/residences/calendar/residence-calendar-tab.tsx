import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Skeleton, Space, Spin, Typography, message } from "antd";
import { LeftOutlined, LockOutlined, ReloadOutlined, RightOutlined, StopOutlined } from "@ant-design/icons";
import { AdminAccessDenied } from "@/components/auth/admin-route";
import { extractErrorMessage, getErrorStatus } from "@/lib/helpers";
import { T } from "@/lib/design-tokens";
import {
  abidjanToday,
  addRange,
  formatMonth,
  formatRange,
  formatUpdatedMessage,
  getApiMessage,
  getMonthGrid,
  getUpdateErrorKind,
  groupSkipped,
  indexNights,
  isNightSelectable,
  monthOf,
  pruneSelection,
  shiftMonth,
  toggleNight,
  wallClockToUtcIso,
} from "./calendar.helpers";
import {
  MAX_NIGHTS_PER_REQUEST,
  NIGHT_ACTION_LABELS,
  NIGHT_VISUALS,
  VERSION_CONFLICT_MESSAGE,
  type CivilDate,
  type NightAction,
  type NightVisualKind,
  type SkippedNight,
} from "./calendar.types";
import { NightCell } from "./night-cell";
import { NightsActionModal, type NightsActionFormValues } from "./nights-action-modal";
import { useResidenceNightlyPrices, useResidenceNights, useUpdateResidenceNights } from "./use-residence-calendar";

const WEEKDAYS = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
const LEGEND_ORDER: NightVisualKind[] = ["NON_CONFIRMED", "CONFIRMED", "BLOCKED_HOST", "BLOCKED_ADMIN", "OCCUPIED"];
const OVERFLOW_MESSAGE = `La sélection est limitée à ${MAX_NIGHTS_PER_REQUEST} nuits par action.`;

const Legend: React.FC = () => (
  <Space wrap size={[16, 8]} style={{ fontSize: 12 }}>
    {LEGEND_ORDER.map((kind) => {
      const v = NIGHT_VISUALS[kind];
      return (
        <span key={kind} style={{ display: "inline-flex", alignItems: "center", gap: 6, color: T.ink60 }}>
          <span
            style={{
              width: 18,
              height: 14,
              borderRadius: 3,
              background: v.background,
              border: `1px solid ${v.border}`,
              color: v.color,
              fontSize: 9,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {kind === "BLOCKED_ADMIN" ? <LockOutlined /> : kind === "BLOCKED_HOST" ? <StopOutlined /> : null}
          </span>
          {v.label}
        </span>
      );
    })}
  </Space>
);

interface Props {
  residenceId: string;
}

/** Onglet « Calendrier » de la fiche résidence : bloquer, débloquer ou confirmer des nuits (Admin). */
export const ResidenceCalendarTab: React.FC<Props> = ({ residenceId }) => {
  const today = abidjanToday();
  const [month, setMonth] = useState(() => monthOf(today));
  const [selection, setSelection] = useState<CivilDate[]>([]);
  const anchorRef = useRef<CivilDate | null>(null);
  const [action, setAction] = useState<NightAction | null>(null);
  const [skipped, setSkipped] = useState<SkippedNight[]>([]);
  // Version renvoyée par le dernier POST : plus récente que le cache tant que le rechargement n'est pas fini.
  const lastWriteVersionRef = useRef<number | null>(null);

  const nightsQuery = useResidenceNights(residenceId, month);
  const pricesQuery = useResidenceNightlyPrices(residenceId, month);
  const { update, isSubmitting } = useUpdateResidenceNights(residenceId);

  const grid = useMemo(() => getMonthGrid(month), [month]);
  // keepPreviousData : on n'affiche pas les nuits d'un autre mois sous la grille du mois demandé.
  const nightsData = nightsQuery.isPreviousData ? undefined : nightsQuery.data;
  const nightsByDate = useMemo(() => indexNights(nightsData?.nights), [nightsData]);
  const pricesByDate = useMemo(
    () => new Map((pricesQuery.isPreviousData ? [] : pricesQuery.data ?? []).map((p) => [p.date, p])),
    [pricesQuery.data, pricesQuery.isPreviousData],
  );
  const selectedSet = useMemo(() => new Set(selection), [selection]);

  // Après chaque rechargement : les nuits devenues réservées sortent de la sélection.
  useEffect(() => {
    if (nightsData) setSelection((prev) => pruneSelection(prev, today, nightsByDate));
  }, [nightsData, nightsByDate, today]);

  const isSelectable = useCallback(
    (date: CivilDate) => isNightSelectable(date, today, nightsByDate.get(date)),
    [today, nightsByDate],
  );

  const onCellClick = useCallback(
    (date: CivilDate, shiftKey: boolean) => {
      const anchor = anchorRef.current;
      const change = shiftKey && anchor ? addRange(selection, anchor, date, isSelectable) : toggleNight(selection, date);
      if (change.overflow) message.warning(OVERFLOW_MESSAGE);
      setSelection(change.selection);
      anchorRef.current = date;
    },
    [isSelectable, selection],
  );

  const clearSelection = () => {
    setSelection([]);
    anchorRef.current = null;
  };

  const currentVersion = (): number => {
    const fromQuery = nightsQuery.data?.availabilityVersion ?? 0;
    return Math.max(fromQuery, lastWriteVersionRef.current ?? 0);
  };

  const onSubmit = async (values: NightsActionFormValues) => {
    if (!action || selection.length === 0) return;
    const body = {
      action,
      nights: selection,
      reason: values.reason.trim(),
      availabilityVersion: currentVersion(),
      ...(action === "CONFIRM" && values.confirmationExpiresAt
        ? { confirmationExpiresAt: wallClockToUtcIso(values.confirmationExpiresAt) }
        : {}),
    };
    const result = await update(body);
    if (result.status === "ignored") return;

    if (result.status === "success") {
      const { updated, skipped: ignored, availabilityVersion } = result.data;
      lastWriteVersionRef.current = availabilityVersion;
      message.success(formatUpdatedMessage(updated));
      setSkipped(ignored);
      setAction(null);
      clearSelection();
      return;
    }

    const kind = getUpdateErrorKind(result.error);
    switch (kind) {
      case "version-conflict":
        // Les nuits ont été rechargées par le hook ; la sélection et le motif sont conservés.
        lastWriteVersionRef.current = null;
        message.warning(VERSION_CONFLICT_MESSAGE);
        setAction(null);
        return;
      case "key-reused":
        message.error("La requête n'a pas pu être envoyée (clé d'idempotence déjà utilisée). Réessayez.");
        return;
      case "not-found":
        message.error("Résidence introuvable.");
        return;
      case "forbidden":
        message.error("Accès réservé aux administrateurs.");
        return;
      case "validation":
        message.error(getApiMessage(result.error) ?? "Requête invalide.");
        return;
      default:
        // Erreur réseau / 5xx : la modale reste ouverte, un nouvel envoi réutilise la même clé.
        message.error(extractErrorMessage(result.error, "La mise à jour du calendrier a échoué. Réessayez."));
    }
  };

  const skippedGroups = useMemo(() => groupSkipped(skipped), [skipped]);
  const isFirstLoad = nightsQuery.isLoading && !nightsQuery.data;
  const loadError = nightsQuery.isError ? nightsQuery.error : null;

  if (loadError && getErrorStatus(loadError) === 403) return <AdminAccessDenied />;

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
        <Space>
          <Button icon={<LeftOutlined />} onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Mois précédent" />
          <Typography.Title level={5} style={{ margin: 0, minWidth: 150, textAlign: "center", textTransform: "capitalize" }}>
            {formatMonth(month)}
          </Typography.Title>
          <Button icon={<RightOutlined />} onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Mois suivant" />
          <Button onClick={() => setMonth(monthOf(today))} disabled={month === monthOf(today)}>
            Aujourd'hui
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => nightsQuery.refetch()} loading={nightsQuery.isFetching}>
            Actualiser
          </Button>
        </Space>
        <Legend />
      </div>

      <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
        Dates en heure d'Abidjan (UTC+0). Clic : sélectionner une nuit · Maj+clic : sélectionner une plage. Les prix
        (XOF) se modifient dans l'onglet Informations (tarif de base et tarif week-end).
      </Typography.Paragraph>

      {skippedGroups.length > 0 && (
        <Alert
          type="warning"
          showIcon
          closable
          onClose={() => setSkipped([])}
          style={{ marginBottom: 12 }}
          message={`${skipped.length} nuit${skipped.length > 1 ? "s" : ""} ignorée${skipped.length > 1 ? "s" : ""}`}
          description={
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              {skippedGroups.flatMap((g) =>
                g.ranges.map((r) => (
                  <li key={`${g.reason}-${r.from}`}>
                    {formatRange(r)} : {g.label}
                  </li>
                )),
              )}
            </ul>
          }
        />
      )}

      {loadError ? (
        <Alert
          type="error"
          showIcon
          message={getErrorStatus(loadError) === 404 ? "Résidence introuvable" : "Impossible de charger le calendrier"}
          description={getApiMessage(loadError) ?? extractErrorMessage(loadError, "Une erreur est survenue.")}
          action={
            <Button size="small" onClick={() => nightsQuery.refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : isFirstLoad ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : (
        <Spin spinning={nightsQuery.isFetching && !nightsData}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>
            {WEEKDAYS.map((d) => (
              <div key={d} style={{ fontSize: 12, fontWeight: 600, color: T.ink60, padding: "0 4px" }}>
                {d}
              </div>
            ))}
            {grid.days.map((date) => (
              <NightCell
                key={date}
                date={date}
                night={nightsByDate.get(date)}
                price={pricesByDate.get(date)}
                inMonth={monthOf(date) === month}
                isPast={date < today}
                isToday={date === today}
                selected={selectedSet.has(date)}
                selectable={!!nightsData && isSelectable(date)}
                onClick={onCellClick}
              />
            ))}
          </div>
        </Spin>
      )}

      <div
        style={{
          position: "sticky",
          bottom: 0,
          marginTop: 16,
          padding: "12px 16px",
          background: T.bg,
          border: `1px solid ${T.ink12}`,
          borderRadius: 8,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <Typography.Text strong>
          {selection.length === 0
            ? "Aucune nuit sélectionnée"
            : `${selection.length} nuit${selection.length > 1 ? "s" : ""} sélectionnée${selection.length > 1 ? "s" : ""}`}
        </Typography.Text>
        <Space wrap>
          {(["BLOCK", "UNBLOCK", "CONFIRM"] as NightAction[]).map((a) => (
            <Button
              key={a}
              type={a === "CONFIRM" ? "primary" : "default"}
              danger={a === "BLOCK"}
              disabled={selection.length === 0 || !nightsData}
              onClick={() => setAction(a)}
            >
              {NIGHT_ACTION_LABELS[a]}
            </Button>
          ))}
          <Button type="text" disabled={selection.length === 0} onClick={clearSelection}>
            Vider la sélection
          </Button>
        </Space>
      </div>

      <NightsActionModal
        action={action}
        nights={selection}
        submitting={isSubmitting}
        onCancel={() => setAction(null)}
        onSubmit={onSubmit}
      />
    </div>
  );
};

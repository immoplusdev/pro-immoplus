import React from "react";
import { Link } from "react-router-dom";
import { Tooltip } from "antd";
import { CheckOutlined, LockOutlined, StopOutlined } from "@ant-design/icons";
import { T } from "@/lib/design-tokens";
import {
  formatInstantAbidjan,
  formatNight,
  getNightStatus,
  getNightVisualKind,
} from "./calendar.helpers";
import {
  AVAILABILITY_SOURCE_LABELS,
  NIGHT_STATUS_LABELS,
  NIGHT_VISUALS,
  type AvailabilitySource,
  type CivilDate,
  type NightlyPrice,
  type ResidenceNight,
} from "./calendar.types";

const priceFormatter = new Intl.NumberFormat("fr-FR");

interface Props {
  date: CivilDate;
  night: ResidenceNight | undefined;
  price: NightlyPrice | undefined;
  inMonth: boolean;
  isPast: boolean;
  isToday: boolean;
  selected: boolean;
  selectable: boolean;
  onClick: (date: CivilDate, shiftKey: boolean) => void;
}

const NightTooltip: React.FC<{ date: CivilDate; night: ResidenceNight | undefined; price?: NightlyPrice }> = ({
  date,
  night,
  price,
}) => {
  const status = getNightStatus(night);
  const source = night?.source ? AVAILABILITY_SOURCE_LABELS[night.source as AvailabilitySource] ?? night.source : null;
  return (
    <div style={{ fontSize: 12, lineHeight: 1.6 }}>
      <div style={{ fontWeight: 600 }}>Nuit du {formatNight(date)}</div>
      <div>Statut : {NIGHT_STATUS_LABELS[status]}</div>
      {source && <div>Source : {source}</div>}
      {night?.confirmationExpiresAt && (
        <div>Confirmation valable jusqu'au {formatInstantAbidjan(night.confirmationExpiresAt)} (UTC)</div>
      )}
      {price && (
        <div>
          Prix : {priceFormatter.format(price.price)} XOF{price.weekend ? " (tarif week-end)" : ""}
        </div>
      )}
      {status === "OCCUPIED" && night?.reservationId && (
        <Link to={`/reservations/edit/${night.reservationId}`} style={{ color: "#9DB1F2", textDecoration: "underline" }}>
          Voir la réservation
        </Link>
      )}
    </div>
  );
};

export const NightCell: React.FC<Props> = React.memo(
  ({ date, night, price, inMonth, isPast, isToday, selected, selectable, onClick }) => {
    const kind = getNightVisualKind(night);
    const visual = NIGHT_VISUALS[kind];
    const day = Number(date.slice(8, 10));
    const icon =
      kind === "BLOCKED_ADMIN" ? <LockOutlined /> : kind === "BLOCKED_HOST" ? <StopOutlined /> : null;

    return (
      <Tooltip
        title={<NightTooltip date={date} night={night} price={price} />}
        mouseEnterDelay={0.3}
        mouseLeaveDelay={kind === "OCCUPIED" ? 0.4 : 0.1}
      >
        <button
          type="button"
          aria-pressed={selected}
          aria-label={`${formatNight(date)} — ${visual.label}`}
          // Pas de `disabled` natif : il couperait le survol, donc le tooltip et le lien réservation.
          aria-disabled={!selectable}
          onClick={(e) => selectable && onClick(date, e.shiftKey)}
          // Shift+clic : évite la sélection de texte du navigateur.
          onMouseDown={(e) => e.shiftKey && e.preventDefault()}
          style={{
            position: "relative",
            width: "100%",
            minHeight: 68,
            padding: "6px 8px",
            textAlign: "left",
            borderRadius: 6,
            border: `1px solid ${visual.border}`,
            background: visual.background,
            color: visual.color,
            opacity: isPast ? 0.45 : inMonth ? 1 : 0.6,
            cursor: selectable ? "pointer" : "not-allowed",
            outline: selected ? `2px solid ${T.primary}` : "none",
            outlineOffset: 1,
            boxShadow: isToday ? `inset 0 0 0 1px ${T.ink}` : undefined,
            font: "inherit",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4 }}>
            <span style={{ fontWeight: isToday ? 700 : 600, fontSize: 13 }}>{day}</span>
            <span style={{ fontSize: 12, display: "flex", gap: 4, alignItems: "center" }}>
              {icon}
              {selected && <CheckOutlined style={{ color: T.primary }} />}
            </span>
          </div>
          {price && (
            <div style={{ marginTop: 6, fontSize: 11, color: T.ink60, display: "flex", gap: 4, alignItems: "center" }}>
              <span>{priceFormatter.format(price.price)}</span>
              {price.weekend && (
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    padding: "0 3px",
                    borderRadius: 3,
                    border: `1px solid ${T.ink40}`,
                    lineHeight: "13px",
                  }}
                >
                  WE
                </span>
              )}
            </div>
          )}
        </button>
      </Tooltip>
    );
  },
);
NightCell.displayName = "NightCell";

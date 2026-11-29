import React, { useState } from "react";
import { List } from "@refinedev/antd";
import { Alert, App, Button, ColorPicker, Popconfirm, Result, Space, Table, Tag, Typography } from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import { AdminAccessDenied } from "@/components/auth/admin-route";
import { getErrorStatus } from "@/lib/helpers/api-response.helper";
import {
  getBadgeTagProps,
  getConfirmContent,
  getPublishErrorAction,
  getPublishSuccessMessage,
  isRemoveDisabled,
  useProDashboardBadges,
  usePublishProDashboardBadge,
} from "@/hooks/useProDashboardBadges";
import {
  NO_BADGE_LABEL,
  PRO_DASHBOARD_BADGE_STYLES,
  getServiceLabel,
  isHexColor,
  type ProDashboardBadge,
  type ProDashboardBadgeConfig,
  type ProDashboardServiceKey,
} from "@/types/pro-dashboard-badges.types";

export const ProDashboardBadgeTag: React.FC<{ badge: ProDashboardBadge; backgroundColor?: string | null }> = ({ badge, backgroundColor }) => {
  const props = getBadgeTagProps(badge, backgroundColor);
  if (!props) return <Typography.Text type="secondary">{NO_BADGE_LABEL}</Typography.Text>;
  return (
    <Tag color={props.color} style={props.style}>
      {props.label}
    </Tag>
  );
};

interface ActionButtonProps {
  row: ProDashboardBadgeConfig;
  target: ProDashboardBadge;
  backgroundColor?: string;
  label: string;
  loading: boolean;
  disabled: boolean;
  danger?: boolean;
  onConfirm: (serviceKey: ProDashboardServiceKey, badge: ProDashboardBadge, backgroundColor?: string) => void;
}

const ActionButton: React.FC<ActionButtonProps> = ({ row, target, backgroundColor, label, loading, disabled, danger, onConfirm }) => {
  const { title, lines } = getConfirmContent(row, target);
  return (
    <Popconfirm
      title={title}
      description={
        <div style={{ maxWidth: 320 }}>
          {lines.map((line) => (
            <div key={line}>{line}</div>
          ))}
          {target !== null && backgroundColor && <div>Couleur publiée : {backgroundColor}</div>}
        </div>
      }
      okText="Confirmer"
      cancelText="Annuler"
      okButtonProps={{ danger }}
      disabled={disabled}
      onConfirm={() => onConfirm(row.serviceKey, target, backgroundColor)}
    >
      <Button size="small" danger={danger} loading={loading} disabled={disabled}>
        {label}
      </Button>
    </Popconfirm>
  );
};

export const ProDashboardBadgesPage: React.FC = () => {
  const { message } = App.useApp();
  const { data, isLoading, isFetching, error, refetch } = useProDashboardBadges();
  const { publish, pending, isAnyPending } = usePublishProDashboardBadge();
  const [forbidden, setForbidden] = useState(false);
  const [draftColors, setDraftColors] = useState<Partial<Record<ProDashboardServiceKey, string>>>({});
  const supportsBadgeColors = data?.length
    ? data.every((row) => Object.prototype.hasOwnProperty.call(row, "badgeBackgroundColor"))
    : false;

  const handlePublish = async (serviceKey: ProDashboardServiceKey, badge: ProDashboardBadge, color?: string) => {
    const selectedColor = badge === null ? undefined : color ?? draftColors[serviceKey];
    const result = await publish(serviceKey, badge, selectedColor);
    if (!result) return;
    if (result.ok) {
      setDraftColors((current) => {
        const next = { ...current };
        delete next[serviceKey];
        return next;
      });
      message.success(getPublishSuccessMessage(result.row));
      return;
    }
    const action = getPublishErrorAction(result.error);
    switch (action.kind) {
      case "unauthenticated":
        return; // Intercepteur axios : refresh du token ou redirection vers /login.
      case "forbidden":
        setForbidden(true);
        return;
      case "invalid":
        message.error(action.message);
        return;
      case "retryable": {
        const key = `pro-dashboard-badge-error-${serviceKey}`;
        message.error({
          key,
          duration: 8,
          content: (
            <span>
              {action.message}{" "}
              <Button
                type="link"
                size="small"
                style={{ padding: 0 }}
                onClick={() => {
                  message.destroy(key);
                  void handlePublish(serviceKey, badge, selectedColor);
                }}
              >
                Réessayer
              </Button>
            </span>
          ),
        });
      }
    }
  };

  if (forbidden || getErrorStatus(error) === 403) return <AdminAccessDenied />;

  const columns = [
    {
      title: "Service",
      dataIndex: "serviceKey",
      key: "service",
      render: (serviceKey: ProDashboardServiceKey) => (
        <Space direction="vertical" size={0}>
          <Typography.Text strong>{getServiceLabel(serviceKey)}</Typography.Text>
          <Typography.Text type="secondary" code>
            {serviceKey}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: "Badge actuel",
      dataIndex: "badge",
      key: "badge",
      render: (badge: ProDashboardBadge, row: ProDashboardBadgeConfig) => (
        <ProDashboardBadgeTag badge={badge} backgroundColor={row.badgeBackgroundColor} />
      ),
    },
    {
      title: "Couleur du badge",
      key: "badgeColor",
      render: (_: unknown, row: ProDashboardBadgeConfig) => {
        const currentColor = isHexColor(row.badgeBackgroundColor)
          ? row.badgeBackgroundColor
          : PRO_DASHBOARD_BADGE_STYLES[row.badge ?? "NEW"].backgroundColor;
        const selectedColor = draftColors[row.serviceKey] ?? currentColor;
        return (
          <Space>
            <ColorPicker
              aria-label={`Couleur du badge pour ${getServiceLabel(row.serviceKey)}`}
              value={selectedColor}
              disabled={pending.has(row.serviceKey) || !supportsBadgeColors}
              onChangeComplete={(color) => setDraftColors((current) => ({
                ...current,
                [row.serviceKey]: color.toHexString().toUpperCase(),
              }))}
            />
            <Typography.Text code>{selectedColor.toUpperCase()}</Typography.Text>
            {draftColors[row.serviceKey] && <ProDashboardBadgeTag badge={row.badge ?? "NEW"} backgroundColor={selectedColor} />}
          </Space>
        );
      },
    },
    {
      title: "Version",
      dataIndex: "version",
      key: "version",
      width: 100,
    },
    {
      title: "Actions",
      key: "actions",
      render: (_: unknown, row: ProDashboardBadgeConfig) => {
        const isRowPending = pending.has(row.serviceKey);
        const pendingTarget = pending.get(row.serviceKey);
        const selectedColor = draftColors[row.serviceKey];
        return (
          <Space wrap>
            <ActionButton
              row={row}
              target="NEW"
              backgroundColor={selectedColor}
              label="Publier NEW"
              loading={isRowPending && pendingTarget === "NEW"}
              disabled={isRowPending}
              onConfirm={handlePublish}
            />
            <ActionButton
              row={row}
              target="UPDATE"
              backgroundColor={selectedColor}
              label="Publier UPDATE"
              loading={isRowPending && pendingTarget === "UPDATE"}
              disabled={isRowPending}
              onConfirm={handlePublish}
            />
            <ActionButton
              row={row}
              target={null}
              label="Retirer"
              danger
              loading={isRowPending && pendingTarget === null}
              disabled={isRowPending || isRemoveDisabled(row)}
              onConfirm={handlePublish}
            />
          </Space>
        );
      },
    },
  ];

  return (
    <List
      title="Badges du tableau de bord pro"
      headerButtons={[
        <Button
          key="refresh"
          icon={<ReloadOutlined />}
          loading={isFetching && !isLoading}
          // Un rechargement pendant un PUT pourrait écraser la ligne mise à jour.
          disabled={isLoading || isAnyPending}
          onClick={() => refetch()}
        >
          Rafraîchir
        </Button>,
      ]}
    >
      <Typography.Paragraph type="secondary">
        Badge affiché sur chacun des services de l'application pro.{" "}
        <ProDashboardBadgeTag badge="NEW" /> {PRO_DASHBOARD_BADGE_STYLES.NEW.meaning},{" "}
        <ProDashboardBadgeTag badge="UPDATE" /> {PRO_DASHBOARD_BADGE_STYLES.UPDATE.meaning} ; « Retirer » (null)
        n'affiche plus aucun badge. Chaque publication crée une nouvelle version : republier le même badge le
        réaffiche à tous les pros, y compris ceux qui l'avaient déjà vu.
      </Typography.Paragraph>
      <Typography.Paragraph type="secondary">
        Choisissez une couleur pour chaque service, puis publiez NEW ou UPDATE pour l'enregistrer et l'afficher aux pros.
      </Typography.Paragraph>
      {data && !supportsBadgeColors && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Couleurs personnalisées indisponibles"
          description="L'API doit renvoyer badgeBackgroundColor pour chaque service et accepter cette valeur lors de la publication."
        />
      )}

      {error && !data ? (
        <Result
          status="error"
          title="Impossible de charger les badges"
          subTitle="Vérifiez votre connexion puis réessayez."
          extra={
            <Button type="primary" onClick={() => refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : (
        <Table<ProDashboardBadgeConfig>
          rowKey="serviceKey"
          dataSource={data}
          columns={columns}
          loading={isLoading}
          pagination={false}
          onRow={(row) => ({
            style: pending.has(row.serviceKey) ? { opacity: 0.6 } : undefined,
            "aria-busy": pending.has(row.serviceKey),
          })}
        />
      )}
    </List>
  );
};

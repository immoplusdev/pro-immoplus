import React, { useEffect, useMemo, useState } from "react";
import { List, useModalForm } from "@refinedev/antd";
import { useDelete, type HttpError } from "@refinedev/core";
import {
  App,
  Button,
  Empty,
  Popconfirm,
  Result,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { isAdminViewer } from "@/components/auth/is-admin-viewer";
import {
  DragHandle,
  SortableRow,
  SortingDisabledContext,
} from "@/pages/failure-reasons/components/SortableRow";
import { StatusSwitch } from "@/pages/failure-reasons/components/StatusSwitch";
import {
  REJECTION_REASONS_RESOURCE,
  describeError,
  errorNotification,
  getFormFieldErrors,
  getRejectionErrorCode,
  moveRejectionReason,
} from "./api";
import {
  useInvalidateRejectionReasons,
  useRejectionReasons,
  useReorderRejectionReasons,
  useSetRejectionReasonStatus,
} from "./hooks";
import {
  INACTIVE_INFO_MESSAGE,
  canToggleStatus,
  getDeleteState,
  inUseMessage,
} from "./rules";
import { RejectionReasonFormModal } from "./components/RejectionReasonFormModal";
import type { RejectionReason, RejectionReasonFormValues } from "./types";

const isInUseError = (error: unknown) =>
  getRejectionErrorCode(error) === "REJECTION_REASON_IN_USE";
const isNotFoundError = (error: unknown) =>
  getRejectionErrorCode(error) === "REJECTION_REASON_NOT_FOUND";

/** Motifs proposés lors du rejet d'une résidence. Lecture : Admin, Financier, Commercial ; gestion : Admin. */
export const ResidenceRejectionReasonList: React.FC = () => {
  const { modal } = App.useApp();
  const canManage = isAdminViewer();

  const {
    items: serverItems,
    isLoading,
    error,
    refetch,
  } = useRejectionReasons();
  const invalidateList = useInvalidateRejectionReasons();

  // Ordre local (glisser-déposer) en attendant la liste renvoyée par le serveur.
  const [orderOverride, setOrderOverride] = useState<RejectionReason[] | null>(
    null
  );
  useEffect(() => setOrderOverride(null), [serverItems]);
  const items = useMemo(
    () => orderOverride ?? serverItems ?? [],
    [orderOverride, serverItems]
  );

  const setStatus = useSetRejectionReasonStatus();
  const { reorder, isReordering } = useReorderRejectionReasons();
  const { mutate: deleteOne } = useDelete();

  const createModal = useModalForm<
    RejectionReason,
    HttpError,
    RejectionReasonFormValues
  >({
    resource: REJECTION_REASONS_RESOURCE,
    action: "create",
    redirect: false,
    successNotification: { type: "success", message: "Motif ajouté" },
    // Le 409 sur le code est affiché sous le champ, sans notification en plus.
    errorNotification: errorNotification(
      "Impossible d'ajouter le motif",
      (e) => !!getFormFieldErrors(e)
    ),
    onMutationError: (e) => {
      const fields = getFormFieldErrors(e);
      if (fields) createModal.form.setFields(fields);
    },
  });

  const [editingRecord, setEditingRecord] = useState<RejectionReason>();
  const editModal = useModalForm<
    RejectionReason,
    HttpError,
    RejectionReasonFormValues
  >({
    resource: REJECTION_REASONS_RESOURCE,
    action: "edit",
    redirect: false,
    mutationMode: "pessimistic",
    // Pas de GET /:id : le formulaire est rempli depuis la ligne.
    queryOptions: { enabled: false },
    successNotification: { type: "success", message: "Motif modifié" },
    errorNotification: errorNotification("Impossible de modifier le motif"),
    onMutationError: (e) => {
      if (isNotFoundError(e)) invalidateList();
    },
  });

  const openEdit = (record: RejectionReason) => {
    setEditingRecord(record);
    editModal.show(record.id);
  };

  const proposeDeactivation = (record: RejectionReason, usageCount: number) => {
    if (!record.isActive) {
      modal.info({
        title: "Suppression impossible",
        content: `Ce motif a été utilisé ${usageCount} fois : il ne peut pas être supprimé. Il est déjà désactivé.`,
        okText: "Fermer",
      });
      return;
    }
    modal.confirm({
      title: "Suppression impossible",
      content: inUseMessage(usageCount),
      okText: "Désactiver",
      cancelText: "Annuler",
      onOk: () => setStatus(record, false),
    });
  };

  const handleDelete = (record: RejectionReason) =>
    new Promise<void>((resolve) => {
      deleteOne(
        {
          resource: REJECTION_REASONS_RESOURCE,
          id: record.id,
          mutationMode: "pessimistic",
          successNotification: { type: "success", message: "Motif supprimé" },
          errorNotification: errorNotification(
            "Impossible de supprimer le motif",
            isInUseError
          ),
        },
        {
          onSuccess: () => resolve(),
          onError: (e) => {
            resolve();
            // Utilisé entre-temps : on propose la désactivation.
            if (isInUseError(e))
              proposeDeactivation(record, Math.max(record.usageCount, 1));
            if (isNotFoundError(e)) invalidateList();
          },
        }
      );
    });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 1 } })
  );

  const onDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!canManage || !over || active.id === over.id || isReordering) return;
    const next = moveRejectionReason(items, String(active.id), String(over.id));
    setOrderOverride(next);
    const result = await reorder(next);
    // Erreur : retour à l'ordre serveur (liste rechargée).
    setOrderOverride(result.ok ? result.items : null);
  };

  const errorStatus = error?.statusCode;
  if (errorStatus === 403) {
    return (
      <Result
        status="403"
        title="Accès refusé"
        subTitle={describeError(error)}
      />
    );
  }

  const table = (
    <Table<RejectionReason>
      dataSource={items}
      loading={isLoading}
      rowKey="id"
      size="middle"
      pagination={false}
      components={canManage ? { body: { row: SortableRow } } : undefined}
      locale={{ emptyText: <Empty description="Aucun motif" /> }}
    >
      {canManage && (
        <Table.Column
          key="sort"
          width={48}
          align="center"
          render={() => <DragHandle />}
        />
      )}
      <Table.Column<RejectionReason>
        dataIndex="displayOrder"
        title="Ordre"
        width={80}
        align="center"
      />
      <Table.Column<RejectionReason>
        dataIndex="label"
        title="Libellé"
        render={(label: string, record) => (
          <Space size={4} wrap>
            <span>{label}</span>
            {record.isSystem && <Tag color="purple">Système</Tag>}
          </Space>
        )}
      />
      <Table.Column<RejectionReason>
        dataIndex="code"
        title="Code"
        render={(code: string) => (
          <Typography.Text code>{code}</Typography.Text>
        )}
      />
      <Table.Column<RejectionReason>
        dataIndex="isActive"
        title="Statut"
        width={100}
        align="center"
        render={(_, record) =>
          canManage && canToggleStatus(record) ? (
            <StatusSwitch reason={record} onChange={setStatus} />
          ) : (
            <Tag color={record.isActive ? "green" : "default"}>
              {record.isActive ? "Actif" : "Inactif"}
            </Tag>
          )
        }
      />
      <Table.Column<RejectionReason>
        dataIndex="usageCount"
        title="Utilisations"
        width={110}
        align="center"
        render={(count: number) =>
          count > 0 ? (
            <Tag color="blue">{count}</Tag>
          ) : (
            <Typography.Text type="secondary">0</Typography.Text>
          )
        }
      />
      {canManage && (
        <Table.Column<RejectionReason>
          key="actions"
          title="Actions"
          width={110}
          align="center"
          render={(_, record) => {
            const deleteState = getDeleteState(record);
            return (
              <Space>
                <Tooltip title="Modifier le libellé">
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    aria-label={`Modifier le motif ${record.code}`}
                    onClick={() => openEdit(record)}
                  />
                </Tooltip>
                {deleteState.kind === "deletable" && (
                  <Popconfirm
                    title="Supprimer ce motif ?"
                    description="Cette action est irréversible."
                    okText="Supprimer"
                    okButtonProps={{ danger: true }}
                    cancelText="Annuler"
                    onConfirm={() => handleDelete(record)}
                  >
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={`Supprimer le motif ${record.code}`}
                    />
                  </Popconfirm>
                )}
                {deleteState.kind === "in-use" && (
                  <Tooltip title={deleteState.tooltip}>
                    <Button
                      size="small"
                      danger
                      disabled
                      icon={<DeleteOutlined />}
                      aria-label={`Supprimer le motif ${record.code}`}
                    />
                  </Tooltip>
                )}
              </Space>
            );
          }}
        />
      )}
    </Table>
  );

  return (
    <List
      title="Motifs de rejet des résidences"
      headerButtons={
        canManage
          ? [
              <Button
                key="create"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => createModal.show()}
              >
                Ajouter un motif
              </Button>,
            ]
          : []
      }
    >
      <Typography.Paragraph type="secondary">
        Motifs proposés lors du rejet d'une résidence et envoyés au
        propriétaire.{" "}
        {canManage
          ? "Glissez les lignes pour changer l'ordre d'affichage. "
          : "Consultation seule. "}
        {INACTIVE_INFO_MESSAGE}.
      </Typography.Paragraph>

      {error ? (
        <Result
          status="error"
          title="Impossible de charger les motifs"
          subTitle={describeError(error)}
          extra={
            <Button type="primary" onClick={() => refetch()}>
              Réessayer
            </Button>
          }
        />
      ) : canManage ? (
        <SortingDisabledContext.Provider value={isReordering}>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={items.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              {table}
            </SortableContext>
          </DndContext>
        </SortingDisabledContext.Provider>
      ) : (
        table
      )}

      {canManage && (
        <>
          <RejectionReasonFormModal
            mode="create"
            modalProps={createModal.modalProps}
            formProps={createModal.formProps}
            form={createModal.form}
          />
          <RejectionReasonFormModal
            mode="edit"
            record={editingRecord}
            modalProps={editModal.modalProps}
            formProps={editModal.formProps}
            form={editModal.form}
          />
        </>
      )}
    </List>
  );
};

import { CrudFilter, useList, useTranslate } from "@refinedev/core";
import { List } from "@refinedev/antd";
import { Button, Divider, Input, Pagination, Spin } from "antd";
import { Link } from "react-router-dom";
import { NotificationOutlined, QuestionCircleOutlined, SearchOutlined } from "@ant-design/icons";
import { isAdminViewer } from "@/components/auth/is-admin-viewer";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ReservationCard } from "@/pages/reservations/components/reservation-card";
import { ExportReservationsButton } from "@/pages/reservations/components/export-reservations-button";
import { useReservationSocket } from "@/hooks/useReservationSocket";
import { PillTag } from "@/components/table";
import { CreateReservationButton } from "@/components/admin/reservation-creation/CreateReservationButton";

const PAGE_SIZE = 20;

function ConnectionStatusBadge({ isConnected }: { isConnected: boolean }) {
  return (
    <PillTag tone={isConnected ? "success" : "error"}>
      {isConnected ? "Temps réel actif" : "Hors ligne"}
    </PillTag>
  );
}

type Props = {
  activeMenu: "all_e" | "valide_termine" | "en_validation" | "echoue_annule";
  filtersA?: CrudFilter[];
  filtersB?: CrudFilter[];
  orderByField?: "createdAt" | "updatedAt";
};

export function ReservationMergedTable({
  activeMenu,
  filtersA = [],
  filtersB = [],
  orderByField = "createdAt",
}: Props) {
  const translate = useTranslate();
  const [currentPage, setCurrentPage] = useState(1);

  // Recherche plein texte (filtre `q` → `_search`, comme les autres onglets via SearchInput).
  // Même clé sessionStorage que SearchInput pour conserver la saisie au retour sur la page.
  const searchStorageKey = "search_/reservations";
  const [searchInput, setSearchInput] = useState<string>(
    () => sessionStorage.getItem(searchStorageKey) ?? ""
  );
  const [search, setSearch] = useState<string>(searchInput.trim());

  useEffect(() => {
    const handle = setTimeout(() => {
      const value = searchInput.trim();
      if (value) sessionStorage.setItem(searchStorageKey, value);
      else sessionStorage.removeItem(searchStorageKey);
      if (value !== search) {
        setSearch(value);
        setCurrentPage(1);
      }
    }, 500);
    return () => clearTimeout(handle);
  }, [searchInput, search]);

  const searchFilters = useMemo<CrudFilter[]>(
    () => (search ? [{ field: "q", operator: "eq", value: search }] : []),
    [search]
  );
  const effectiveFiltersA = useMemo(() => [...filtersA, ...searchFilters], [filtersA, searchFilters]);
  const effectiveFiltersB = useMemo(() => [...filtersB, ...searchFilters], [filtersB, searchFilters]);

  const { data: dataA, isLoading: loadingA, refetch: refetchA } = useList({
    resource: "reservations",
    pagination: { current: currentPage, pageSize: PAGE_SIZE },
    sorters: [{ field: orderByField, order: "desc" }],
    filters: effectiveFiltersA,
  });

  const { data: dataB, isLoading: loadingB, refetch: refetchB } = useList({
    resource: "reservations",
    pagination: { current: currentPage, pageSize: PAGE_SIZE },
    sorters: [{ field: orderByField, order: "desc" }],
    filters: effectiveFiltersB,
  });

  const loading = loadingA || loadingB;

  const totalA = dataA?.total ?? 0;
  const totalB = dataB?.total ?? 0;
  const totalPages = Math.max(
    Math.ceil(totalA / PAGE_SIZE) || 1,
    Math.ceil(totalB / PAGE_SIZE) || 1
  );
  const totalItems = totalA + totalB;

  const mergedData = [
    ...(dataA?.data ?? []),
    ...(dataB?.data ?? []),
  ].sort(
    (a: any, b: any) =>
      new Date(b[orderByField]).getTime() - new Date(a[orderByField]).getTime()
  );

  const refetchAll = useCallback(() => {
    refetchA();
    refetchB();
  }, [refetchA, refetchB]);

  // Rafraîchit la liste dès qu'une réservation change de statut côté serveur
  // (paiement, réponse propriétaire, annulation...). Le payload de l'event
  // socket est minimaliste (reservationId/newStatus/updatedAt), donc on
  // refetch plutôt que de patcher localement — cf. docs/reservation-websocket-frontend.md
  const { isConnected } = useReservationSocket({
    enabled: true,
    onStatusUpdated: useCallback(() => {
      refetchAll();
    }, [refetchAll]),
  });

  return (
    <List
      title={
        <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {translate("pages.reservation.reservations")}
          <ConnectionStatusBadge isConnected={isConnected} />
        </span>
      }
      headerButtons={[
        <Input
          key="search"
          allowClear
          placeholder={translate("common.write_something_here")}
          prefix={<SearchOutlined />}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          style={{ width: 240 }}
        />,
        // Création pour un client (téléphone / WhatsApp) : rôle Admin uniquement.
        ...(isAdminViewer() ? [<CreateReservationButton key="create" type="primary" />] : []),
        <ExportReservationsButton
          filters={effectiveFiltersA}
          filtersB={effectiveFiltersB}
          filenamePrefix="reservations_toutes"
        />,
        <Divider type="vertical" style={{ height: 24, margin: "0 4px" }} />,
        <Link to="/reservations">
          <Button type={activeMenu === "all_e" ? "primary" : "default"}>
            {translate("tags.all_e")}
          </Button>
        </Link>,
        <Link to="/reservations/valide-termine">
          <Button type={activeMenu === "valide_termine" ? "primary" : "default"}>
            {translate("reservations.fields.valide_termine")}
          </Button>
        </Link>,
        <Link to="/reservations/en-validation">
          <Button type={activeMenu === "en_validation" ? "primary" : "default"}>
            {translate("reservations.fields.en_validation")}
          </Button>
        </Link>,
        <Link to="/reservations/echoue-annule">
          <Button
            type={activeMenu === "echoue_annule" ? "primary" : "default"}
            danger={activeMenu === "echoue_annule"}
          >
            {translate("reservations.fields.echoue_annule")}
          </Button>
        </Link>,
        <Link to="/reservations/motifs-echec">
          <Button icon={<QuestionCircleOutlined />}>Motifs d'échec</Button>
        </Link>,
        ...(isAdminViewer()
          ? [
              <Link key="relances" to="/reservations/relances">
                <Button icon={<NotificationOutlined />}>Relances</Button>
              </Link>,
            ]
          : []),
      ]}
    >
      <Spin spinning={loading}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {mergedData.map((record: any) => (
            <ReservationCard
              key={record.id}
              record={record}
              onExpire={refetchAll}
            />
          ))}
          {!loading && mergedData.length === 0 && (
            <div
              style={{
                textAlign: "center",
                padding: "48px 0",
                color: "#999",
                fontSize: 14,
              }}
            >
              {search ? `Aucune réservation ne correspond à « ${search} »` : "Aucune réservation"}
            </div>
          )}
        </div>
      </Spin>

      {totalItems > 0 && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <Pagination
            current={currentPage}
            pageSize={PAGE_SIZE}
            total={totalPages * PAGE_SIZE}
            onChange={(page) => setCurrentPage(page)}
            showTotal={() => `${totalItems} réservations au total`}
            showSizeChanger={false}
          />
        </div>
      )}
    </List>
  );
}

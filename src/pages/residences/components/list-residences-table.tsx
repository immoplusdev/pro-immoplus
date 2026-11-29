import {Button, Select, Table, Tag} from "antd";
import {Thumbnail} from "@/components";
import {formatAmount, getApiFileUrl} from "@/lib/helpers";
import {StatusValidationResidence} from "@/core/domain/residences";
import {StatusValidationResidenceTag, ResidenceTabs, OutlineTag} from "@/pages/residences/components";
import {DeleteButton, List, useTable} from "@refinedev/antd";
import {BaseRecord, useTranslate} from "@refinedev/core";
import React from "react";
import {type CrudFilter} from "@refinedev/core/src/contexts/data/types";
import {TypeResidenceTag} from "@/pages/residences/components/type-residence-tag";
import {Link, useLocation} from "react-router-dom";
import {ArrowRightOutlined} from "@ant-design/icons";
import {SearchInput} from "@/components/filters";
import {ExportTableButton} from "@/components/export/export-table-button";
import {RejectResidenceButton} from "@/pages/residences/rejection/reject-residence-button";

const BORDER_COLOR = "#E5E3DC";
const TEXT_SECONDARY = "#5F5E5A";

const STATUS_RESIDENCE_LABELS: Record<string, string> = {
    valide: "Validée",
    en_attente_validation: "En attente de validation",
    rejete: "Rejetée",
};

function mapResidenceToRow(r: any, i: number): Record<string, string> {
    return {
        "#": String(i + 1),
        "Nom": r.nom ?? "-",
        "Type": r.typeResidence ?? "-",
        "Prix réservation": r.prixReservation != null
            ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", maximumFractionDigits: 0 }).format(Number(r.prixReservation))
            : "-",
        "Réduction": r.reduction ? `${r.reduction}%` : "-",
        "Score": r.score != null ? String(r.score) : "-",
        "Statut validation": STATUS_RESIDENCE_LABELS[r.statusValidation] ?? r.statusValidation ?? "-",
        "Date de création": r.createdAt ? new Intl.DateTimeFormat("fr-FR").format(new Date(r.createdAt)) : "-",
        "Dernière mise à jour": r.updatedAt ? new Intl.DateTimeFormat("fr-FR").format(new Date(r.updatedAt)) : "-",
    };
}

/**
 * Filtre « flow de création ». L'API ne gère pas `isnull` : on ne peut filtrer que les résidences
 * du nouveau flow (`bookingMode` renseigné), pas l'historique seul.
 */
const STAY_FLOW_FILTERS: Record<string, CrudFilter> = {
    stay: {field: "bookingMode", operator: "in", value: ["INSTANT", "REQUEST"]},
    instant: {field: "bookingMode", operator: "eq", value: "INSTANT"},
};

function currentStayFlowFilter(filters?: CrudFilter[]): string | undefined {
    const filter = filters?.find((f) => "field" in f && f.field === "bookingMode") as
        | { operator: string; value: unknown }
        | undefined;
    if (!filter || filter.value == null) return undefined;
    return filter.operator === "eq" ? "instant" : "stay";
}

type ActiveMenu = "all_e" | "valide" | "en_validation" | "rejete" | "reduction";

type Props = {
    filters?: {
        initial?: CrudFilter[];
        permanent?: CrudFilter[];
        mode?: "server" | "off";
    };
    activeMenu?: ActiveMenu
}

export function ListResidenceTable({filters, activeMenu}: Props) {
    const translate = useTranslate();
    const location = useLocation();
    const {tableProps, setFilters, filters: searchFilters, tableQuery} = useTable(
        {
            resource: "residences",
            syncWithLocation: true,
            sorters: {
                initial: [{
                    field: "updatedAt",
                    order: "desc"
                }]
            },
            filters
        });

    const exportFilters = [
        ...(filters?.permanent ?? []),
        ...(searchFilters ?? []),
    ];

    return (
        <>
            <ResidenceTabs activeMenu={activeMenu} />
            <List
                title={translate("pages.residence.residences")}
                headerButtons={[
                    <Select
                        key="stay-flow"
                        allowClear
                        placeholder="Flow de création"
                        style={{minWidth: 200}}
                        value={currentStayFlowFilter(searchFilters)}
                        onChange={(value?: string) =>
                            setFilters((prev) => [
                                ...prev.filter((f) => !("field" in f) || f.field !== "bookingMode"),
                                ...(value ? [STAY_FLOW_FILTERS[value]] : []),
                            ])
                        }
                        options={[
                            {value: "stay", label: "Nouveau flow (séjour)"},
                            {value: "instant", label: "Réservation instantanée"},
                        ]}
                    />,
                    <SearchInput
                        setFilters={setFilters}
                        tableQuery={tableQuery}
                    />,
                    <ExportTableButton
                        resource="residences"
                        mapToRow={mapResidenceToRow}
                        pdfTitle="Liste des Résidences"
                        filters={exportFilters}
                        filenamePrefix={`residences_${activeMenu ?? "tous"}`}
                    />,
                ]}
            >
            <Table {...tableProps} rowKey="id">
                <Table.Column
                    dataIndex="miniatureId"
                    title={translate("fields.images")}
                    render={(value: string) => <Thumbnail src={getApiFileUrl(value)}/>}
                    align="center"
                />
                <Table.Column
                    dataIndex="nom"
                    title={translate("fields.nom")}
                    align="center"
                    sorter={true}
                    render={(value: string, record: BaseRecord) => (
                        <>
                            <div>{value}</div>
                            {record.bookingMode != null && (
                                <Tag color={record.bookingMode === "INSTANT" ? "green" : "blue"} style={{marginTop: 4}}>
                                    {record.bookingMode === "INSTANT" ? "Instantanée" : "Nouveau flow"}
                                </Tag>
                            )}
                        </>
                    )}
                />
                <Table.Column
                    dataIndex="typeResidence"
                    title={translate("residences.fields.type_residence")}
                    render={(value: string) => <TypeResidenceTag typeResidence={value}/>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex="prixReservation"
                    title={translate("fields.prix_reservation")}
                    render={(value: number) => <span>{formatAmount(value)}</span>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex="reduction"
                    title={translate("tags.reduction")}
                    render={(value: number) => value ? <OutlineTag color="#B86B0A">{value}%</OutlineTag> : "-"}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex="score"
                    title="Score"
                    render={(value: number) => <OutlineTag color="#2744DE">{value ?? 0}</OutlineTag>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex="statusValidation"
                    title={translate("fields.status_validation")}
                    render={(value: StatusValidationResidence) => <StatusValidationResidenceTag
                        statusValidation={value}/>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex={["createdAt"]}
                    title={translate("fields.created_at")}
                    render={(date: string) => <OutlineTag color="#494C57">{new Date(date).toLocaleDateString()}</OutlineTag>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    dataIndex={["updatedAt"]}
                    title={translate("fields.updated_at")}
                    render={(date: string) => <OutlineTag color="#494C57">{new Date(date).toLocaleDateString()}</OutlineTag>}
                    align="center"
                    sorter={true}
                />
                <Table.Column
                    title={translate("table.actions")}
                    dataIndex="actions"
                    align="center"
                    render={(_, record: BaseRecord) => (
                        <>
                            <Link to={`/residences/edit/${record.id}`} state={{ from: location.pathname + location.search }}>
                                <Button
                                    size="small"
                                    icon={<ArrowRightOutlined/>}
                                    style={{background: "#FFFFFF", border: `1px solid ${BORDER_COLOR}`, color: TEXT_SECONDARY}}
                                />
                            </Link>
                            <RejectResidenceButton
                                hideText
                                size="small"
                                residenceId={record.id ? String(record.id) : undefined}
                                residenceName={record.nom}
                                statusValidation={record.statusValidation}
                            />
                            <DeleteButton
                                hideText
                                size="small"
                                recordItemId={record.id}
                                style={{background: "#FFFFFF", border: "1px solid #C13838", color: "#C13838"}}
                            />
                        </>
                    )}
                />
            </Table>
            </List>
        </>
    )
}

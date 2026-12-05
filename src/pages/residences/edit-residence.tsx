import React, {useEffect, useMemo, useRef, useState} from "react";
import {useNavigate, useLocation, useSearchParams} from "react-router-dom";
import {OrderedListOutlined, ReloadOutlined, SaveOutlined} from "@ant-design/icons"
import {DeleteButton, Edit, useForm} from "@refinedev/antd";
import {ResidenceEditActionFields} from "@/pages/residences/components/edit-actions-fields";
import {ResidenceDataFields} from "@/pages/residences/components/edit-read-only-fields";
import {SeedResidenceRating} from "@/pages/residences/components/seed-residence-rating";
import {useTranslate} from "@refinedev/core";
import {Button, Col, Form, Row, Space, Tabs, type TabsProps} from "antd";
import {RejectResidenceButton} from "@/pages/residences/rejection/reject-residence-button";
import {LastRejectionAlert} from "@/pages/residences/rejection/last-rejection-alert";
import type {LastRejection, RejectedResidence} from "@/pages/residence-rejection-reasons/types";
import {extractRelationId} from "@/lib/helpers";
import {StayResidenceSection} from "@/pages/residences/stay/stay-residence-section";
import {
    buildResidencePatch,
    isStayResidence,
    mapStayApiErrors,
    toStayFormValues,
} from "@/pages/residences/stay/stay-residence.helpers";
import {isAdminViewer} from "@/components/auth/is-admin-viewer";
import {ResidenceCalendarTab} from "@/pages/residences/calendar/residence-calendar-tab";




export const EditResidence: React.FC = () => {
    const translate = useTranslate();
    const navigate = useNavigate();
    const location = useLocation();
    const goBack = () => navigate((location.state as any)?.from || -1);
    const [stayGeneralErrors, setStayGeneralErrors] = useState<string[]>([]);
    // Lu dans les callbacks de mutation, qui peuvent capturer un rendu antérieur.
    const isStayRef = useRef(false);

    const { formProps, saveButtonProps, queryResult, form } = useForm({
        redirect: false,
        // Résidence séjour : on reste sur la fiche, rechargée avec la réponse du PATCH.
        onMutationSuccess: () => {
            setStayGeneralErrors([]);
            if (!isStayRef.current) goBack();
        },
        onMutationError: (error) => {
            if (!isStayRef.current) return;
            const {fields, general} = mapStayApiErrors(error);
            if (fields.length) form?.setFields(fields);
            setStayGeneralErrors(general);
        },
    });
    const residencesData = queryResult?.data?.data;
    const isStay = isStayResidence(residencesData);
    isStayRef.current = isStay;

    // Réponse du POST /reject, affichée tout de suite ; remplacée par la fiche rechargée.
    const [rejected, setRejected] = useState<RejectedResidence>();
    useEffect(() => setRejected(undefined), [residencesData]);
    const statusValidation: string | undefined = rejected?.statusValidation ?? residencesData?.statusValidation;
    const lastRejection: LastRejection | null | undefined =
        rejected ? rejected.lastRejection : residencesData?.lastRejection;

    const onRejected = (residence: RejectedResidence) => {
        setRejected(residence);
        // Sinon « Enregistrer » renverrait l'ancien statut et annulerait le rejet.
        form?.setFieldsValue({statusValidation: residence.statusValidation});
    };

    // Les champs séjour vivent sous `stay`, avec les noms d'écriture du PATCH.
    const stayInitialValues = useMemo(
        () => (isStay ? toStayFormValues(residencesData) : undefined),
        [isStay, residencesData],
    );
    useEffect(() => {
        if (stayInitialValues) form?.setFieldsValue({stay: stayInitialValues});
    }, [form, stayInitialValues]);

    // Onglet « Calendrier » (disponibilités V2) : réservé à l'Admin, masqué sinon, même via ?tab=.
    const isAdmin = isAdminViewer();
    const residenceId = residencesData?.id != null ? String(residencesData.id) : undefined;
    const [searchParams, setSearchParams] = useSearchParams();
    const canViewCalendar = isAdmin && !!residenceId;
    const activeTab = canViewCalendar && searchParams.get("tab") === "calendrier" ? "calendrier" : "informations";
    const onTabChange = (key: string) =>
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                if (key === "informations") next.delete("tab");
                else next.set("tab", key);
                return next;
            },
            {replace: true},
        );

    const onFinish = (values: Record<string, any>) => {
        setStayGeneralErrors([]);
        // Historique : aucun champ séjour n'est envoyé (sinon l'API exige l'annonce complète).
        return formProps.onFinish?.(buildResidencePatch(values, isStay));
    };

    const informations = (
        <>
            <Form {...formProps} onFinish={onFinish} layout="vertical" >
                <Row gutter={[32, 32]} style={{ marginTop: 16,}}>
                    <Col xs={24} md={24} lg={24} xl={16}>
                        <ResidenceDataFields translate={translate} residencesData={residencesData} />
                    </Col>
                    <Col xs={24} md={24} lg={24} xl={8}>
                        <ResidenceEditActionFields translate={translate} ownerId={extractRelationId(residencesData?.proprietaire)} statusValidation={statusValidation} />
                    </Col>
                </Row>
                {isStay && (
                    <StayResidenceSection residence={residencesData} generalErrors={stayGeneralErrors} />
                )}
            </Form>

            <SeedResidenceRating residenceId={residencesData?.id} />
        </>
    );

    const tabItems: TabsProps["items"] = [
        // forceRender : le formulaire reste monté (Enregistrer) même en arrivant sur ?tab=calendrier.
        {key: "informations", label: "Informations", children: informations, forceRender: true},
        ...(canViewCalendar
            ? [{key: "calendrier", label: "Calendrier", children: <ResidenceCalendarTab residenceId={residenceId as string} />}]
            : []),
    ];

    return (
        <Edit
            title={`${translate(`actions.edit`)} Residence`}
            breadcrumb={null}
            footerButtons={() => (<></>)}
            headerButtons={
                <Space>
                    <Button
                        icon={<OrderedListOutlined/>}
                        onClick={goBack}
                    >
                        Residences
                    </Button>
                    <Button
                        icon={<ReloadOutlined />}
                        onClick={() => {
                            form?.resetFields();
                            if (stayInitialValues) form?.setFieldsValue({stay: stayInitialValues});
                            setStayGeneralErrors([]);
                        }}
                    >
                        Refresh
                    </Button>
                    <RejectResidenceButton
                        residenceId={residencesData?.id != null ? String(residencesData.id) : undefined}
                        residenceName={residencesData?.nom}
                        statusValidation={statusValidation}
                        onRejected={onRejected}
                    />
                    <DeleteButton
                        recordItemId={residencesData?.id}
                        onSuccess={goBack}
                    />
                    <Button
                        type="primary"
                        icon={<SaveOutlined />}
                        {...saveButtonProps}
                    >
                        {translate('buttons.save')}
                    </Button>
                </Space>
            }
        >
            <LastRejectionAlert statusValidation={statusValidation} lastRejection={lastRejection} />
            <Tabs activeKey={activeTab} onChange={onTabChange} items={tabItems} />
        </Edit>
    );
};




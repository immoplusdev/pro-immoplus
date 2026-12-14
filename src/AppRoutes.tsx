import React from "react";
import { Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Authenticated } from "@refinedev/core";
import { CatchAllNavigate } from "@refinedev/react-router-v6";
import { ErrorComponent, ThemedLayoutV2, ThemedTitleV2 } from "@refinedev/antd";
import { AppIcon, Header, CustomSider, RoleBasedRedirect } from "@/components";
import { AppErrorBoundary } from "@/components/error-boundary";
import {
  EditResidence,
  ListResidences,
  ShowResidence,
} from "@/pages/residences";
import {
  CreateReservationAdmin,
  EditReservation,
  ListMotifsEchec,
  ListRelances,
  ListReservations,
  ShowReservation,
} from "@/pages/reservations";
import { ListResidencesEnValidation } from "./pages/residences/list-residences-en-validation";
import { ListResidencesReduction } from "./pages/residences/list-residences-reduction";
import {
  EditBienImmobilier,
  ListBienImmobiliers,
  ShowBienImmobilier,
} from "@/pages/biens-immobiliers";
import { CreateUser, EditUser, ListUsers, ShowUser } from "@/pages/users";
import { ListResidencesValides } from "@/pages/residences/list-residences-valides";
import { ListResidencesRejetees } from "@/pages/residences/list-residences-rejetees";
import { EditConfig } from "@/pages/configs";
import {
  EditDemandeVisite,
  ListDemandeVisites,
  ShowDemandeVisite,
} from "@/pages/demandes-visites";
import { ListDemandeVisiteEnValidation } from "@/pages/demandes-visites/list-demande-visite-en-validation";
import { ListDemandeVisitesValides } from "@/pages/demandes-visites/list-demande-visite-vaildes";
import { ListReservationsEnValidation } from "@/pages/reservations/List-reservations-en-validation";
import { ListReservationsValideTermine } from "@/pages/reservations/List-reservations-valide-termine";
import { ListReservationsEchoueAnnule } from "@/pages/reservations/List-reservations-echoue-annule";
import { ListBienImmobilierDisponible } from "@/pages/biens-immobiliers/list-bien-immobilier-disponible";
import { ListBienImmobilierNonDisponible } from "@/pages/biens-immobiliers/list-bien-immobilier-non-disponible";
import { ListBienImmobilierValide } from "@/pages/biens-immobiliers/list-bien-immobilier-valide";
import { ListBienImmobilierEnValidation } from "@/pages/biens-immobiliers/list-bien-immobilier-en-validation";

import { ListProEntreprise } from "@/pages/users/list-pro-entreprise";
import { ListProParticulier } from "@/pages/users/list-pro-particulier";
import { ListValidUsers } from "@/pages/users/list-valid-users";
import { ListNoneValidUsers } from "@/pages/users/list-none-valid-users";
import { ListCustomers } from "@/pages/users/list-customers";
import { ListAdmins } from "@/pages/users/list-admins";
import { ListFinanciers } from "@/pages/users/list-financiers";
import { ListCommerciaux } from "@/pages/users/list-commerciaux";
import {
  EditPayment,
  ListPayments,
  ListPaymentsDemandesRetrait,
  ListPaymentsFactures,
} from "@/pages/payments";
import { PaymentProtectionPage } from "@/pages/payments/payment-protection";
import { LoginPage } from "@/pages/auth";
import ListWithdrawalRequest from "./pages/withdrawal-request/list-withdrawal-request";
import EditWithdrawalRequest from "./pages/withdrawal-request/edit-withdrawal-request";
import CreateWithdrawalRequest from "./pages/withdrawal-request/create-withdrawal-request";
import ShowWithdrawalRequest from "./pages/withdrawal-request/show-withdrawal-request";
import ListWithdrawalRequestPending from "./pages/withdrawal-request/list-withdrawal-request-pending";
import ListWithdrawalRequestApproved from "./pages/withdrawal-request/list-withdrawal-request-approved";
import ListWithdrawalRequestProcessing from "./pages/withdrawal-request/list-withdrawal-request-processing";
import ListWithdrawalRequestRejected from "./pages/withdrawal-request/list-withdrawal-request-rejected";
import {
  CreateTransfer,
  EditTransfer,
  ListTransfers,
  ListTransfersSuccessful,
  ListTransfersPending,
  ListTransfersFailed,
  ShowTransfer,
} from "./pages/transfers";
import {
  EditFurniture,
  ListFurnitures,
  ShowFurniture,
} from "@/pages/furnitures";
import {
  FeedIndex,
  ListFeed,
  ListFeedLegacy,
  ShowFeedLegacy,
  FeedUploadIndex,
  FeedUploadPromo,
  FeedVideosUpload,
  ShowFeed,
  FeedHomeConfig,
} from "@/pages/feed";
import { Statistics } from "@/pages/statistics";
import { ListBanners, CreateBanner, EditBanner } from "@/pages/banners";
import {
  ListDemandeProParticulier,
  ListDemandeProParticulierPending,
  ListDemandeProParticulierApproved,
  ListDemandeProParticulierRejected,
  ShowDemandeProParticulier,
} from "@/pages/demandes-pro-particulier";
import {
  ListAlerts,
  ListAlertsEnAttente,
  ListAlertsPropositions,
  ListAlertsCloturees,
  ShowAlert,
} from "@/pages/alerts";
import { ListUserPreferences } from "@/pages/user-preferences";
import {
  AdCampaignList,
  AdCampaignCreate,
  AdCampaignEdit,
  AdCampaignShow,
} from "@/pages/diffusion";
import { PollList, PollCreate, PollEdit, PollShow } from "@/pages/polls";
import { ProCertificationList } from "@/pages/admin/pro-certification";
import { ProCertificationDetail } from "@/pages/admin/pro-certification/detail";
import { ClientsStatistiquesList } from "@/pages/admin/clients-statistiques";
import { ClientsStatistiquesDetail } from "@/pages/admin/clients-statistiques/detail";
import { CampaignsList } from "@/pages/admin/campaigns";
import { CampaignCreate } from "@/pages/admin/campaigns/create";
import { CampaignDetail } from "@/pages/admin/campaigns/detail";
import { CampaignTagsManagement } from "@/pages/admin/campaigns/tags";
import { CampaignTemplatesManagement } from "@/pages/admin/campaigns/templates";
import { ConversationsList } from "@/pages/admin/conversations";
import { ConversationReportsList } from "@/pages/admin/conversations/reports";
import { ConversationDetailPage } from "@/pages/admin/conversations/detail";
import { RelaisList } from "@/pages/admin/relais";
import { RelaisInterestsList } from "@/pages/admin/relais/interests";
import { RelaisDetail } from "@/pages/admin/relais/detail";
import { LocationExportPage } from "@/pages/admin/location";
import { FailureReasonList } from "@/pages/failure-reasons";
import { ResidenceRejectionReasonList } from "@/pages/residence-rejection-reasons";
import { ProDashboardBadgesPage } from "@/pages/admin/pro-dashboard-badges";
import { ProWarningsAdminPage } from "@/pages/admin/warnings";
import { ReverseSearchV2AdminPage } from "@/pages/admin/reverse-search-v2";
import { AdminRoute } from "@/components/auth/admin-route";
import { ResourceRoute } from "@/components/auth/resource-route";

function RouteErrorBoundary() {
  const location = useLocation();
  return (
    <AppErrorBoundary key={location.pathname}>
      <Outlet />
    </AppErrorBoundary>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        element={
          <Authenticated
            key="authenticated-inner"
            fallback={<LoginPage />}
            v3LegacyAuthProviderCompatible={true}
          >
            <ThemedLayoutV2
              Header={() => <Header sticky />}
              Sider={(props) => <CustomSider {...props} fixed />}
              Title={({ collapsed }) => (
                <ThemedTitleV2
                  collapsed={collapsed}
                  text={""}
                  icon={<AppIcon />}
                />
              )}
            >
              <RouteErrorBoundary />
            </ThemedLayoutV2>
          </Authenticated>
        }
      >
        <Route index element={<RoleBasedRedirect />} />
        <Route path={"/configs"}>
          <Route index element={<EditConfig />} />
        </Route>
        <Route path={"/residences"}>
          <Route index element={<ListResidences />} />
          <Route path="edit/:id" element={<EditResidence />} />
          <Route path="show/:id" element={<ShowResidence />} />
          <Route
            path="en-validation"
            element={<ListResidencesEnValidation />}
          />
          <Route path="validé" element={<ListResidencesValides />} />
          <Route path="rejetées" element={<ListResidencesRejetees />} />
          <Route path="reduction" element={<ListResidencesReduction />} />
        </Route>
        <Route path={"/reservations"}>
          <Route index element={<ListReservations />} />
          {/*<Route path="create" element={<CreateReservation/>}/>*/}
          <Route path="edit/:id" element={<EditReservation />} />
          <Route path="show/:id" element={<ShowReservation />} />
          <Route
            path="valide-termine"
            element={<ListReservationsValideTermine />}
          />
          <Route
            path="en-validation"
            element={<ListReservationsEnValidation />}
          />
          <Route
            path="echoue-annule"
            element={<ListReservationsEchoueAnnule />}
          />
          {/* Même garde que la lecture des réservations (Admin + Commercial côté front). */}
          <Route element={<ResourceRoute resource="reservations" />}>
            <Route path="motifs-echec" element={<ListMotifsEchec />} />
          </Route>
          {/* GET /reservations/relances est réservé au rôle Admin côté API. */}
          <Route element={<AdminRoute />}>
            <Route path="relances" element={<ListRelances />} />
            {/* POST /admin/reservations/creation : rôle Admin uniquement (Financier / Commercial refusés par l'API). */}
            <Route path="create" element={<CreateReservationAdmin />} />
          </Route>
        </Route>
        <Route path={"/furnitures"}>
          <Route index element={<ListFurnitures />} />
          <Route path="edit/:id" element={<EditFurniture />} />
          <Route path="show/:id" element={<ShowFurniture />} />
        </Route>
        <Route path={"/biens-immobiliers"}>
          <Route index element={<ListBienImmobiliers />} />
          <Route path="edit/:id" element={<EditBienImmobilier />} />
          <Route path="show/:id" element={<ShowBienImmobilier />} />
          <Route
            path="en-validation"
            element={<ListBienImmobilierEnValidation />}
          />
          <Route path="validé" element={<ListBienImmobilierValide />} />
          <Route
            path="non-disponible"
            element={<ListBienImmobilierNonDisponible />}
          />
          <Route path="disponible" element={<ListBienImmobilierDisponible />} />
        </Route>
        <Route path={"/users"}>
          <Route index element={<ListUsers />} />
          <Route path="admin" element={<ListAdmins />} />
          <Route path="pro-entreprise" element={<ListProEntreprise />} />
          <Route path="pro-particulier" element={<ListProParticulier />} />
          <Route path="utilisateurs-valides" element={<ListValidUsers />} />
          <Route
            path="utilisateurs-non-valides"
            element={<ListNoneValidUsers />}
          />
          <Route path="customer" element={<ListCustomers />} />
          <Route path="financier" element={<ListFinanciers />} />
          <Route path="commercial" element={<ListCommerciaux />} />
          <Route path="create" element={<CreateUser />} />
          <Route path="edit/:id" element={<EditUser />} />
          <Route path="show/:id" element={<ShowUser />} />
        </Route>
        <Route path={"/feed"}>
          <Route index element={<FeedIndex />} />
          <Route path="home" element={<FeedHomeConfig />} />
          <Route path="list" element={<ListFeed />} />
          <Route path="legacy" element={<ListFeedLegacy />} />
          <Route path="legacy/show/:id" element={<ShowFeedLegacy />} />
          <Route path="videos/upload" element={<FeedUploadIndex />} />
          <Route path="videos/upload/promo" element={<FeedUploadPromo />} />
          <Route
            path="videos/upload/with-property"
            element={<FeedVideosUpload />}
          />
          <Route path="show/:id" element={<ShowFeed />} />
        </Route>
        <Route path={"/banners"}>
          <Route index element={<ListBanners />} />
          <Route path="new" element={<CreateBanner />} />
          <Route path=":id/edit" element={<EditBanner />} />
        </Route>
        <Route path={"/alerts"}>
          <Route index element={<ListAlerts />} />
          <Route path="show/:id" element={<ShowAlert />} />
          <Route path="en-attente" element={<ListAlertsEnAttente />} />
          <Route path="propositions" element={<ListAlertsPropositions />} />
          <Route path="clôturées" element={<ListAlertsCloturees />} />
        </Route>
        <Route path={"/demandes-pro-particulier"}>
          <Route index element={<ListDemandeProParticulier />} />
          <Route path="show/:id" element={<ShowDemandeProParticulier />} />
          <Route
            path="en-attente"
            element={<ListDemandeProParticulierPending />}
          />
          <Route
            path="approuvées"
            element={<ListDemandeProParticulierApproved />}
          />
          <Route
            path="rejetées"
            element={<ListDemandeProParticulierRejected />}
          />
        </Route>
        <Route path={"/demandes-visites"}>
          <Route index element={<ListDemandeVisites />} />
          <Route path="edit/:id" element={<EditDemandeVisite />} />
          <Route path="show/:id" element={<ShowDemandeVisite />} />
          <Route
            path="en-validation"
            element={<ListDemandeVisiteEnValidation />}
          />
          <Route path="validé" element={<ListDemandeVisitesValides />} />
        </Route>
        <Route path={"/payments"}>
          <Route index element={<ListPayments />} />
          <Route path="factures" element={<ListPaymentsFactures />} />
          <Route path="retraits" element={<ListPaymentsDemandesRetrait />} />
          <Route path="protection" element={<PaymentProtectionPage />} />
          <Route path="edit/:id" element={<EditPayment />} />
        </Route>
        <Route path={"withdrawal-requests"}>
          <Route index element={<ListWithdrawalRequest />} />
          <Route path="pending" element={<ListWithdrawalRequestPending />} />
          <Route path="approved" element={<ListWithdrawalRequestApproved />} />
          <Route path="processing" element={<ListWithdrawalRequestProcessing />} />
          <Route path="rejected" element={<ListWithdrawalRequestRejected />} />
          <Route path="create" element={<CreateWithdrawalRequest />} />
          <Route path="edit/:id" element={<EditWithdrawalRequest />} />
          <Route path="show/:id" element={<ShowWithdrawalRequest />} />
        </Route>
        <Route path={"transfers"}>
          <Route index element={<ListTransfers />} />
          <Route path="successful" element={<ListTransfersSuccessful />} />
          <Route path="pending" element={<ListTransfersPending />} />
          <Route path="failed" element={<ListTransfersFailed />} />
          <Route path="create" element={<CreateTransfer />} />
          <Route path="edit/:id" element={<EditTransfer />} />
          <Route path="show/:id" element={<ShowTransfer />} />
        </Route>
        <Route path={"/user-preferences"}>
          <Route index element={<ListUserPreferences />} />
        </Route>
        <Route path={"/ads/campaigns"}>
          <Route index element={<AdCampaignList />} />
          <Route path="create" element={<AdCampaignCreate />} />
          <Route path="edit/:id" element={<AdCampaignEdit />} />
          <Route path="show/:id" element={<AdCampaignShow />} />
        </Route>
        <Route path={"/polls"}>
          <Route index element={<PollList />} />
          <Route path="create" element={<PollCreate />} />
          <Route path="edit/:id" element={<PollEdit />} />
          <Route path="show/:id" element={<PollShow />} />
        </Route>
        <Route path={"/admin/pro-certification"}>
          <Route index element={<ProCertificationList />} />
          <Route path=":userId" element={<ProCertificationDetail />} />
        </Route>
        <Route path={"/admin/clients-statistiques"}>
          <Route index element={<ClientsStatistiquesList />} />
          <Route path=":clientId" element={<ClientsStatistiquesDetail />} />
        </Route>
        <Route path={"/admin/campaigns"}>
          <Route index element={<CampaignsList />} />
          <Route path="create" element={<CampaignCreate />} />
          <Route path=":campagneId" element={<CampaignDetail />} />
        </Route>
        <Route path={"/admin/campaign-tags"}>
          <Route index element={<CampaignTagsManagement />} />
        </Route>
        <Route path={"/admin/campaign-templates"}>
          <Route index element={<CampaignTemplatesManagement />} />
        </Route>
        <Route path={"/admin/conversations"}>
          <Route index element={<ConversationsList />} />
          <Route path="reports" element={<ConversationReportsList />} />
          <Route path=":conversationId" element={<ConversationDetailPage />} />
        </Route>
        <Route path={"/admin/relais"}>
          <Route index element={<RelaisList />} />
          <Route path="interests" element={<RelaisInterestsList />} />
          <Route path=":relaisId" element={<RelaisDetail />} />
        </Route>
        {/* Données GPS sensibles : guard de rôle en plus du masquage du menu. */}
        <Route path={"/admin/location"} element={<AdminRoute />}>
          <Route index element={<LocationExportPage />} />
        </Route>
        {/* GET/PUT réservés au rôle Admin côté back. */}
        <Route path={"/admin/pro-dashboard-badges"} element={<AdminRoute />}>
          <Route index element={<ProDashboardBadgesPage />} />
        </Route>
        <Route path={"/admin/warnings"} element={<AdminRoute />}>
          <Route index element={<ProWarningsAdminPage />} />
        </Route>
        <Route path={"/admin/reverse-search-v2"} element={<AdminRoute />}>
          <Route index element={<ReverseSearchV2AdminPage />} />
        </Route>
        <Route path={"/failure-reasons"} element={<AdminRoute />}>
          <Route index element={<FailureReasonList />} />
        </Route>
        {/* Lecture : Admin, Financier, Commercial ; gestion réservée à l'Admin (dans la page et côté back). */}
        <Route
          path={"/residence-rejection-reasons"}
          element={<ResourceRoute resource="admin/residence-rejection-reasons" />}
        >
          <Route index element={<ResidenceRejectionReasonList />} />
        </Route>
        <Route path={"/statistics"}>
          <Route index element={<Statistics />} />
        </Route>
        <Route path="*" element={<ErrorComponent />} />
      </Route>
    </Routes>
  );
}

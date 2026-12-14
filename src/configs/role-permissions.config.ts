import { UserRole } from "@/core/domain/users";

export interface RolePermission {
    resources: string[];
    defaultRedirect: string;
}

export const rolePermissions: Record<string, RolePermission> = {
    [UserRole.Admin]: {
        resources: [
            "statistics",
            "alerts",
            "demandes-pro-particulier",
            "demandes-visites",
            "residences",
            "reservations",
            "biens-immobiliers",
            "furnitures",
            "users",
            "user-preferences",
            "wallet-transactions",
            "wallets",
            "withdrawal-requests",
            "transfers",
            "payments",
            "payment-protection",
            "feed",
            "banners",
            "ads/campaigns",
            "polls",
            "admin/pro-certification",
            "admin/clients-statistiques",
            "admin/location",
            "admin/campaigns",
            "admin/campaign-tags",
            "admin/campaign-templates",
            "admin/conversations",
            "admin/relais",
            "admin/reservation-failure-reasons",
            "admin/residence-rejection-reasons",
            "admin/pro-dashboard-badges",
            "admin/warnings",
            "admin/reverse-search-v2",
            "configs",
        ],
        defaultRedirect: "/demandes-visites",
    },
    [UserRole.Financier]: {
        resources: [
            "withdrawal-requests",
            "transfers",
            "payments",
            "payment-protection",
            "admin/residence-rejection-reasons",
        ],
        defaultRedirect: "/withdrawal-requests",
    },
    [UserRole.Commercial]: {
        resources: [
            "statistics",
            "alerts",
            "demandes-pro-particulier",
            "demandes-visites",
            "residences",
            "reservations",
            "biens-immobiliers",
            "furnitures",
            "users",
            "user-preferences",
            "feed",
            "ads/campaigns",
            "admin/residence-rejection-reasons",
        ],
        defaultRedirect: "/demandes-visites",
    },
};

export const canAccessResource = (role: string, resource: string): boolean => {
    const permissions = rolePermissions[role];
    if (!permissions) return false;
    return permissions.resources.includes(resource);
};

export const getDefaultRedirect = (role: string): string => {
    const permissions = rolePermissions[role];
    return permissions?.defaultRedirect || "/";
};

export const getAllowedResources = (role: string): string[] => {
    const permissions = rolePermissions[role];
    return permissions?.resources || [];
};

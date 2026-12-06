import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { axiosInstance } from "@/lib/providers/utils/axios";
import { API_URL } from "@/configs/app.config";

export type WarningStatus = "ACTIVE" | "RESOLVED";

export interface ProManualWarning {
  id: string;
  proId: string;
  residenceId: string | null;
  residenceName: string | null;
  reason: string;
  resolutionAdvice?: string | null;
  pointsDeduction?: number;
  pointsBefore?: number | null;
  pointsAfter?: number | null;
  status: WarningStatus;
  createdAt: string;
  resolvedAt?: string | null;
  proFirstName?: string | null;
  proLastName?: string | null;
  proEmail?: string | null;
  proPhoneNumber?: string | null;
}

export interface ProReliabilityWarningsView {
  manualWarnings: ProManualWarning[];
  points: number;
  maxPoints: number;
}

export interface CreateProReliabilityWarningInput {
  reason: string;
  resolutionAdvice: string;
  pointsDeduction: number;
}

const BASE = `${API_URL}/admin/pro-reliability`;
const listKey = ["pro-reliability-warnings", "list"];

export function useProReliabilityWarnings(proId: string | undefined) {
  return useQuery<ProReliabilityWarningsView>(
    ["pro-reliability-warnings", "pro", proId],
    async () => {
      const res = await axiosInstance.get<{ data: ProReliabilityWarningsView }>(`${BASE}/pros/${encodeURIComponent(proId!)}`);
      return res.data.data;
    },
    { enabled: Boolean(proId), retry: false }
  );
}

export function useAllProReliabilityWarnings(status?: WarningStatus) {
  return useQuery<ProManualWarning[]>(
    [...listKey, status ?? "ALL"],
    async () => {
      const res = await axiosInstance.get<{ data: ProManualWarning[] }>(`${BASE}/warnings`, {
        params: status ? { status } : undefined,
      });
      return res.data.data;
    },
    { retry: false }
  );
}

export function useCreateProReliabilityWarning(proId: string) {
  const queryClient = useQueryClient();
  return useMutation(
    async (input: CreateProReliabilityWarningInput) => {
      const res = await axiosInstance.post<{ data: ProManualWarning }>(
        `${BASE}/pros/${encodeURIComponent(proId)}/warnings`,
        {
          reason: input.reason.trim(),
          resolutionAdvice: input.resolutionAdvice.trim(),
          pointsDeduction: input.pointsDeduction,
        }
      );
      return res.data.data;
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries(["pro-reliability-warnings"]);
      },
    }
  );
}

export function useResolveProReliabilityWarning() {
  const queryClient = useQueryClient();
  return useMutation(
    async (warningId: string) => {
      const res = await axiosInstance.post<{ data: ProManualWarning }>(
        `${BASE}/warnings/${encodeURIComponent(warningId)}/resolve`
      );
      return res.data.data;
    },
    {
      onSuccess: () => queryClient.invalidateQueries(["pro-reliability-warnings"]),
    }
  );
}

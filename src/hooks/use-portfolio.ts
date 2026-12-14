"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/http/client";
import type { PortfolioSnapshot } from "@/types/portfolio";


const KEY = ["portfolio"] as const;

async function fetchPortfolio(): Promise<PortfolioSnapshot> {
  return api.get<PortfolioSnapshot>("/api/v1/portfolio");
}

export function usePortfolio() {
  return useQuery({
    queryKey: KEY,
    queryFn: fetchPortfolio,
  });
}

export function useRefreshPortfolio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<PortfolioSnapshot>("/api/v1/portfolio/refresh"),
    onSuccess: async (data) => {
      qc.setQueryData(KEY, data);
    },
  });
}
import { useCallback, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { rfqRequestApi } from "@/services/rfqRequestApi";
import { useToast } from "@/hooks/use-toast";
import type { ApiResponse } from "@/types";
import type { RfqDetail } from "@/types/rfq-request";

export function useRfqMeta() {
  return useQuery({
    queryKey: queryKeys.rfqRequests.meta(),
    queryFn: async () => {
      const res = await rfqRequestApi.meta();
      if (!res.success || !res.data) throw new Error(res.error || "Failed to load RFQ options");
      return res.data;
    },
    staleTime: 10 * 60_000,
  });
}

/** Vendor emails are sent after the response; poll while any are still pending (bounded). */
const DISPATCH_POLL_MS = 4_000;
const DISPATCH_POLL_MAX_MS = 3 * 60_000;

export function useRfqDetail(id: string | undefined) {
  const pollStartedAt = useRef<number | null>(null);

  return useQuery({
    queryKey: queryKeys.rfqRequests.detail(id ?? ""),
    enabled: Boolean(id),
    refetchInterval: (query) => {
      const pending = query.state.data?.dispatches?.some((d) => d.emailStatus === "pending") ?? false;
      if (!pending) {
        pollStartedAt.current = null;
        return false;
      }
      pollStartedAt.current ??= Date.now();
      return Date.now() - pollStartedAt.current < DISPATCH_POLL_MAX_MS ? DISPATCH_POLL_MS : false;
    },
    queryFn: async () => {
      const res = await rfqRequestApi.get(id as string);
      if (!res.success || !res.data) {
        const err = new Error(res.error || "Failed to load RFQ") as Error & { status?: number };
        err.status = res.status;
        throw err;
      }
      return res.data;
    },
  });
}

/**
 * Runs an RFQ action that returns the refreshed workspace payload, writes it
 * into the cache, invalidates lists, and toasts success / failure.
 */
export function useRfqAction(id: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(
    async (
      key: string,
      action: () => Promise<ApiResponse<RfqDetail>>,
      successMessage?: string | ((data: RfqDetail) => string),
    ): Promise<RfqDetail | null> => {
      setPending(key);
      try {
        const res = await action();
        if (!res.success || !res.data) {
          toast({ title: "Action failed", description: res.error || "Something went wrong", variant: "destructive" });
          return null;
        }
        queryClient.setQueryData(queryKeys.rfqRequests.detail(id), res.data);
        void queryClient.invalidateQueries({ queryKey: [...queryKeys.rfqRequests.all, "list"] });
        if (successMessage) {
          toast({ title: typeof successMessage === "function" ? successMessage(res.data) : successMessage });
        }
        return res.data;
      } finally {
        setPending(null);
      }
    },
    [id, queryClient, toast],
  );

  return { run, pending };
}

"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type { AggregateStats, QueryHistoryItem } from "@/lib/types";

export function useStats() {
  const [aggregate, setAggregate] = useState<AggregateStats | null>(null);
  const [queries, setQueries] = useState<QueryHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [agg, hist] = await Promise.all([
        api.getAggregateStats(),
        api.getQueryHistory(),
      ]);
      setAggregate(agg);
      setQueries(hist.queries);
    } catch (e) {
      console.error("Failed to load stats:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { aggregate, queries, loading, refresh: load };
}

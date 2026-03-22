"use client";
import { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import type { KnowledgeBase, AppConfig } from "@/lib/types";

export function useConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [appTitle, setAppTitle] = useState("Knowledge Oracle");

  const refresh = useCallback(async () => {
    try {
      const [cfg, kbs] = await Promise.all([
        api.getConfig(),
        api.getKnowledgeBases(),
      ]);
      setConfig(cfg);
      setKnowledgeBases(kbs);
      const activeKB = cfg.active_knowledge_bases?.[0];
      if (activeKB && cfg.knowledge_bases[activeKB]) {
        setAppTitle(cfg.knowledge_bases[activeKB].name);
      }
    } catch (err) {
      console.error("Failed to load config:", err);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { config, knowledgeBases, appTitle, refresh };
}

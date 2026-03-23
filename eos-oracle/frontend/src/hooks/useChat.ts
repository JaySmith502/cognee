"use client";
import { useState, useCallback, useEffect } from "react";
import { api } from "@/lib/api";
import type { ChatMessage, ContextDoc } from "@/lib/types";

export function useChat(initialKBs?: string[]) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [contextDocs, setContextDocs] = useState<ContextDoc[]>([]);
  const [selectedKBs, setSelectedKBs] = useState<string[]>(initialKBs || []);
  const [loading, setLoading] = useState(false);

  // Sync when initialKBs changes (e.g., client-side navigation from Brains page)
  useEffect(() => {
    if (initialKBs && initialKBs.length > 0) {
      setSelectedKBs(initialKBs);
    }
  }, [initialKBs?.join(",")]);

  const sendMessage = useCallback(
    async (question: string) => {
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
      };
      setMessages((prev) => [...prev, userMsg]);
      setLoading(true);

      try {
        const result = await api.chat(question, contextDocs, selectedKBs);
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.response,
          referenced_nodes: result.referenced_nodes,
          traversal_stats: result.traversal_stats,
          prompt_tokens: result.prompt_tokens,
          completion_tokens: result.completion_tokens,
          model: result.model,
          latency_ms: result.latency_ms,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        return result.referenced_nodes;
      } catch (err) {
        const errorMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        };
        setMessages((prev) => [...prev, errorMsg]);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [contextDocs, selectedKBs]
  );

  const addContextDoc = useCallback((doc: ContextDoc) => {
    setContextDocs((prev) => [...prev, doc]);
  }, []);

  const removeContextDoc = useCallback((name: string) => {
    setContextDocs((prev) => prev.filter((d) => d.name !== name));
  }, []);

  return {
    messages,
    contextDocs,
    selectedKBs,
    setSelectedKBs,
    loading,
    sendMessage,
    addContextDoc,
    removeContextDoc,
  };
}

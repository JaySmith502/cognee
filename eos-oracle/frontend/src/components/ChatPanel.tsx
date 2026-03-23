"use client";
import { useEffect, useRef } from "react";
import { useChat } from "@/hooks/useChat";
import ChatMessage from "./ChatMessage";
import ChatInput from "./ChatInput";
import ContextChip from "./ContextChip";
import KBSelector from "./KBSelector";
import type { KnowledgeBase } from "@/lib/types";

export default function ChatPanel({
  knowledgeBases,
  onFocusNodes,
  initialSelectedKBs,
}: {
  knowledgeBases: KnowledgeBase[];
  onFocusNodes: (nodeIds: string[]) => void;
  initialSelectedKBs?: string[];
}) {
  const {
    messages,
    contextDocs,
    selectedKBs,
    setSelectedKBs,
    loading,
    sendMessage,
    addContextDoc,
    removeContextDoc,
  } = useChat(initialSelectedKBs);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  const handleSend = async (question: string) => {
    const referencedNodes = await sendMessage(question);
    if (referencedNodes && referencedNodes.length > 0) {
      onFocusNodes(referencedNodes);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#0f0f1e]">
      <div className="px-4 py-3 bg-[#111827] border-b border-[#1e293b]">
        <h2 className="text-sm font-bold text-[#e2e8f0]">Chat</h2>
      </div>

      {knowledgeBases.length > 1 && (
        <div className="px-4 py-2 border-b border-[#1e293b]/50">
          <KBSelector
            knowledgeBases={knowledgeBases}
            selected={selectedKBs}
            onChange={setSelectedKBs}
          />
        </div>
      )}

      {contextDocs.length > 0 && (
        <div className="px-4 py-2 space-y-1 border-b border-[#1e293b]/50">
          {contextDocs.map((doc) => (
            <ContextChip
              key={doc.name}
              name={doc.name}
              onRemove={() => removeContextDoc(doc.name)}
            />
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
      >
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-[#475569] text-sm">
            Ask a question to explore the knowledge graph
          </div>
        )}
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-[#475569] text-sm">
            <div className="w-2 h-2 rounded-full bg-[#22d3ee] animate-pulse" />
            Searching knowledge graph...
          </div>
        )}
      </div>

      <div className="px-4 py-3 border-t border-[#1e293b]">
        <ChatInput
          onSend={handleSend}
          onAddContext={addContextDoc}
          loading={loading}
        />
      </div>
    </div>
  );
}

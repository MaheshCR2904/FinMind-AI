import React from 'react';
import { MessageSquarePlus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import AIChatWindow from '../../components/ai/AIChatWindow';

export default function AssistantPage() {
  const {
    aiThreads,
    setAiThreads,
    activeThreadId,
    setActiveThreadId,
    loadChatSessionMessages,
    user,
  } = useApp();

  const createNewConversation = () => {
    const newId = `thread_${Date.now()}`;
    const newThread = {
      id: newId,
      isBackendSession: false,
      title: 'New Financial Chat',
      updatedAt: 'Just now',
      messages: [
        {
          id: `msg_${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          content: `Hi ${user.name}! Ready for a fresh financial check-in. Ask about your spending, savings plans, or upcoming purchases.`,
        },
      ],
    };
    setAiThreads((prev) => [newThread, ...prev]);
    setActiveThreadId(newId);
  };

  const handleSelectThread = (thread) => {
    setActiveThreadId(thread.id);
    if (thread.isBackendSession) {
      loadChatSessionMessages(thread.id);
    }
  };

  const deleteThread = async (thread) => {
    if (thread.isBackendSession) {
      try {
        await aiService.deleteChatSession(thread.id);
      } catch {
        // continue removing locally if session already missing
      }
    }
    if (aiThreads.length <= 1) {
      createNewConversation();
      return;
    }
    const remaining = aiThreads.filter((t) => t.id !== thread.id);
    setAiThreads(remaining);
    if (activeThreadId === thread.id && remaining[0]) {
      setActiveThreadId(remaining[0].id);
      if (remaining[0].isBackendSession) {
        loadChatSessionMessages(remaining[0].id);
      }
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-140px)] min-h-[560px]">
      {/* Chat History Sidebar */}
      <div className="lg:col-span-4 xl:col-span-3 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 flex flex-col overflow-hidden shadow-[0_2px_12px_rgba(23,43,37,0.03)]">
        <div className="p-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-white">
            Chat History
          </h3>
          <button
            type="button"
            onClick={createNewConversation}
            className="px-2.5 py-1.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {aiThreads.map((t) => {
            const active = t.id === activeThreadId;
            return (
              <div
                key={t.id}
                onClick={() => handleSelectThread(t)}
                className={`group flex items-center justify-between gap-2 p-3 rounded-xl cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-300'
                    : 'hover:bg-[#F7F9FC] dark:hover:bg-slate-800/60 text-[#172B25] dark:text-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{t.title}</p>
                  <p className="text-[11px] text-[#64748B] truncate">{t.updatedAt}</p>
                </div>
                {aiThreads.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteThread(t);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:text-rose-600 transition-opacity cursor-pointer"
                    title="Delete thread"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main Conversational Window */}
      <div className="lg:col-span-8 xl:col-span-9 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 overflow-hidden shadow-[0_2px_12px_rgba(23,43,37,0.03)] flex flex-col">
        <AIChatWindow />
      </div>
    </div>
  );
}

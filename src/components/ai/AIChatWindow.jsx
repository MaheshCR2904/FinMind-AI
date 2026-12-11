import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { aiService } from '../../services/aiService';
import { USE_LIVE_BACKEND } from '../../services/apiClient';
import AIMessageBubble from './AIMessageBubble';

export const SUGGESTED_PROMPTS = [
  'How much did I spend this month?',
  'How can I save ₹5,000?',
  'Where am I spending unnecessarily?',
  'Can I afford a ₹60,000 laptop?',
  'Compare my expenses.',
  'Create a savings plan.',
];

export default function AIChatWindow({ compact = false }) {
  const {
    user,
    currentSummary,
    savingsGoal,
    settings,
    aiThreads,
    setAiThreads,
    activeThreadId,
    setActiveThreadId,
    aiProviderStatus,
  } = useApp();

  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const [chatError, setChatError] = useState('');
  const endRef = useRef(null);

  const activeThread = aiThreads.find((t) => t.id === activeThreadId) || aiThreads[0];
  const messages = activeThread?.messages || [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isTyping]);

  const sendMessage = async (textToSend) => {
    const clean = (textToSend ?? input).trim();
    if (!clean || isTyping) return;

    setChatError('');
    const currentThreadId = activeThread.id;
    const isBackendSession = Boolean(activeThread?.isBackendSession);
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const userMsg = {
      id: `msg_${Date.now()}`,
      role: 'user',
      timestamp: nowTime,
      content: clean,
    };

    setAiThreads((prev) =>
      prev.map((t) =>
        t.id === currentThreadId
          ? {
              ...t,
              title: t.messages.length <= 1 ? clean.slice(0, 36) : t.title,
              updatedAt: `Today, ${nowTime}`,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    setInput('');
    setIsTyping(true);

    try {
      const reply = await aiService.generateChatReply({
        prompt: clean,
        sessionId: isBackendSession ? currentThreadId : undefined,
        summary: currentSummary,
        categoryTotals: currentSummary.categoryTotals,
        savingsGoal,
        currency: settings.currency,
      });

      const botMsg = {
        id: reply.assistant_message?.id || `msg_${Date.now() + 1}`,
        role: 'assistant',
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        content: reply.content,
      };

      const persistedSessionId = reply.session?.id;
      setAiThreads((prev) =>
        prev.map((t) =>
          t.id === currentThreadId
            ? {
                ...t,
                id: persistedSessionId || t.id,
                isBackendSession: Boolean(persistedSessionId || t.isBackendSession),
                title: reply.session?.title || t.title,
                messages: [...t.messages, botMsg],
              }
            : t
        )
      );
      if (persistedSessionId && persistedSessionId !== currentThreadId) {
        setActiveThreadId(persistedSessionId);
      }
    } catch (err) {
      setChatError(err.message || 'Could not reach FinMind AI assistant.');
    } finally {
      setIsTyping(false);
    }
  };

  const handleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceNote('Voice recognition is unavailable in this browser. Type your question below.');
      setTimeout(() => setVoiceNote(''), 3500);
      return;
    }
    if (listening) {
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      setVoiceNote('Could not capture voice input. Please try typing.');
      setTimeout(() => setVoiceNote(''), 3000);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleSpeak = (text) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  const clearConversation = () => {
    setAiThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              messages: [
                {
                  id: `msg_reset_${Date.now()}`,
                  role: 'assistant',
                  timestamp: new Date().toLocaleTimeString('en-IN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  content: `Conversation cleared. Ask me anything about your ${user.name}'s verified budget, savings targets, or affordability checks.`,
                },
              ],
            }
          : t
      )
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Status Banner */}
      <div className="px-4 py-2.5 border-b border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC]/70 dark:bg-slate-900/60 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-[#E4F4EB] dark:bg-emerald-950/70 text-[#167D5A] dark:text-emerald-300">
            <Sparkles className="w-3 h-3" />
            {USE_LIVE_BACKEND
              ? aiProviderStatus?.configured
                ? `Live AI · ${aiProviderStatus.model}`
                : 'Grounded AI · MongoDB Live'
              : 'Simulated AI · Context-Aware'}
          </span>
          {!compact && (
            <span className="text-xs text-[#64748B] dark:text-slate-400 truncate">
              Grounded in your deterministic ledger calculations
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={clearConversation}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-rose-600 transition-colors cursor-pointer shrink-0"
          title="Clear conversation"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <AIMessageBubble
            key={msg.id}
            message={msg}
            userInitials={user.avatarInitials}
            onSpeak={settings.aiVoiceEnabled ? handleSpeak : undefined}
          />
        ))}

        {isTyping && (
          <div className="flex items-center gap-2.5 text-xs text-[#64748B] dark:text-slate-400 pl-1">
            <div className="h-7 w-7 rounded-xl bg-[#167D5A] text-white flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 animate-pulse" />
            </div>
            <div className="px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#167D5A] animate-bounce" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#167D5A] animate-bounce [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#167D5A] animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        )}
        {chatError && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
            {chatError}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Suggested Prompts */}
      <div className="px-4 py-2 border-t border-[#E5EAE7]/70 dark:border-slate-800/80 bg-[#F7F9FC]/40 dark:bg-slate-900/40">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(compact ? SUGGESTED_PROMPTS.slice(0, 3) : SUGGESTED_PROMPTS).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700 text-[#172B25] dark:text-slate-200 hover:border-[#167D5A] hover:text-[#167D5A] dark:hover:text-emerald-400 transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
        {voiceNote && (
          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">{voiceNote}</p>
        )}
      </div>

      {/* Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="p-3 sm:p-4 border-t border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={handleVoiceInput}
          title={listening ? 'Stop listening' : 'Voice input'}
          className={`h-10 w-10 rounded-xl flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
            listening
              ? 'bg-rose-50 border-rose-300 text-rose-600'
              : 'border-[#E5EAE7] dark:border-slate-700 text-[#64748B] hover:text-[#167D5A] hover:bg-[#F7F9FC] dark:hover:bg-slate-800'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask FinMind AI about your budget, savings, or affordability..."
          className="flex-1 rounded-xl border border-[#E5EAE7] dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-800 px-3.5 py-2.5 text-sm text-[#172B25] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#167D5A]/30 focus:border-[#167D5A]"
        />

        <button
          type="submit"
          disabled={!input.trim() || isTyping}
          className="h-10 px-4 rounded-xl bg-[#167D5A] hover:bg-[#126649] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Check, Copy, User, Volume2 } from 'lucide-react';

export default function AIMessageBubble({ message, userInitials = 'MS', onSpeak }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}
    >
      <div
        className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 text-xs font-semibold ${
          isUser
            ? 'bg-[#172B25] text-white dark:bg-slate-700'
            : 'bg-[#167D5A] text-white'
        }`}
      >
        {isUser ? (
          userInitials ? <span>{userInitials}</span> : <User className="w-4 h-4" />
        ) : (
          <Bot className="w-4 h-4" />
        )}
      </div>

      <div className={`max-w-[82%] space-y-1.5 ${isUser ? 'items-end flex flex-col' : ''}`}>
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
            isUser
              ? 'bg-[#167D5A] text-white rounded-tr-sm'
              : 'bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 text-[#172B25] dark:text-slate-100 rounded-tl-sm shadow-xs'
          }`}
        >
          {message.content}
        </div>

        <div className="flex items-center gap-2 px-1 text-[11px] text-[#64748B] dark:text-slate-400">
          <span>{message.timestamp}</span>
          {!isUser && (
            <>
              <span>·</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 hover:text-[#167D5A] transition-colors cursor-pointer"
                title="Copy response"
              >
                {copied ? <Check className="w-3 h-3 text-[#167D5A]" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              {onSpeak && (
                <button
                  type="button"
                  onClick={() => onSpeak(message.content)}
                  className="inline-flex items-center gap-1 hover:text-[#167D5A] transition-colors cursor-pointer"
                  title="Read aloud"
                >
                  <Volume2 className="w-3 h-3" />
                  Speak
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}

import React, { useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useGSAP } from '@gsap/react';
import { MessageSquareText, X } from 'lucide-react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import AIChatWindow from '../ai/AIChatWindow';
import { useApp } from '../../context/AppContext';
import {
  attachInteractiveHover,
  gsap,
  prefersReducedMotion,
  registerGsapPlugins,
} from '../../utils/gsapAnimations';

registerGsapPlugins();

export default function DashboardLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { assistantDrawerOpen, setAssistantDrawerOpen } = useApp();
  const location = useLocation();
  const layoutRef = useRef(null);
  const mainRef = useRef(null);

  useGSAP(
    () => {
      const cleanupHover = attachInteractiveHover(
        layoutRef.current?.querySelectorAll('.gsap-dash-nav-hover'),
        { scale: 1.02, y: -1, duration: 0.2 }
      );
      return () => cleanupHover();
    },
    { scope: layoutRef }
  );

  useGSAP(
    () => {
      if (!mainRef.current || prefersReducedMotion()) return;
      gsap.fromTo(
        mainRef.current,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { scope: layoutRef, dependencies: [location.pathname] }
  );

  return (
    <div
      ref={layoutRef}
      className="min-h-screen flex bg-[#F7F9FC] dark:bg-[#0B1210] text-[#172B25] dark:text-slate-100"
    >
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onOpenMobile={() => setMobileOpen(true)} />

        <main ref={mainRef} className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Floating AI Financial Assistant Button */}
      <button
        type="button"
        onClick={() => setAssistantDrawerOpen(true)}
        aria-label="Open FinMind AI Assistant"
        className="gsap-dash-nav-hover no-print fixed bottom-5 right-5 z-40 h-12 px-4 rounded-full bg-[#167D5A] hover:bg-[#126649] text-white shadow-lg shadow-[#167D5A]/25 flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
      >
        <MessageSquareText className="w-4 h-4" />
        <span className="hidden sm:inline">FinMind AI</span>
      </button>

      {/* Slide-over Quick AI Assistant Drawer */}
      <AnimatePresence>
        {assistantDrawerOpen && (
          <div className="no-print fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAssistantDrawerOpen(false)}
              className="fixed inset-0 bg-[#172B25]/35 backdrop-blur-[1px]"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-full max-w-md bg-white dark:bg-slate-900 border-l border-[#E5EAE7] dark:border-slate-800 h-full flex flex-col shadow-2xl"
            >
              <div className="h-14 px-4 border-b border-[#E5EAE7] dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-sm text-[#172B25] dark:text-slate-100">
                    FinMind AI Companion
                  </h3>
                  <p className="text-[11px] text-[#64748B]">Quick Financial Q&A</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAssistantDrawerOpen(false)}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F7F9FC] dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <AIChatWindow compact />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

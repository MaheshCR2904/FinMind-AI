import React, { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useGSAP } from '@gsap/react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  FileSearch,
  FlaskConical,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import ThemeToggle from '../components/common/ThemeToggle';
import { useApp } from '../context/AppContext';
import { USE_LIVE_BACKEND } from '../services/apiClient';
import {
  attachInteractiveHover,
  createSafeSplitHeading,
  gsap,
  prefersReducedMotion,
  registerGsapPlugins,
} from '../utils/gsapAnimations';

registerGsapPlugins();

export default function LandingPage() {
  const { loginDemo, isAuthenticated } = useApp();
  const navigate = useNavigate();
  const pageRef = useRef(null);
  const heroHeadingRef = useRef(null);

  const handleQuickDemo = async (targetPath = '/dashboard') => {
    if (USE_LIVE_BACKEND) {
      navigate(isAuthenticated ? targetPath : '/login', {
        state: isAuthenticated ? undefined : { from: { pathname: targetPath } },
      });
      return;
    }
    await loginDemo();
    navigate(targetPath);
  };

  useGSAP(
    () => {
      const root = pageRef.current;
      if (!root) return;

      const splitInstances = [];
      const hoverCleanups = [];

      hoverCleanups.push(
        attachInteractiveHover(root.querySelectorAll('.gsap-btn'), {
          scale: 1.03,
          y: -2,
          duration: 0.25,
        })
      );
      hoverCleanups.push(
        attachInteractiveHover(root.querySelectorAll('.gsap-nav-link'), {
          scale: 1.02,
          y: -1.5,
          duration: 0.2,
        })
      );

      if (prefersReducedMotion()) {
        return () => {
          hoverCleanups.forEach((fn) => fn());
        };
      }

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // 1. Hero Entrance Timeline + SplitType Character Reveal
        const heroSplit = createSafeSplitHeading(heroHeadingRef.current);
        if (heroSplit) splitInstances.push(heroSplit);

        const heroTl = gsap.timeline({
          defaults: { ease: 'expo.out', force3D: true },
        });

        heroTl.from('.gsap-hero-badge', {
          y: 16,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.out',
        });

        if (heroSplit?.chars?.length) {
          heroTl.from(
            heroSplit.chars,
            {
              yPercent: 115,
              opacity: 0,
              rotateX: -18,
              duration: 0.85,
              stagger: 0.018,
              ease: 'expo.out',
            },
            '-=0.35'
          );
        }

        heroTl
          .from(
            '.gsap-hero-sub',
            {
              y: 22,
              opacity: 0,
              duration: 0.75,
              ease: 'power3.out',
            },
            '-=0.55'
          )
          .from(
            '.gsap-hero-cta',
            {
              y: 18,
              opacity: 0,
              duration: 0.65,
              stagger: 0.1,
              ease: 'power4.out',
            },
            '-=0.5'
          )
          .from(
            '.gsap-hero-preview',
            {
              y: 36,
              opacity: 0,
              scale: 0.985,
              duration: 0.95,
              ease: 'power4.out',
            },
            '-=0.4'
          )
          .from(
            '.gsap-preview-stat',
            {
              y: 16,
              opacity: 0,
              duration: 0.55,
              stagger: 0.07,
              ease: 'power3.out',
            },
            '-=0.55'
          );

        // 2. ScrollTrigger SplitType Section Headings
        root.querySelectorAll('.gsap-section-heading').forEach((headingEl) => {
          const split = createSafeSplitHeading(headingEl);
          if (!split) return;
          splitInstances.push(split);

          gsap.from(split.chars, {
            yPercent: 110,
            opacity: 0,
            duration: 0.75,
            stagger: 0.012,
            ease: 'power4.out',
            scrollTrigger: {
              trigger: headingEl,
              start: 'top 86%',
              once: true,
            },
          });
        });

        // 3. Staggered ScrollTrigger Section Transitions & Cards
        gsap.from('.gsap-feature-card', {
          y: 30,
          opacity: 0,
          duration: 0.75,
          stagger: 0.12,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '#features',
            start: 'top 80%',
            once: true,
          },
        });

        gsap.from('#digital-twin', {
          y: 32,
          opacity: 0,
          duration: 0.85,
          ease: 'power4.out',
          scrollTrigger: {
            trigger: '#digital-twin',
            start: 'top 82%',
            once: true,
          },
        });

        gsap.from('.gsap-twin-tile', {
          y: 18,
          opacity: 0,
          duration: 0.6,
          stagger: 0.08,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '#digital-twin',
            start: 'top 76%',
            once: true,
          },
        });

        gsap.from('.gsap-showcase-card', {
          y: 28,
          opacity: 0,
          duration: 0.75,
          stagger: 0.14,
          ease: 'power4.out',
          scrollTrigger: {
            trigger: '#simulator',
            start: 'top 84%',
            once: true,
          },
        });

        gsap.from('.gsap-step-card', {
          y: 26,
          opacity: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '#how-it-works',
            start: 'top 82%',
            once: true,
          },
        });

        // 4. Desktop-only Subtle Parallax on Visual Elements & Ambient Depth
        mm.add('(min-width: 768px)', () => {
          gsap.to('.gsap-parallax-ambient-1', {
            yPercent: 22,
            ease: 'none',
            scrollTrigger: {
              trigger: '.gsap-hero-section',
              start: 'top top',
              end: 'bottom top',
              scrub: 1.2,
            },
          });

          gsap.to('.gsap-parallax-ambient-2', {
            yPercent: -18,
            ease: 'none',
            scrollTrigger: {
              trigger: '.gsap-hero-section',
              start: 'top top',
              end: 'bottom top',
              scrub: 1.4,
            },
          });

          gsap.to('.gsap-parallax-preview', {
            y: -18,
            ease: 'none',
            scrollTrigger: {
              trigger: '.gsap-hero-preview',
              start: 'top 85%',
              end: 'bottom top',
              scrub: 1.1,
            },
          });

          gsap.to('.gsap-twin-visual', {
            y: -14,
            ease: 'none',
            scrollTrigger: {
              trigger: '#digital-twin',
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          });
        });
      });

      return () => {
        mm.revert();
        splitInstances.forEach((s) => s.revert());
        hoverCleanups.forEach((fn) => fn());
      };
    },
    { scope: pageRef }
  );

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen bg-[#F7F9FC] dark:bg-[#0B1210] text-[#172B25] dark:text-slate-100 overflow-x-hidden"
    >
      {/* Subtle Ambient Parallax Depth Layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="gsap-parallax-ambient-1 absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#167D5A]/[0.05] blur-3xl" />
        <div className="gsap-parallax-ambient-2 absolute top-[38%] -left-32 h-80 w-80 rounded-full bg-[#E4F4EB]/70 dark:bg-emerald-950/30 blur-3xl" />
      </div>

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-[#E5EAE7] dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="gsap-nav-link">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B] dark:text-slate-300">
            <a href="#features" className="gsap-nav-link hover:text-[#167D5A] transition-colors">
              Features
            </a>
            <a href="#digital-twin" className="gsap-nav-link hover:text-[#167D5A] transition-colors">
              Digital Twin
            </a>
            <a href="#simulator" className="gsap-nav-link hover:text-[#167D5A] transition-colors">
              What-If Simulator
            </a>
            <a href="#documents" className="gsap-nav-link hover:text-[#167D5A] transition-colors">
              Documents
            </a>
            <a href="#how-it-works" className="gsap-nav-link hover:text-[#167D5A] transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              to="/login"
              className="gsap-nav-link hidden sm:inline-flex px-4 py-2 rounded-xl text-xs font-semibold text-[#172B25] dark:text-slate-200 hover:bg-[#F7F9FC] dark:hover:bg-slate-800 transition-colors"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => handleQuickDemo()}
              className="gsap-btn px-4 py-2 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              Launch App
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="gsap-hero-section relative z-10 pt-14 pb-16 sm:pt-20 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="max-w-3xl mx-auto text-center">
          <div className="gsap-hero-badge inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E4F4EB] dark:bg-emerald-950/70 border border-[#167D5A]/20 text-[#167D5A] dark:text-emerald-300 text-xs font-semibold mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Your Money. Your Decisions. Your AI.
          </div>

          <h1
            ref={heroHeadingRef}
            className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[54px] tracking-tight text-[#172B25] dark:text-white leading-[1.12]"
          >
            Take Control of Your Financial Future.
          </h1>

          <p className="gsap-hero-sub mt-5 text-base sm:text-lg text-[#64748B] dark:text-slate-300 leading-relaxed max-w-2xl mx-auto">
            FinMind AI combines deterministic financial modeling with explainable AI intelligence.
            Build adaptive budgets, explore your Financial Digital Twin, run What-If simulations,
            and parse bank statements in seconds.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => handleQuickDemo()}
              className="gsap-hero-cta gsap-btn px-6 py-3 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-sm font-semibold shadow-sm transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              Get Started — Live Demo
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#features"
              className="gsap-hero-cta gsap-btn px-6 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700 text-sm font-semibold text-[#172B25] dark:text-slate-100 hover:border-[#167D5A]/40 transition-colors"
            >
              Explore Features
            </a>
          </div>
        </div>

        {/* Product Dashboard Preview */}
        <div className="gsap-hero-preview gsap-parallax-preview mt-14 rounded-2xl border border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_20px_60px_rgba(23,43,37,0.08)] overflow-hidden">
          <div className="h-10 px-4 border-b border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC] dark:bg-slate-800/60 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <span className="text-[11px] font-medium text-[#64748B]">app.finmind.ai/dashboard</span>
            <span className="text-[11px] font-semibold text-[#167D5A]">INR (₹)</span>
          </div>

          <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#64748B]">Good morning, Mahesh!</p>
                  <h2 className="font-display font-bold text-xl text-[#172B25] dark:text-white">
                    Financial Overview — December 2026
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#E4F4EB] text-[#167D5A]">
                  Health Score: 84/100
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  { label: 'Monthly Income', val: '₹30,000', tag: 'Payroll verified' },
                  { label: 'Total Expenses', val: '₹18,000', tag: '60% of income' },
                  { label: 'Available Balance', val: '₹12,000', tag: 'Surplus cash flow' },
                  { label: 'Savings Goal', val: '₹8,000', tag: '62.5% allocated' },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="gsap-preview-stat rounded-xl border border-[#E5EAE7] dark:border-slate-800 bg-[#F7F9FC]/70 dark:bg-slate-800/40 p-3.5"
                  >
                    <p className="text-[11px] text-[#64748B]">{card.label}</p>
                    <p className="font-display font-bold text-lg text-[#172B25] dark:text-white mt-1">
                      {card.val}
                    </p>
                    <p className="text-[10px] text-[#167D5A] font-medium mt-1">{card.tag}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#E5EAE7] dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#172B25] dark:text-slate-100">
                    Cash Flow Allocation (No Double-Counting)
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    ₹18,000 Expenses · ₹5,000 Monthly Savings · ₹7,000 Unallocated Cash
                  </p>
                </div>
                <div className="flex h-3 w-full sm:w-56 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <div className="bg-[#172B25] dark:bg-slate-400 w-[60%]" title="Expenses 60%" />
                  <div className="bg-[#167D5A] w-[17%]" title="Monthly Savings 17%" />
                  <div className="bg-emerald-300 w-[23%]" title="Unallocated 23%" />
                </div>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-[#167D5A]/20 bg-[#E4F4EB]/60 dark:bg-emerald-950/30 p-5 flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-white dark:bg-slate-900 text-[#167D5A]">
                  <Sparkles className="w-3 h-3" /> AI-Generated Insight
                </span>
                <p className="mt-3 text-sm text-[#172B25] dark:text-slate-200 leading-relaxed">
                  &ldquo;Your shopping expenses increased by <strong>18%</strong> compared with last month.
                  Reducing unnecessary purchases by ₹1,500 puts you ahead of your ₹8,000 savings goal.&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleQuickDemo()}
                className="gsap-btn mt-5 w-full py-2.5 rounded-xl bg-[#167D5A] hover:bg-[#126649] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Explore Interactive Workspace
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* AI Assistant & Core Capabilities */}
      <section id="features" className="relative z-10 py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#167D5A]">
            Intelligent Architecture
          </span>
          <h2 className="gsap-section-heading font-display font-bold text-3xl text-[#172B25] dark:text-white mt-2">
            Built for real financial clarity, not clutter.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              key: 'assistant',
              route: '/dashboard/assistant',
              icon: MessageSquareText,
              title: 'AI Financial Assistant',
              desc: 'Ask natural questions like "Can I afford a ₹60,000 laptop?" and receive context-aware explanations grounded in your verified balances.',
              badge: 'Conversational AI',
            },
            {
              key: 'forecast',
              route: '/dashboard/forecast',
              icon: TrendingUp,
              title: 'Adaptive Expense Forecast',
              desc: 'Weighted moving-average projections estimate next-month spending with clear prediction ranges and category risk signals.',
              badge: '±7% Range Model',
            },
            {
              key: 'budget',
              route: '/dashboard/budget',
              icon: BarChart3,
              title: 'AI Budget Studio',
              desc: 'Turn monthly income, fixed commitments, and priorities into an editable budget proposal compared against actual expenditure.',
              badge: 'Editable Proposal',
            },
          ].map((f) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                whileHover={{ y: -6, transition: { type: 'spring', stiffness: 320, damping: 22 } }}
                onClick={() => handleQuickDemo(f.route)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleQuickDemo(f.route);
                  }
                }}
                className="gsap-feature-card group relative rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 hover:border-[#167D5A]/45 p-6 shadow-[0_2px_12px_rgba(23,43,37,0.03)] hover:shadow-[0_14px_34px_rgba(22,125,90,0.09)] transition-colors cursor-pointer flex flex-col justify-between overflow-hidden"
              >
                {/* Top animated accent bar */}
                <span className="absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r from-[#167D5A]/0 via-[#167D5A] to-[#167D5A]/0 scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-center" />

                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <motion.div
                      whileHover={{ rotate: [0, -6, 6, 0], scale: 1.08 }}
                      transition={{ duration: 0.4 }}
                      className="h-10 w-10 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 text-[#167D5A] dark:text-emerald-400 flex items-center justify-center group-hover:bg-[#167D5A] group-hover:text-white transition-colors duration-200"
                    >
                      <Icon className="w-5 h-5" />
                    </motion.div>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[#F7F9FC] dark:bg-slate-800 text-[#64748B] dark:text-slate-300 border border-[#E5EAE7] dark:border-slate-700 group-hover:bg-[#E4F4EB] group-hover:text-[#167D5A] group-hover:border-[#167D5A]/20 transition-colors">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#167D5A] animate-pulse" />
                      {f.badge}
                    </span>
                  </div>

                  <h3 className="font-display font-bold text-lg text-[#172B25] dark:text-white group-hover:text-[#167D5A] dark:group-hover:text-emerald-400 transition-colors">
                    {f.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
                    {f.desc}
                  </p>
                </div>

                {/* Subtle Live Motion Preview Strip */}
                <div className="mt-5 pt-4 border-t border-[#E5EAE7]/80 dark:border-slate-800 flex items-center justify-between gap-3">
                  {f.key === 'assistant' && (
                    <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F7F9FC] dark:bg-slate-800 border border-[#E5EAE7] dark:border-slate-700">
                        <motion.span
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 1.2, repeat: Infinity, delay: 0 }}
                          className="h-1.5 w-1.5 rounded-full bg-[#167D5A]"
                        />
                        <motion.span
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 1.2, repeat: Infinity, delay: 0.2 }}
                          className="h-1.5 w-1.5 rounded-full bg-[#167D5A]"
                        />
                        <motion.span
                          animate={{ opacity: [0.3, 1, 0.3] }}
                          transition={{ duration: 1.2, repeat: Infinity, delay: 0.4 }}
                          className="h-1.5 w-1.5 rounded-full bg-[#167D5A]"
                        />
                      </span>
                      <span className="truncate">Context-ready Q&amp;A</span>
                    </div>
                  )}

                  {f.key === 'forecast' && (
                    <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
                      <svg viewBox="0 0 64 20" className="w-14 h-5 overflow-visible" aria-hidden="true">
                        <motion.path
                          d="M2 16 L16 12 L28 14 L42 7 L60 4"
                          fill="none"
                          stroke="#167D5A"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0 }}
                          whileInView={{ pathLength: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 1.1, ease: 'easeOut', delay: 0.2 }}
                        />
                        <motion.circle
                          cx="60"
                          cy="4"
                          r="2.6"
                          fill="#167D5A"
                          animate={{ scale: [1, 1.35, 1] }}
                          transition={{ duration: 2, repeat: Infinity }}
                        />
                      </svg>
                      <span>Next-month trend</span>
                    </div>
                  )}

                  {f.key === 'budget' && (
                    <div className="flex items-center gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
                      <div className="flex items-end gap-1 h-4" aria-hidden="true">
                        {[
                          { h: '65%', delay: 0.1 },
                          { h: '90%', delay: 0.2 },
                          { h: '50%', delay: 0.3 },
                          { h: '80%', delay: 0.4 },
                        ].map((bar, bIdx) => (
                          <motion.span
                            key={bIdx}
                            initial={{ scaleY: 0.25 }}
                            whileInView={{ scaleY: 1 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: bar.delay }}
                            style={{ height: bar.h, originY: 1 }}
                            className={`w-1.5 rounded-t-sm ${
                              bIdx % 2 === 0 ? 'bg-[#167D5A]' : 'bg-[#167D5A]/40'
                            }`}
                          />
                        ))}
                      </div>
                      <span>Plan vs actual</span>
                    </div>
                  )}

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#167D5A] dark:text-emerald-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Digital Twin + What-If Simulator Showcase */}
      <section className="relative z-10 py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-8">
        <div
          id="digital-twin"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
        >
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#167D5A]">
              <Cpu className="w-4 h-4" /> Financial Digital Twin
            </span>
            <h2 className="gsap-section-heading font-display font-bold text-2xl sm:text-3xl text-[#172B25] dark:text-white">
              A live, double-count-free mirror of your financial position.
            </h2>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
              Most apps blur past reserves with monthly cash flow. FinMind AI strictly separates
              existing savings (₹42,000) from monthly savings allocations (₹5,000) and unallocated
              cash (₹7,000), visualizing every rupee flowing from income to goals.
            </p>
            <ul className="space-y-2 text-sm text-[#172B25] dark:text-slate-200">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#167D5A]" />
                Interactive cash-flow topology between income, essentials, and savings
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#167D5A]" />
                Real-time emergency runway and financial health score
              </li>
            </ul>
          </div>
          <div className="gsap-twin-visual lg:col-span-6 rounded-2xl bg-[#F7F9FC] dark:bg-slate-800/60 border border-[#E5EAE7] dark:border-slate-700 p-6 space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Monthly Income Flow</span>
              <span className="text-[#167D5A]">₹30,000 / mo</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="gsap-twin-tile p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700">
                <p className="text-[11px] text-[#64748B]">Essentials + Commitments</p>
                <p className="font-display font-bold text-base mt-0.5">₹11,500</p>
              </div>
              <div className="gsap-twin-tile p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700">
                <p className="text-[11px] text-[#64748B]">Discretionary</p>
                <p className="font-display font-bold text-base mt-0.5">₹6,500</p>
              </div>
              <div className="gsap-twin-tile p-3.5 rounded-xl bg-[#E4F4EB] dark:bg-emerald-950/60 border border-[#167D5A]/20">
                <p className="text-[11px] text-[#167D5A]">Monthly Savings</p>
                <p className="font-display font-bold text-base text-[#167D5A] mt-0.5">₹5,000</p>
              </div>
              <div className="gsap-twin-tile p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-700">
                <p className="text-[11px] text-[#64748B]">Unallocated Cash</p>
                <p className="font-display font-bold text-base mt-0.5">₹7,000</p>
              </div>
            </div>
            <div className="pt-2 border-t border-[#E5EAE7] dark:border-slate-700 flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Existing Savings Reserve (Separate Stock)</span>
              <span className="font-bold text-[#172B25] dark:text-white">₹42,000</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div
            id="simulator"
            className="gsap-showcase-card rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 sm:p-8 space-y-3"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#167D5A]">
              <FlaskConical className="w-4 h-4" /> What-If Simulator
            </span>
            <h3 className="gsap-section-heading font-display font-bold text-2xl text-[#172B25] dark:text-white">
              Test life decisions before they hit your bank account.
            </h3>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
              Simulate a 20% salary dip, a ₹2,000 rent increase, or a ₹60,000 laptop purchase.
              Every figure is computed by deterministic JavaScript financial functions, then
              explained clearly by AI.
            </p>
          </div>

          <div
            id="documents"
            className="gsap-showcase-card rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6 sm:p-8 space-y-3"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#167D5A]">
              <FileSearch className="w-4 h-4" /> Document Intelligence
            </span>
            <h3 className="gsap-section-heading font-display font-bold text-2xl text-[#172B25] dark:text-white">
              Extract, deduplicate, and verify statements in one place.
            </h3>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed">
              Drop in CSV exports or PDF bank statements. FinMind AI categorizes line items,
              flags duplicate entries, and lets you confirm every row before importing.
            </p>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="relative z-10 py-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-xl mx-auto mb-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#167D5A]">
            How It Works
          </span>
          <h2 className="gsap-section-heading font-display font-bold text-3xl text-[#172B25] dark:text-white mt-2">
            Three steps to intelligent budgeting
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title: 'Capture or Import Statements',
              desc: 'Log daily expenses or upload CSV/PDF bank statements with automatic categorization and duplicate checks.',
            },
            {
              step: '02',
              title: 'Inspect Twin & Simulate Scenarios',
              desc: 'Verify your true cash-flow position in the Digital Twin and stress-test upcoming decisions in the What-If Simulator.',
            },
            {
              step: '03',
              title: 'Act on AI Insights & Forecasts',
              desc: 'Generate adaptive budgets, review 30-day expense forecasts, and export board-ready PDF/CSV reports.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="gsap-step-card rounded-2xl bg-white dark:bg-slate-900 border border-[#E5EAE7] dark:border-slate-800 p-6"
            >
              <span className="font-display font-extrabold text-2xl text-[#167D5A]/30">{item.step}</span>
              <h3 className="font-display font-bold text-base text-[#172B25] dark:text-white mt-2">
                {item.title}
              </h3>
              <p className="text-sm text-[#64748B] dark:text-slate-400 mt-2 leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#E5EAE7] dark:border-slate-800 bg-white dark:bg-slate-900 py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo size="sm" />
            <span className="text-xs text-[#64748B]">
              · Your Money. Your Decisions. Your AI.
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#167D5A]" />
              Deterministic Financial Calculations
            </span>
            <Link to="/login" className="gsap-nav-link hover:text-[#167D5A]">
              Sign In
            </Link>
            <Link to="/register" className="gsap-nav-link hover:text-[#167D5A]">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

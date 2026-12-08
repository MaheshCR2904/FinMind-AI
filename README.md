# FinMind AI — Intelligent Personal Budget Planner

> **Your Money. Your Decisions. Your AI.**

FinMind AI is a modern personal financial intelligence web application built with React, Vite, and Tailwind CSS. It combines deterministic JavaScript financial modeling with an explainable AI assistant experience, interactive simulations, bank statement parsing, and a clean SaaS dashboard architecture ready for future Flask + MongoDB + GenAI backend integration.

---

## Key Features & Screens

| Screen | Route | Capabilities |
| :--- | :--- | :--- |
| **Landing Page** | `/` | Editorial SaaS showcase with GSAP + `SplitType` hero reveal, `ScrollTrigger` section transitions, interactive feature cards, and 1-click demo launch. |
| **Authentication** | `/login`, `/register`, `/forgot-password` | Form validation, password visibility toggle, remember-me option, feedback banners, and instant 1-click demo login. |
| **Overview Dashboard** | `/dashboard` | Personalized greeting, 4 KPI cards (`₹30,000` Income, `₹18,000` Expenses, `₹12,000` Available Balance, `₹8,000` Savings Goal), Income vs. Expenses & Trend charts, Category Breakdown, Savings Progress, Upcoming Payments, and AI Insight card. |
| **Transactions** | `/dashboard/transactions` | Add, edit, delete, search, filter by type/category/date range, and export filtered ledger entries to CSV. |
| **AI Budget Studio** | `/dashboard/budget` | Generates an editable budget proposal from income, fixed/variable costs, savings goal, and priorities, with interactive sliders and Recommended vs. Actual charts. |
| **Financial Digital Twin** | `/dashboard/digital-twin` | Live cash-flow topology strictly separating **Existing Savings (`₹42,000`)**, **Monthly Savings Allocation (`₹5,000`)**, and **Unallocated Cash (`₹7,000`)** without double-counting, plus an editable financial profile. |
| **What-If Simulator** | `/dashboard/simulator` | Interactive sliders and presets (e.g., `-20%` salary, `+₹2,000` rent, `₹60,000` laptop purchase, `₹5,000/mo` savings), 12-month cumulative projection chart, saved scenario comparison, and AI explanation. |
| **AI Financial Assistant** | `/dashboard/assistant` | Multi-thread conversational chat UI with suggested prompts, copy response, Web Speech voice input/TTS playback, and a quick-access floating AI drawer across the dashboard. |
| **Expense Forecast** | `/dashboard/forecast` | Weighted moving-average next-month spending forecast with explicit `±7%` / `±10%` prediction ranges and category forecasts. |
| **Document Intelligence** | `/dashboard/documents` | Drag-and-drop CSV/PDF statement upload, category inference, duplicate warnings, AI document summary, and selective transaction import into the ledger. |
| **Financial Reports** | `/dashboard/reports` | Month-to-month category variance analysis, savings performance, AI financial summary, CSV export, and print-ready PDF download. |
| **Settings** | `/dashboard/settings` | Profile management, currency switcher (default `INR ₹`, plus `USD`, `EUR`, `GBP`), language, light/dark theme toggle, AI assistant & privacy toggles, password change, and logout. |

---

## Tech Stack

- **Core:** React 18, Vite 6, React Router 7
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`), Inter & Manrope typography, Light & Dark themes
- **Animations:** GSAP (`gsap`, `@gsap/react`, `ScrollTrigger`), `split-type` (`SplitType`), Framer Motion (`framer-motion`) — with `prefers-reduced-motion` support and React cleanup
- **Charts & Icons:** Recharts, Lucide React
- **HTTP Client:** Axios (pre-configured for backend REST integration)
- **Testing:** Vitest, React Testing Library, `@testing-library/jest-dom`, `jsdom`

---

## Project Structure

```text
src/
├── components/
│   ├── ai/            # AIChatWindow, AIMessageBubble
│   ├── common/        # AIInsightCard, BrandLogo, EmptyState, LoadingSkeleton, ThemeToggle
│   ├── dashboard/     # FinancialSummaryCard, IncomeExpenseChart, SavingsProgressCard, SpendingChart
│   ├── documents/     # DocumentPreview, DocumentUpload
│   ├── forecast/      # ForecastChart
│   ├── layout/        # DashboardLayout, Navbar, Sidebar
│   ├── reports/       # ReportCard
│   ├── simulator/     # ScenarioComparison, ScenarioSlider
│   ├── transactions/  # TransactionModal, TransactionTable
│   └── twin/          # FinancialDigitalTwin
├── context/           # AppContext (shared reactive state & theme/currency persistence)
├── data/              # mockData.js (July–December 2026 Indian sample ledger & presets)
├── pages/
│   ├── auth/          # LoginPage, RegisterPage, ForgotPasswordPage
│   ├── dashboard/     # All 10 dashboard screens
│   └── LandingPage.jsx
├── services/          # apiClient.js, financeService.js, aiService.js, documentService.js
├── tests/             # Vitest unit & integration test suites + jsdom setup
└── utils/             # financialCalculations.js, formatters.js, gsapAnimations.js
```

---

## Backend Integration Readiness

All data access and AI calls are decoupled from UI components inside `src/services/`:

- **`src/services/apiClient.js`**: Axios instance reading `import.meta.env.VITE_API_BASE_URL`.
  - When `VITE_API_BASE_URL` is **unset** (default prototype mode), services use realistic local sample data (`src/data/mockData.js`), `localStorage` persistence, and deterministic/simulated AI explanations.
  - When `VITE_API_BASE_URL` is **set** (e.g., `http://localhost:5000/api/v1` in `.env`), requests route to your Flask + MongoDB + LLM backend with JWT bearer authorization headers attached automatically.
- **Deterministic Math Guarantee:** All financial calculations (monthly summaries, budget allocations, Digital Twin cash flow, What-If simulations, and expense forecasts) are executed deterministically in `src/utils/financialCalculations.js`.

---

## Getting Started

### Prerequisites

- Node.js `18+` (verified on Node `26.3.0`)
- npm `9+`

### Installation & Local Development

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

Open **http://localhost:5173/** in your browser.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite development server with Hot Module Replacement. |
| `npm run build` | Builds the production bundle into `dist/`. |
| `npm run preview` | Serves the production build locally for previewing. |
| `npm test` | Runs all Vitest unit and screen integration tests once (`vitest run`). |
| `npm run test:watch` | Runs Vitest in interactive watch mode. |

---

## Automated Tests

The test suite in `src/tests/` covers:

- `financialCalculations.test.js` — Monthly summaries, 6-month trends, budget generation, Digital Twin conservation (no double-counting), What-If simulations, and forecast ranges.
- `formatters.test.js` — Multi-currency formatting (`INR`, `USD`, `EUR`), time-based greetings, and date formatting.
- `services.test.js` — CSV bank statement parsing, category inference, duplicate detection, and simulated AI replies.
- `gsapAnimations.test.js` — GSAP plugin registration, `prefers-reduced-motion` detection, `SplitType` cleanup/revert, and hover listener cleanup.
- `AppScreens.test.jsx` — Rendering and interactive flows across Landing, Login validation, Dashboard, Transactions modal, AI Budget Studio, Digital Twin, What-If Simulator, AI Assistant, Forecast, Documents, Reports, and Settings.

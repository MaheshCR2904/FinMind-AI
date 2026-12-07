export const DEFAULT_USER = {
  id: 'usr_mahesh_01',
  name: 'Mahesh',
  fullName: 'Mahesh Sharma',
  email: 'mahesh@finmind.ai',
  role: 'Product Analyst · Bengaluru',
  avatarInitials: 'MS',
  phone: '+91 98765 43210',
  joinedAt: '2026-06-15',
};

export const MONTHS_TIMELINE = [
  { key: '2026-07', label: 'Jul' },
  { key: '2026-08', label: 'Aug' },
  { key: '2026-09', label: 'Sep' },
  { key: '2026-10', label: 'Oct' },
  { key: '2026-11', label: 'Nov' },
  { key: '2026-12', label: 'Dec' },
];

export const INITIAL_TRANSACTIONS = [
  // ================= DECEMBER 2026 (Current Month) =================
  // Income = 30,000 | Expenses = 18,000 (Food 3000, Travel 2000, Shopping 4500, Education 3000, Rent 4000, Other 1500)
  {
    id: 'tx_dec_01',
    date: '2026-12-01',
    title: 'Monthly Salary Credit',
    category: 'Other',
    type: 'income',
    amount: 30000,
    paymentMethod: 'NEFT Bank Transfer',
    notes: 'December payroll deposit',
  },
  {
    id: 'tx_dec_02',
    date: '2026-12-02',
    title: 'Shared Apartment Rent',
    category: 'Rent',
    type: 'expense',
    amount: 4000,
    paymentMethod: 'UPI AutoPay',
    notes: 'Monthly flat share',
  },
  {
    id: 'tx_dec_03',
    date: '2026-12-03',
    title: 'Cloud & Data Science Course',
    category: 'Education',
    type: 'expense',
    amount: 3000,
    paymentMethod: 'Debit Card',
    notes: 'Annual certification module',
  },
  {
    id: 'tx_dec_04',
    date: '2026-12-04',
    title: 'Fresh Basket Groceries & Tiffin',
    category: 'Food',
    type: 'expense',
    amount: 1900,
    paymentMethod: 'UPI',
    notes: 'Weekly groceries and meal prep',
  },
  {
    id: 'tx_dec_05',
    date: '2026-12-05',
    title: 'Metro Card & Cab Commute',
    category: 'Travel',
    type: 'expense',
    amount: 2000,
    paymentMethod: 'UPI',
    notes: 'Namma Metro + office rides',
  },
  {
    id: 'tx_dec_06',
    date: '2026-12-06',
    title: 'Winter Apparel & Footwear',
    category: 'Shopping',
    type: 'expense',
    amount: 3200,
    paymentMethod: 'Credit Card',
    notes: 'Seasonal jacket & sneakers',
  },
  {
    id: 'tx_dec_07',
    date: '2026-12-06',
    title: 'Specialty Coffee & Dinner Out',
    category: 'Food',
    type: 'expense',
    amount: 1100,
    paymentMethod: 'UPI',
    notes: 'Weekend dining with friends',
  },
  {
    id: 'tx_dec_08',
    date: '2026-12-07',
    title: 'Wireless Accessories & Desk Lamp',
    category: 'Shopping',
    type: 'expense',
    amount: 1300,
    paymentMethod: 'UPI',
    notes: 'Home workspace upgrade',
  },
  {
    id: 'tx_dec_09',
    date: '2026-12-07',
    title: 'Mobile Recharge & Misc Utilities',
    category: 'Other',
    type: 'expense',
    amount: 1500,
    paymentMethod: 'UPI',
    notes: 'Fiber internet share & mobile plan',
  },

  // ================= NOVEMBER 2026 =================
  // Income = 30,000 | Expenses = 17,114 (Shopping = 3814 -> Dec 4500 is +18%!)
  { id: 'tx_nov_01', date: '2026-11-01', title: 'Monthly Salary Credit', category: 'Other', type: 'income', amount: 30000, paymentMethod: 'NEFT', notes: 'November payroll' },
  { id: 'tx_nov_02', date: '2026-11-02', title: 'Shared Apartment Rent', category: 'Rent', type: 'expense', amount: 4000, paymentMethod: 'UPI', notes: 'Flat share' },
  { id: 'tx_nov_03', date: '2026-11-05', title: 'Groceries & Meals', category: 'Food', type: 'expense', amount: 2800, paymentMethod: 'UPI', notes: 'Monthly food' },
  { id: 'tx_nov_04', date: '2026-11-10', title: 'Metro & Auto Rides', category: 'Travel', type: 'expense', amount: 1850, paymentMethod: 'UPI', notes: 'Commute' },
  { id: 'tx_nov_05', date: '2026-11-14', title: 'Festive Shopping & Gifts', category: 'Shopping', type: 'expense', amount: 3814, paymentMethod: 'Card', notes: 'Diwali shopping' },
  { id: 'tx_nov_06', date: '2026-11-19', title: 'Technical Books & Workshop', category: 'Education', type: 'expense', amount: 2450, paymentMethod: 'Card', notes: 'Learning resources' },
  { id: 'tx_nov_07', date: '2026-11-23', title: 'Internet & Mobile Bill', category: 'Bills', type: 'expense', amount: 1200, paymentMethod: 'UPI', notes: 'Monthly utilities' },
  { id: 'tx_nov_08', date: '2026-11-27', title: 'Pharmacy & Misc', category: 'Other', type: 'expense', amount: 1000, paymentMethod: 'UPI', notes: 'Routine supplies' },

  // ================= OCTOBER 2026 =================
  { id: 'tx_oct_01', date: '2026-10-01', title: 'Monthly Salary Credit', category: 'Other', type: 'income', amount: 29500, paymentMethod: 'NEFT', notes: 'October payroll' },
  { id: 'tx_oct_02', date: '2026-10-02', title: 'Shared Apartment Rent', category: 'Rent', type: 'expense', amount: 4000, paymentMethod: 'UPI', notes: 'Flat share' },
  { id: 'tx_oct_03', date: '2026-10-08', title: 'Monthly Groceries & Cafe', category: 'Food', type: 'expense', amount: 3100, paymentMethod: 'UPI', notes: 'Food expenses' },
  { id: 'tx_oct_04', date: '2026-10-12', title: 'Intercity Bus & Metro', category: 'Travel', type: 'expense', amount: 2300, paymentMethod: 'UPI', notes: 'Weekend trip + commute' },
  { id: 'tx_oct_05', date: '2026-10-18', title: 'Headphones & Casual Wear', category: 'Shopping', type: 'expense', amount: 3400, paymentMethod: 'Card', notes: 'Online sale' },
  { id: 'tx_oct_06', date: '2026-10-21', title: 'Online Bootcamp Renewal', category: 'Education', type: 'expense', amount: 2200, paymentMethod: 'Card', notes: 'Monthly subscription' },
  { id: 'tx_oct_07', date: '2026-10-25', title: 'Clinic Checkup', category: 'Healthcare', type: 'expense', amount: 900, paymentMethod: 'UPI', notes: 'Annual health check' },
  { id: 'tx_oct_08', date: '2026-10-28', title: 'Streaming & Misc', category: 'Entertainment', type: 'expense', amount: 800, paymentMethod: 'UPI', notes: 'OTT & cinema' },

  // ================= SEPTEMBER 2026 =================
  { id: 'tx_sep_01', date: '2026-09-01', title: 'Monthly Salary Credit', category: 'Other', type: 'income', amount: 29500, paymentMethod: 'NEFT', notes: 'September payroll' },
  { id: 'tx_sep_02', date: '2026-09-02', title: 'Shared Apartment Rent', category: 'Rent', type: 'expense', amount: 4000, paymentMethod: 'UPI', notes: 'Flat share' },
  { id: 'tx_sep_03', date: '2026-09-07', title: 'Groceries & Tiffin', category: 'Food', type: 'expense', amount: 2900, paymentMethod: 'UPI', notes: 'Monthly food' },
  { id: 'tx_sep_04', date: '2026-09-12', title: 'Metro Pass & Cabs', category: 'Travel', type: 'expense', amount: 1750, paymentMethod: 'UPI', notes: 'Daily travel' },
  { id: 'tx_sep_05', date: '2026-09-17', title: 'Home Kitchen Utensils', category: 'Shopping', type: 'expense', amount: 2600, paymentMethod: 'UPI', notes: 'Kitchen essentials' },
  { id: 'tx_sep_06', date: '2026-09-22', title: 'Certification Exam Fee', category: 'Education', type: 'expense', amount: 2500, paymentMethod: 'Card', notes: 'Exam voucher' },
  { id: 'tx_sep_07', date: '2026-09-26', title: 'Broadband & Electricity', category: 'Bills', type: 'expense', amount: 1350, paymentMethod: 'UPI', notes: 'Shared bills' },
  { id: 'tx_sep_08', date: '2026-09-29', title: 'Miscellaneous', category: 'Other', type: 'expense', amount: 900, paymentMethod: 'UPI', notes: 'Other expenses' },

  // ================= AUGUST 2026 =================
  { id: 'tx_aug_01', date: '2026-08-01', title: 'Monthly Salary Credit', category: 'Other', type: 'income', amount: 28000, paymentMethod: 'NEFT', notes: 'August payroll' },
  { id: 'tx_aug_02', date: '2026-08-02', title: 'Shared Apartment Rent', category: 'Rent', type: 'expense', amount: 4000, paymentMethod: 'UPI', notes: 'Flat share' },
  { id: 'tx_aug_03', date: '2026-08-06', title: 'Groceries & Dining', category: 'Food', type: 'expense', amount: 2750, paymentMethod: 'UPI', notes: 'Food' },
  { id: 'tx_aug_04', date: '2026-08-11', title: 'Commute & Fuel', category: 'Travel', type: 'expense', amount: 1900, paymentMethod: 'UPI', notes: 'Travel' },
  { id: 'tx_aug_05', date: '2026-08-15', title: 'Backpack & Office Shirts', category: 'Shopping', type: 'expense', amount: 2950, paymentMethod: 'Card', notes: 'Apparel' },
  { id: 'tx_aug_06', date: '2026-08-20', title: 'Python & Analytics Course', category: 'Education', type: 'expense', amount: 2100, paymentMethod: 'Card', notes: 'Course fee' },
  { id: 'tx_aug_07', date: '2026-08-25', title: 'Bills & Recharge', category: 'Bills', type: 'expense', amount: 1200, paymentMethod: 'UPI', notes: 'Utilities' },
  { id: 'tx_aug_08', date: '2026-08-28', title: 'Movie & Weekend Outing', category: 'Entertainment', type: 'expense', amount: 750, paymentMethod: 'UPI', notes: 'Entertainment' },

  // ================= JULY 2026 =================
  { id: 'tx_jul_01', date: '2026-07-01', title: 'Monthly Salary Credit', category: 'Other', type: 'income', amount: 28000, paymentMethod: 'NEFT', notes: 'July payroll' },
  { id: 'tx_jul_02', date: '2026-07-02', title: 'Shared Apartment Rent', category: 'Rent', type: 'expense', amount: 4000, paymentMethod: 'UPI', notes: 'Flat share' },
  { id: 'tx_jul_03', date: '2026-07-08', title: 'Monthly Groceries', category: 'Food', type: 'expense', amount: 2650, paymentMethod: 'UPI', notes: 'Groceries' },
  { id: 'tx_jul_04', date: '2026-07-13', title: 'Metro & Cabs', category: 'Travel', type: 'expense', amount: 1650, paymentMethod: 'UPI', notes: 'Travel' },
  { id: 'tx_jul_05', date: '2026-07-18', title: 'Running Shoes', category: 'Shopping', type: 'expense', amount: 2400, paymentMethod: 'Card', notes: 'Fitness gear' },
  { id: 'tx_jul_06', date: '2026-07-21', title: 'Online Library Membership', category: 'Education', type: 'expense', amount: 1800, paymentMethod: 'Card', notes: 'Annual learning' },
  { id: 'tx_jul_07', date: '2026-07-26', title: 'Utilities & Misc', category: 'Other', type: 'expense', amount: 1300, paymentMethod: 'UPI', notes: 'Household' },
];

export const UPCOMING_PAYMENTS = [
  { id: 'up_1', title: 'Apartment Rent (Jan)', dueDate: '2027-01-02', amount: 4000, category: 'Rent', autopay: true },
  { id: 'up_2', title: 'Fiber Broadband & Mobile', dueDate: '2026-12-15', amount: 1050, category: 'Bills', autopay: true },
  { id: 'up_3', title: 'SIP Mutual Fund Auto-Debit', dueDate: '2026-12-18', amount: 5000, category: 'Savings', autopay: true },
  { id: 'up_4', title: 'Cloud Course Installment', dueDate: '2026-12-22', amount: 1500, category: 'Education', autopay: false },
];

export const INITIAL_SAVINGS_GOAL = {
  monthlyTarget: 8000,
  monthlyAllocated: 5000,
  existingSavings: 42000,
  goalName: 'Emergency Reserve & Upskilling Fund',
  targetCorpus: 100000,
};

export const INITIAL_DIGITAL_TWIN_PROFILE = {
  monthlyIncome: 30000,
  essentialExpenses: 10000, // Rent 4000 + Food 3000 + Education 3000
  discretionaryExpenses: 6500, // Shopping 4500 + Travel 2000
  financialCommitments: 1500, // Other / utility commitments
  monthlySavingsAllocation: 5000,
  savingsGoalTarget: 8000,
  existingSavings: 42000,
};

export const INITIAL_SAVED_SCENARIOS = [
  {
    id: 'sc_1',
    name: 'Rent Hike (+₹2,000)',
    description: 'Evaluates impact if apartment rent increases from ₹4,000 to ₹6,000/month.',
    params: {
      monthlyIncome: 30000,
      rent: 6000,
      food: 3000,
      travel: 2000,
      shopping: 4500,
      additionalCommitments: 1500,
      otherExpenses: 3000,
      savingsTarget: 8000,
      majorPurchase: 0,
      majorPurchaseMonths: 12,
    },
    createdAt: '2026-12-04',
  },
  {
    id: 'sc_2',
    name: 'Laptop Purchase (₹60,000)',
    description: 'Amortized ₹60,000 workstation purchase over 12 months with trimmed shopping.',
    params: {
      monthlyIncome: 30000,
      rent: 4000,
      food: 3000,
      travel: 2000,
      shopping: 2500,
      additionalCommitments: 1500,
      otherExpenses: 3000,
      savingsTarget: 5000,
      majorPurchase: 60000,
      majorPurchaseMonths: 12,
    },
    createdAt: '2026-12-05',
  },
];

export const SAMPLE_DOCUMENTS = [
  {
    id: 'doc_hdfc_nov',
    fileName: 'HDFC_Statement_Nov2026.pdf',
    fileType: 'PDF',
    fileSize: '412 KB',
    uploadedAt: '2026-12-02 10:14',
    status: 'Processed',
    summary:
      'Detected 5 banking entries totaling ₹9,250 in debits. 1 duplicate match flagged against your November Shopping entry.',
    extractedTransactions: [
      {
        id: 'ext_1',
        date: '2026-12-08',
        title: 'BigBasket Superstore UPI',
        category: 'Food',
        type: 'expense',
        amount: 840,
        confidence: 0.96,
        selected: true,
        isDuplicate: false,
      },
      {
        id: 'ext_2',
        date: '2026-12-08',
        title: 'Namma Metro Topup',
        category: 'Travel',
        type: 'expense',
        amount: 500,
        confidence: 0.94,
        selected: true,
        isDuplicate: false,
      },
      {
        id: 'ext_3',
        date: '2026-12-06',
        title: 'Winter Apparel & Footwear',
        category: 'Shopping',
        type: 'expense',
        amount: 3200,
        confidence: 0.98,
        selected: false,
        isDuplicate: true,
        duplicateReason: 'Matches existing ₹3,200 Shopping transaction on 2026-12-06',
      },
      {
        id: 'ext_4',
        date: '2026-12-09',
        title: 'Apollo Pharmacy Wellness',
        category: 'Healthcare',
        type: 'expense',
        amount: 620,
        confidence: 0.92,
        selected: true,
        isDuplicate: false,
      },
      {
        id: 'ext_5',
        date: '2026-12-09',
        title: 'Freelance UI Audit Payout',
        category: 'Other',
        type: 'income',
        amount: 4500,
        confidence: 0.95,
        selected: true,
        isDuplicate: false,
      },
    ],
  },
];

export const INITIAL_AI_THREADS = [
  {
    id: 'thread_1',
    title: 'December Spend & Savings Review',
    updatedAt: 'Today, 09:30 AM',
    messages: [
      {
        id: 'msg_1',
        role: 'assistant',
        timestamp: '09:30 AM',
        content:
          'Hello Mahesh! Based on your verified December ledger (₹30,000 income and ₹18,000 expenses), you currently have ₹12,000 in available balance. Your Shopping spend rose 18% month-over-month to ₹4,500. Would you like a tailored plan to hit your ₹8,000 savings goal?',
      },
    ],
  },
];

export const INITIAL_SETTINGS = {
  currency: 'INR',
  language: 'English (India)',
  aiTone: 'Analytical & Concise',
  aiProactiveInsights: true,
  aiVoiceEnabled: true,
  emailAlerts: true,
  budgetThresholdAlert: 85,
  dataSharingAnalytics: false,
  twoFactorEnabled: true,
};

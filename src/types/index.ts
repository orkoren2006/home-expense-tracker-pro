export type Frequency = 'one_time' | 'monthly' | 'yearly' | 'weekly';
export type AmountType = 'fixed' | 'variable';
export type ExpenseType = 'mandatory' | 'optional' | 'luxury';
export type PaymentMethod = 'credit' | 'cash' | 'transfer' | 'check';
export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  household_id: string;
  name: string;
  type: CategoryType;
  icon?: string;
  color?: string;
}

export interface CreditCard {
  id: string;
  household_id: string;
  name: string;
  last_four_digits?: string;
  provider?: string;
}

export interface ExpenseRule {
  id: string;
  household_id: string;
  expense_name: string;
  amount?: number | null; // optional: match only this exact amount
  is_standing_order?: boolean; // הוראת קבע - independent of payment_method
  category_id?: string;
  frequency: Frequency;
  amount_type: AmountType;
  expense_type: ExpenseType;
  payment_method: PaymentMethod;
  credit_card_id?: string;
  notes?: string;
  created_at?: string;
}

export interface Expense {
  id: string;
  household_id: string;
  name: string;
  amount: number;
  date: string;
  billing_month?: string; // YYYY-MM format
  category_id?: string;
  frequency: Frequency;
  amount_type: AmountType;
  expense_type: ExpenseType;
  payment_method: PaymentMethod;
  credit_card_id?: string;
  notes?: string;
  import_batch_id?: string;
  created_by?: string;
  created_at?: string;
  is_standing_order?: boolean; // הוראת קבע - independent of payment_method
}

export interface DefaultExpenseSettings {
  id: string;
  household_id: string;
  category_id?: string;
  frequency: Frequency;
  amount_type: AmountType;
  expense_type: ExpenseType;
  payment_method: PaymentMethod;
  credit_card_id?: string;
}

export interface DefaultIncomeSettings {
  id: string;
  household_id: string;
  frequency: Frequency;
  amount_type: AmountType;
  payment_method: IncomePaymentMethod;
  source: IncomeSource;
}

export interface DisplaySettings {
  id: string;
  household_id: string;
  expense_columns: string[];
  income_columns: string[];
  expense_rules_columns: string[];
  income_rules_columns: string[];
}

// Available column options for expenses and incomes
export const EXPENSE_COLUMN_OPTIONS = [
  { key: 'name', label: 'שם', required: true },
  { key: 'amount', label: 'סכום', required: true },
  { key: 'date', label: 'תאריך' },
  { key: 'category', label: 'קטגוריה' },
  { key: 'credit_card', label: 'כרטיס אשראי' },
  { key: 'payment_method', label: 'אמצעי תשלום' },
  { key: 'frequency', label: 'תדירות' },
  { key: 'expense_type', label: 'סוג הוצאה' },
  { key: 'amount_type', label: 'סוג סכום' },
  { key: 'notes', label: 'הערות' },
] as const;

export const INCOME_COLUMN_OPTIONS = [
  { key: 'name', label: 'שם', required: true },
  { key: 'amount', label: 'סכום', required: true },
  { key: 'date', label: 'תאריך' },
  { key: 'source', label: 'מקור' },
  { key: 'payment_method', label: 'אמצעי תשלום' },
  { key: 'frequency', label: 'תדירות' },
  { key: 'amount_type', label: 'סוג סכום' },
  { key: 'notes', label: 'הערות' },
] as const;

export const EXPENSE_RULES_COLUMN_OPTIONS = [
  { key: 'expense_name', label: 'שם', required: true },
  { key: 'category', label: 'קטגוריה' },
  { key: 'frequency', label: 'תדירות' },
  { key: 'amount_type', label: 'סוג סכום' },
  { key: 'expense_type', label: 'סוג הוצאה' },
  { key: 'payment_method', label: 'אמצעי תשלום' },
  { key: 'credit_card', label: 'כרטיס אשראי' },
  { key: 'notes', label: 'הערות' },
  { key: 'created_at', label: 'תאריך יצירה' },
] as const;

export const INCOME_RULES_COLUMN_OPTIONS = [
  { key: 'income_name', label: 'שם', required: true },
  { key: 'source', label: 'מקור' },
  { key: 'frequency', label: 'תדירות' },
  { key: 'payment_method', label: 'אמצעי תשלום' },
  { key: 'amount_type', label: 'סוג סכום' },
  { key: 'created_at', label: 'תאריך יצירה' },
] as const;

export interface Household {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string;
  role: 'owner' | 'member';
  joined_at: string;
}

export interface ParsedExpense {
  name: string;
  amount: number;
  date: string;
  credit_card_last_four?: string;
  notes?: string;
  originalRow: Record<string, unknown>;
}

export interface ParsedIncome {
  name: string;
  amount: number;
  date: string;
  notes?: string;
  originalRow: Record<string, unknown>;
}

export interface ColumnMapping {
  name: string;
  amount: string;
  date: string;
  credit_card?: string;
  notes?: string;
}

export interface IncomeColumnMapping {
  name: string;
  amount: string;
  date: string;
  notes?: string;
}

export interface ClassificationOption {
  id: string;
  household_id: string;
  option_type: string;
  value: string;
  label: string;
}

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  one_time: 'חד פעמי',
  monthly: 'חודשי',
  yearly: 'שנתי',
  weekly: 'שבועי',
};

export const AMOUNT_TYPE_LABELS: Record<AmountType, string> = {
  fixed: 'קבוע',
  variable: 'משתנה',
};

export const EXPENSE_TYPE_LABELS: Record<ExpenseType, string> = {
  mandatory: 'הוצאת חובה',
  optional: 'אפשר לקצץ',
  luxury: 'מותרות',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  credit: 'אשראי',
  cash: 'מזומן',
  transfer: 'העברה בנקאית',
  check: 'צ\'ק',
};

// Income types
export type IncomePaymentMethod = 'salary' | 'transfer' | 'bit' | 'paybox' | 'check' | 'cash';
export type IncomeSource = 'work' | 'family_help' | 'loan' | 'savings' | 'rental' | 'investment' | 'other';

export interface Income {
  id: string;
  household_id: string;
  name: string;
  amount: number;
  date: string;
  billing_month?: string;
  frequency: Frequency;
  amount_type: AmountType;
  payment_method: IncomePaymentMethod;
  source: IncomeSource;
  notes?: string;
  import_batch_id?: string;
  created_at?: string;
}

export interface IncomeRule {
  id: string;
  household_id: string;
  income_name: string;
  amount?: number | null; // optional: match only this exact amount
  frequency: Frequency;
  amount_type: AmountType;
  payment_method: IncomePaymentMethod;
  source: IncomeSource;
  notes?: string;
  created_at?: string;
}

export const INCOME_PAYMENT_METHOD_LABELS: Record<IncomePaymentMethod, string> = {
  salary: 'משכורת',
  transfer: 'העברה בנקאית',
  bit: 'ביט',
  paybox: 'פייבוקס',
  check: 'צ\'ק',
  cash: 'מזומן',
};

export const INCOME_SOURCE_LABELS: Record<IncomeSource, string> = {
  work: 'עבודה',
  family_help: 'עזרה מבן משפחה',
  loan: 'הלוואה',
  savings: 'משיכה מחסכון',
  rental: 'שכירות',
  investment: 'השקעות',
  other: 'אחר',
};

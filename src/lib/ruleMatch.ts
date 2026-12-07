import type { ExpenseRule, IncomeRule } from '@/types';

// A rule may carry an optional amount (NULL = any amount). Among the rules that
// match by name, one whose amount equals the transaction's wins; otherwise the
// first name-only rule; otherwise none - when the only name matches are rules
// for other amounts, the transaction falls back to the defaults. Amounts
// compare by absolute value to the agora (rules are entered positive, refunds
// are stored negative). Same logic as expenses-app's src/rule-match.js.
const cents = (v: number | string) => Math.round(Math.abs(Number(v)) * 100);

export function pickRule<T extends { amount?: number | null }>(nameMatches: T[], amount?: number | string | null): T | undefined {
  if (amount !== null && amount !== undefined && amount !== '' && !Number.isNaN(Number(amount))) {
    const target = cents(amount);
    const exact = nameMatches.find((r) => r.amount !== null && r.amount !== undefined && cents(r.amount) === target);
    if (exact) return exact;
  }
  return nameMatches.find((r) => r.amount === null || r.amount === undefined);
}

export function findExpenseRule(rules: ExpenseRule[], name: string, amount?: number | string | null) {
  const n = name.trim().toLowerCase();
  return pickRule(rules.filter((r) => r.expense_name.toLowerCase() === n), amount);
}

export function findIncomeRule(rules: IncomeRule[], name: string, amount?: number | string | null) {
  const n = name.trim().toLowerCase();
  return pickRule(rules.filter((r) => r.income_name.toLowerCase() === n), amount);
}

export function formatRuleAmount(amount?: number | null) {
  return amount === null || amount === undefined ? '' : `₪${Number(amount).toLocaleString()}`;
}

// Rule form input -> stored amount: empty means "any amount" (NULL).
export function parseRuleAmount(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return null;
  return Math.abs(Number(value));
}

export function ruleSaveErrorMessage(error: { code?: string; message: string }) {
  return error.code === '23505' ? 'כבר קיים כלל עם אותו שם ואותו סכום' : `שגיאה בשמירת הכלל: ${error.message}`;
}

import { useEffect, useState, useMemo } from 'react';
import { StandingOrderBadge } from '@/components/StandingOrderBadge';
import { findExpenseRule } from '@/lib/ruleMatch';
import { Search, Filter, Edit2, Trash2, Download, CheckSquare, Square, X, ArrowUpDown, ArrowUp, ArrowDown, Plus, BookOpen } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Layout } from '@/components/Layout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useHousehold } from '@/hooks/useHousehold';
import { supabase } from '@/integrations/supabase/client';
import type { Expense, Frequency, AmountType, ExpenseType, PaymentMethod } from '@/types';
import {
  FREQUENCY_LABELS,
  AMOUNT_TYPE_LABELS,
  EXPENSE_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  EXPENSE_COLUMN_OPTIONS } from
'@/types';

export default function Expenses() {
  const { household, categories, creditCards, classificationOptions, expenseRules, displaySettings, refreshData } = useHousehold();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [originalExpense, setOriginalExpense] = useState<Expense | null>(null);
  const [showSaveRulePrompt, setShowSaveRulePrompt] = useState(false);
  const [pendingExpenseUpdate, setPendingExpenseUpdate] = useState<Expense | null>(null);

  // Filters - default to current month
  const [filterCategory, setFilterCategory] = useState('');
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [filterFrequency, setFilterFrequency] = useState('');
  const [filterAmountType, setFilterAmountType] = useState('');
  const [filterExpenseType, setFilterExpenseType] = useState('');
  const [filterPaymentMethod, setFilterPaymentMethod] = useState('');
  const [filterCreditCard, setFilterCreditCard] = useState('');
  const [filterStandingOrder, setFilterStandingOrder] = useState('');

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkFrequency, setBulkFrequency] = useState('');
  const [bulkAmountType, setBulkAmountType] = useState('');
  const [bulkExpenseType, setBulkExpenseType] = useState('');
  const [bulkPaymentMethod, setBulkPaymentMethod] = useState('');
  const [bulkCreditCardId, setBulkCreditCardId] = useState('');
  const [bulkBillingMonth, setBulkBillingMonth] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkStandingOrder, setBulkStandingOrder] = useState('');
  const [bulkName, setBulkName] = useState('');
  const [showBulkRulePrompt, setShowBulkRulePrompt] = useState(false);
  const [pendingBulkRuleNames, setPendingBulkRuleNames] = useState<string[]>([]);
  const [pendingBulkRuleUpdates, setPendingBulkRuleUpdates] = useState<Partial<Expense>>({});

  // Sorting - all columns are sortable
  type ExpenseSortField = 'name' | 'amount' | 'date' | 'category' | 'credit_card' | 'payment_method' | 'frequency' | 'expense_type' | 'amount_type' | 'notes';
  const [sortField, setSortField] = useState<ExpenseSortField>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Get visible columns from display settings or use defaults
  const visibleColumns = displaySettings?.expense_columns || ['name', 'amount', 'date', 'category', 'credit_card'];

  // Add expense form - two step flow
  const [addStep, setAddStep] = useState<'name' | 'details'>('name');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newExpenseName, setNewExpenseName] = useState('');
  const [newExpenseAmount, setNewExpenseAmount] = useState('');
  const [newExpenseDate, setNewExpenseDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newExpenseBillingMonth, setNewExpenseBillingMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [newExpenseCategoryId, setNewExpenseCategoryId] = useState('');
  const [newExpenseFrequency, setNewExpenseFrequency] = useState<Frequency>('one_time');
  const [newExpenseAmountType, setNewExpenseAmountType] = useState<AmountType>('variable');
  const [newExpenseExpenseType, setNewExpenseExpenseType] = useState<ExpenseType>('optional');
  const [newExpensePaymentMethod, setNewExpensePaymentMethod] = useState<PaymentMethod>('credit');
  const [newExpenseCreditCardId, setNewExpenseCreditCardId] = useState('');
  const [newExpenseNotes, setNewExpenseNotes] = useState('');
  const [newExpenseStandingOrder, setNewExpenseStandingOrder] = useState(false);

  // Build label maps including custom options
  const frequencyLabels = useMemo(() => {
    const map: Record<string, string> = { ...FREQUENCY_LABELS };
    classificationOptions.
    filter((o) => o.option_type === 'frequency').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const amountTypeLabels = useMemo(() => {
    const map: Record<string, string> = { ...AMOUNT_TYPE_LABELS };
    classificationOptions.
    filter((o) => o.option_type === 'amount_type').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const expenseTypeLabels = useMemo(() => {
    const map: Record<string, string> = { ...EXPENSE_TYPE_LABELS };
    classificationOptions.
    filter((o) => o.option_type === 'expense_type').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const paymentMethodLabels = useMemo(() => {
    const map: Record<string, string> = { ...PAYMENT_METHOD_LABELS };
    classificationOptions.
    filter((o) => o.option_type === 'payment_method').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const loadExpenses = async () => {
    if (!supabase || !household) return;

    setLoading(true);
    let allData: Expense[] = [];
    let from = 0;
    const pageSize = 1000;

    while (true) {
      let query = supabase.
      from('expenses').
      select('*').
      eq('household_id', household.id).
      order('date', { ascending: false }).
      range(from, from + pageSize - 1);

      if (filterMonth) {
        query = query.eq('billing_month', filterMonth);
      }

      const { data } = await query;
      if (!data || data.length === 0) break;
      allData = allData.concat(data as Expense[]);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    setExpenses(allData);
    setLoading(false);
  };

  useEffect(() => {
    loadExpenses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [household, filterMonth]);

  const filteredExpenses = useMemo(() => {
    const filtered = expenses.filter((expense) => {
      if (searchTerm && !expense.name.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }
      if (filterCategory) {
        if (filterCategory === '__none__' && expense.category_id) return false;
        if (filterCategory !== '__none__' && expense.category_id !== filterCategory) return false;
      }
      if (filterFrequency && expense.frequency !== filterFrequency) return false;
      if (filterAmountType && expense.amount_type !== filterAmountType) return false;
      if (filterExpenseType && expense.expense_type !== filterExpenseType) return false;
      if (filterPaymentMethod && expense.payment_method !== filterPaymentMethod) return false;
      if (filterStandingOrder && !!expense.is_standing_order !== (filterStandingOrder === 'yes')) return false;
      if (filterCreditCard) {
        if (filterCreditCard === '__none__' && expense.credit_card_id) return false;
        if (filterCreditCard !== '__none__' && expense.credit_card_id !== filterCreditCard) return false;
      }
      return true;
    });

    // Sort
    const result = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'name':
          cmp = a.name.localeCompare(b.name, 'he');
          break;
        case 'amount':
          cmp = Number(a.amount) - Number(b.amount);
          break;
        case 'date':
          cmp = a.date.localeCompare(b.date);
          break;
        case 'category':{
            const aCat = categories.find((c) => c.id === a.category_id)?.name || '';
            const bCat = categories.find((c) => c.id === b.category_id)?.name || '';
            cmp = aCat.localeCompare(bCat, 'he');
            break;
          }
        case 'credit_card':{
            const aCard = creditCards.find((c) => c.id === a.credit_card_id)?.name || '';
            const bCard = creditCards.find((c) => c.id === b.credit_card_id)?.name || '';
            cmp = aCard.localeCompare(bCard, 'he');
            break;
          }
        case 'payment_method':
          cmp = (paymentMethodLabels[a.payment_method] || a.payment_method).localeCompare(
            paymentMethodLabels[b.payment_method] || b.payment_method, 'he'
          );
          break;
        case 'frequency':
          cmp = (frequencyLabels[a.frequency] || a.frequency).localeCompare(
            frequencyLabels[b.frequency] || b.frequency, 'he'
          );
          break;
        case 'expense_type':
          cmp = (expenseTypeLabels[a.expense_type] || a.expense_type).localeCompare(
            expenseTypeLabels[b.expense_type] || b.expense_type, 'he'
          );
          break;
        case 'amount_type':
          cmp = (amountTypeLabels[a.amount_type] || a.amount_type).localeCompare(
            amountTypeLabels[b.amount_type] || b.amount_type, 'he'
          );
          break;
        case 'notes':
          cmp = (a.notes || '').localeCompare(b.notes || '', 'he');
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });

    return result;
  }, [expenses, searchTerm, filterCategory, filterFrequency, filterAmountType, filterExpenseType, filterPaymentMethod, filterCreditCard, filterStandingOrder, sortField, sortDirection, categories, creditCards, paymentMethodLabels, frequencyLabels, expenseTypeLabels, amountTypeLabels]);

  const handleSort = (field: ExpenseSortField) => {
    if (sortField === field) {
      setSortDirection((d) => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ field }: {field: ExpenseSortField;}) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    return sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  // Column label mapping
  const columnLabels: Record<string, string> = {
    name: 'שם',
    amount: 'סכום',
    date: 'תאריך',
    category: 'קטגוריה',
    credit_card: 'כרטיס אשראי',
    payment_method: 'אמצעי תשלום',
    frequency: 'תדירות',
    expense_type: 'סוג הוצאה',
    amount_type: 'סוג סכום',
    notes: 'הערות'
  };

  // Render cell content based on column key
  const renderCell = (expense: Expense, key: string) => {
    const category = categories.find((c) => c.id === expense.category_id);
    switch (key) {
      case 'name':
        return (
          <>
            <p data-ev-id="ev_70fa7dca00" className="font-medium text-foreground">{expense.name} {expense.is_standing_order && <StandingOrderBadge />}</p>
            {expense.notes && visibleColumns.includes('notes') === false &&
            <p data-ev-id="ev_2a454c5750" className="text-xs text-muted-foreground">{expense.notes}</p>
            }
            <p data-ev-id="ev_2a10ce47b1" className="text-sm text-muted-foreground md:hidden">
              {new Date(expense.date).toLocaleDateString('he-IL')}
            </p>
          </>);

      case 'amount':
        return (
          <span data-ev-id="ev_42ef7219dd" className={`font-semibold ${Number(expense.amount) < 0 ? 'text-green-600' : 'text-foreground'}`}>
            {Number(expense.amount) < 0 ? 'זיכוי ' : ''}₪{Math.abs(Number(expense.amount)).toLocaleString()}
          </span>);

      case 'date':
        return (
          <span data-ev-id="ev_91d9e66fb0" className="text-muted-foreground">
            {new Date(expense.date).toLocaleDateString('he-IL')}
          </span>);

      case 'category':
        return category ?
        <span data-ev-id="ev_5376a583aa" className="text-foreground bg-red-600/10 text-sm px-2 py-1">
            {category.name}
          </span> :

        <span data-ev-id="ev_ab7a01c934" className="text-muted-foreground text-sm">ללא</span>;

      case 'credit_card':{
          const card = creditCards.find((c) => c.id === expense.credit_card_id);
          return card ?
          <span data-ev-id="ev_0161ccd598" className="text-foreground text-sm">
            {card.name}{card.last_four_digits && ` (${card.last_four_digits})`}
          </span> :

          <span data-ev-id="ev_c52a79cde6" className="text-muted-foreground text-sm">-</span>;

        }
      case 'payment_method':
        return (
          <span data-ev-id="ev_d3e0e3aed5" className="text-foreground text-sm">
            {paymentMethodLabels[expense.payment_method] || expense.payment_method}
          </span>);

      case 'frequency':
        return (
          <span data-ev-id="ev_b95f4f461b" className="text-foreground text-sm">
            {frequencyLabels[expense.frequency] || expense.frequency}
          </span>);

      case 'expense_type':
        return (
          <span data-ev-id="ev_6b8c99dc8c" className="text-foreground text-sm">
            {expenseTypeLabels[expense.expense_type] || expense.expense_type}
          </span>);

      case 'amount_type':
        return (
          <span data-ev-id="ev_6d6b03dab4" className="text-foreground text-sm">
            {amountTypeLabels[expense.amount_type] || expense.amount_type}
          </span>);

      case 'notes':
        return (
          <span data-ev-id="ev_f678ff2952" className="text-muted-foreground text-sm">
            {expense.notes || '-'}
          </span>);

      default:
        return null;
    }
  };

  const totalAmount = filteredExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const selectedAmount = filteredExpenses.
  filter((e) => selectedIds.has(e.id)).
  reduce((sum, e) => sum + Number(e.amount), 0);
  const hasActiveFilters = filterCategory || filterFrequency || filterAmountType || filterExpenseType || filterPaymentMethod || filterCreditCard || filterStandingOrder || searchTerm;

  const clearFilters = () => {
    setFilterCategory('');
    setFilterFrequency('');
    setFilterAmountType('');
    setFilterExpenseType('');
    setFilterPaymentMethod('');
    setFilterCreditCard('');
    setFilterStandingOrder('');
    setSearchTerm('');
  };

  const resetAddForm = () => {
    setAddStep('name');
    setNewExpenseName('');
    setNewExpenseAmount('');
    setNewExpenseDate(new Date().toISOString().split('T')[0]);
    const now = new Date();
    setNewExpenseBillingMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    setNewExpenseCategoryId('');
    setNewExpenseFrequency('one_time');
    setNewExpenseAmountType('variable');
    setNewExpenseExpenseType('optional');
    setNewExpensePaymentMethod('credit');
    setNewExpenseCreditCardId('');
    setNewExpenseNotes('');
    setNewExpenseStandingOrder(false);
  };

  const proceedToDetails = () => {
    if (!newExpenseName.trim()) return;

    console.log('Looking for rule match:', newExpenseName.trim().toLowerCase());
    console.log('Available rules:', expenseRules.map((r) => r.expense_name));

    // Check if there's a matching rule
    const matchingRule = findExpenseRule(expenseRules, newExpenseName, newExpenseAmount);

    console.log('Matching rule found:', matchingRule);

    if (matchingRule) {
      // Pre-fill from rule
      setNewExpenseCategoryId(matchingRule.category_id || '');
      setNewExpenseFrequency(matchingRule.frequency);
      setNewExpenseAmountType(matchingRule.amount_type);
      setNewExpenseExpenseType(matchingRule.expense_type);
      setNewExpensePaymentMethod(matchingRule.payment_method);
      setNewExpenseNotes(matchingRule.notes || '');
      setNewExpenseStandingOrder(!!matchingRule.is_standing_order);
    }

    setAddStep('details');
  };

  const handleAddExpense = async () => {
    if (!supabase || !household || !newExpenseName.trim() || !newExpenseAmount) return;

    const amount = parseFloat(newExpenseAmount);
    if (isNaN(amount)) return;

    const { error } = await supabase.from('expenses').insert({
      household_id: household.id,
      name: newExpenseName.trim(),
      amount: amount,
      date: newExpenseDate,
      billing_month: newExpenseBillingMonth,
      category_id: newExpenseCategoryId || null,
      frequency: newExpenseFrequency,
      amount_type: newExpenseAmountType,
      expense_type: newExpenseExpenseType,
      payment_method: newExpensePaymentMethod,
      credit_card_id: newExpenseCreditCardId || null,
      notes: newExpenseNotes.trim() || null,
      is_standing_order: newExpenseStandingOrder
    });

    if (!error) {
      resetAddForm();
      setShowAddForm(false);
      await loadExpenses();
    }
  };

  const handleDelete = async (id: string) => {
    if (!supabase || !confirm('בטוח שברצונך למחוק הוצאה זו?')) return;

    await supabase.from('expenses').delete().eq('id', id);
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleUpdateExpense = async (updatedExpense: Expense) => {
    if (!supabase) return;

    // Check if rule-related fields changed
    const ruleFieldsChanged = originalExpense && (
    updatedExpense.category_id !== originalExpense.category_id ||
    updatedExpense.frequency !== originalExpense.frequency ||
    updatedExpense.amount_type !== originalExpense.amount_type ||
    !!updatedExpense.is_standing_order !== !!originalExpense.is_standing_order);


    if (ruleFieldsChanged) {
      // Save pending update and ask about rule
      setPendingExpenseUpdate(updatedExpense);
      setShowSaveRulePrompt(true);
      return;
    }

    await saveExpenseToDb(updatedExpense);
  };

  const saveExpenseToDb = async (updatedExpense: Expense) => {
    if (!supabase) return;

    const { error } = await supabase.
    from('expenses').
    update({
      name: updatedExpense.name,
      amount: updatedExpense.amount,
      date: updatedExpense.date,
      billing_month: updatedExpense.billing_month,
      category_id: updatedExpense.category_id || null,
      frequency: updatedExpense.frequency,
      amount_type: updatedExpense.amount_type,
      expense_type: updatedExpense.expense_type,
      payment_method: updatedExpense.payment_method,
      credit_card_id: updatedExpense.credit_card_id || null,
      notes: updatedExpense.notes,
      is_standing_order: !!updatedExpense.is_standing_order
    }).
    eq('id', updatedExpense.id);

    if (!error) {
      setExpenses((prev) =>
      prev.map((e) => e.id === updatedExpense.id ? updatedExpense : e)
      );
      setEditingExpense(null);
      setOriginalExpense(null);
    }
  };

  const handleSaveWithRule = async () => {
    if (!supabase || !household || !pendingExpenseUpdate) return;

    // Check if rule exists
    // Updates the rule this expense actually matches (an amount-specific one if
    // there is one); a new rule is created name-only.
    const existingRule = findExpenseRule(expenseRules, pendingExpenseUpdate.name, pendingExpenseUpdate.amount);

    if (existingRule) {
      // Update existing rule
      await supabase.
      from('expense_rules').
      update({
        category_id: pendingExpenseUpdate.category_id || null,
        frequency: pendingExpenseUpdate.frequency,
        amount_type: pendingExpenseUpdate.amount_type,
        expense_type: pendingExpenseUpdate.expense_type,
        payment_method: pendingExpenseUpdate.payment_method,
        credit_card_id: pendingExpenseUpdate.credit_card_id || null,
        notes: pendingExpenseUpdate.notes,
        is_standing_order: !!pendingExpenseUpdate.is_standing_order
      }).
      eq('id', existingRule.id);
    } else {
      // Create new rule
      await supabase.from('expense_rules').insert({
        household_id: household.id,
        expense_name: pendingExpenseUpdate.name.trim(),
        category_id: pendingExpenseUpdate.category_id || null,
        frequency: pendingExpenseUpdate.frequency,
        amount_type: pendingExpenseUpdate.amount_type,
        expense_type: pendingExpenseUpdate.expense_type,
        payment_method: pendingExpenseUpdate.payment_method,
        credit_card_id: pendingExpenseUpdate.credit_card_id || null,
        notes: pendingExpenseUpdate.notes,
        is_standing_order: !!pendingExpenseUpdate.is_standing_order
      });
    }

    // Save expense and refresh
    await saveExpenseToDb(pendingExpenseUpdate);
    setShowSaveRulePrompt(false);
    setPendingExpenseUpdate(null);
    refreshData();
  };

  const handleSaveWithoutRule = async () => {
    if (pendingExpenseUpdate) {
      await saveExpenseToDb(pendingExpenseUpdate);
    }
    setShowSaveRulePrompt(false);
    setPendingExpenseUpdate(null);
  };

  const startEditingExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setOriginalExpense({ ...expense });
  };

  // Bulk operations
  const toggleSelectAll = () => {
    if (selectedIds.size === filteredExpenses.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredExpenses.map((e) => e.id)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkUpdate = async () => {
    if (!supabase || selectedIds.size === 0) return;

    setLoading(true);
    const updates: Partial<Expense> = {};
    if (bulkName) updates.name = bulkName;
    if (bulkCategoryId) updates.category_id = bulkCategoryId === '__none__' ? null : bulkCategoryId;
    if (bulkFrequency) updates.frequency = bulkFrequency as Frequency;
    if (bulkAmountType) updates.amount_type = bulkAmountType as AmountType;
    if (bulkExpenseType) updates.expense_type = bulkExpenseType as ExpenseType;
    if (bulkPaymentMethod) updates.payment_method = bulkPaymentMethod as PaymentMethod;
    if (bulkCreditCardId) updates.credit_card_id = bulkCreditCardId === '__none__' ? null : bulkCreditCardId;
    if (bulkBillingMonth) updates.billing_month = bulkBillingMonth;
    if (bulkNotes) updates.notes = bulkNotes === '__clear__' ? null : bulkNotes;
    if (bulkStandingOrder) updates.is_standing_order = bulkStandingOrder === 'yes';

    if (Object.keys(updates).length === 0) {
      alert('בחר לפחות שדה אחד לעדכון');
      setLoading(false);
      return;
    }

    // Check if rule-related fields changed
    const ruleFieldsChanged = bulkCategoryId || bulkFrequency || bulkAmountType || bulkStandingOrder;

    const idsArray = Array.from(selectedIds);
    const { error } = await supabase
      .from('expenses')
      .update(updates)
      .in('id', idsArray);

    if (!error) {
      // If rule fields changed, ask about saving rules
      if (ruleFieldsChanged) {
        // Get unique expense names from selected expenses
        const selectedExpenses = expenses.filter((e) => selectedIds.has(e.id));
        const uniqueNames = [...new Set(selectedExpenses.map((e) => e.name.trim()))];

        setPendingBulkRuleNames(uniqueNames);
        setPendingBulkRuleUpdates(updates);
        setShowBulkRulePrompt(true);
      }

      await loadExpenses();
      setSelectedIds(new Set());
      setShowBulkEdit(false);
      setBulkCategoryId('');
      setBulkFrequency('');
      setBulkAmountType('');
      setBulkExpenseType('');
      setBulkPaymentMethod('');
      setBulkCreditCardId('');
      setBulkBillingMonth('');
      setBulkNotes('');
      setBulkStandingOrder('');
      setBulkName('');
    }
    setLoading(false);
  };

  const handleBulkSaveRules = async () => {
    if (!supabase || !household || pendingBulkRuleNames.length === 0) return;

    for (const name of pendingBulkRuleNames) {
      const existingRule = findExpenseRule(expenseRules, name, null);

      const ruleData: Record<string, unknown> = {};
      if (pendingBulkRuleUpdates.category_id !== undefined) ruleData.category_id = pendingBulkRuleUpdates.category_id;
      if (pendingBulkRuleUpdates.frequency) ruleData.frequency = pendingBulkRuleUpdates.frequency;
      if (pendingBulkRuleUpdates.amount_type) ruleData.amount_type = pendingBulkRuleUpdates.amount_type;
      if (pendingBulkRuleUpdates.expense_type) ruleData.expense_type = pendingBulkRuleUpdates.expense_type;
      if (pendingBulkRuleUpdates.payment_method) ruleData.payment_method = pendingBulkRuleUpdates.payment_method;
      if (pendingBulkRuleUpdates.credit_card_id !== undefined) ruleData.credit_card_id = pendingBulkRuleUpdates.credit_card_id;
      if (pendingBulkRuleUpdates.is_standing_order !== undefined) ruleData.is_standing_order = pendingBulkRuleUpdates.is_standing_order;

      if (existingRule) {
        await supabase.
        from('expense_rules').
        update(ruleData).
        eq('id', existingRule.id);
      } else {
        await supabase.from('expense_rules').insert({
          household_id: household.id,
          expense_name: name,
          category_id: pendingBulkRuleUpdates.category_id || null,
          frequency: pendingBulkRuleUpdates.frequency || 'one_time',
          amount_type: pendingBulkRuleUpdates.amount_type || 'variable',
          expense_type: pendingBulkRuleUpdates.expense_type || 'optional',
          payment_method: pendingBulkRuleUpdates.payment_method || 'credit',
          credit_card_id: pendingBulkRuleUpdates.credit_card_id || null,
          is_standing_order: !!pendingBulkRuleUpdates.is_standing_order
        });
      }
    }

    setShowBulkRulePrompt(false);
    setPendingBulkRuleNames([]);
    setPendingBulkRuleUpdates({});
    refreshData();
  };

  const handleBulkSkipRules = () => {
    setShowBulkRulePrompt(false);
    setPendingBulkRuleNames([]);
    setPendingBulkRuleUpdates({});
  };

  const handleBulkDelete = async () => {
    if (!supabase || selectedIds.size === 0) return;
    if (!confirm(`בטוח שברצונך למחוק ${selectedIds.size} הוצאות?`)) return;

    setLoading(true);
    await supabase.from('expenses').delete().in('id', Array.from(selectedIds));
    await loadExpenses();
    setSelectedIds(new Set());
    setLoading(false);
  };

  // Export to Excel
  const handleExport = () => {
    try {
      const dataToExport = filteredExpenses.length > 0 ? filteredExpenses : expenses;
      console.log('Exporting expenses:', dataToExport.length);

      if (dataToExport.length === 0) {
        alert('אין נתונים לייצוא');
        return;
      }

      const exportData = dataToExport.map((expense) => {
        const category = categories.find((c) => c.id === expense.category_id);
        return {
          'שם': expense.name,
          'סכום': expense.amount,
          'תאריך': expense.date,
          'קטגוריה': category?.name || '',
          'תדירות': frequencyLabels[expense.frequency] || expense.frequency,
          'סוג סכום': amountTypeLabels[expense.amount_type] || expense.amount_type,
          'סוג הוצאה': expenseTypeLabels[expense.expense_type] || expense.expense_type,
          'אמצעי תשלום': paymentMethodLabels[expense.payment_method] || expense.payment_method,
          'הערות': expense.notes || ''
        };
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'הוצאות');

      // Use Blob for sandbox compatibility
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'expenses_export.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      console.log('Export completed');
    } catch (err) {
      console.error('Export error:', err);
      alert('שגיאה בייצוא');
    }
  };

  // Generate month options for filter
  const monthOptions = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
    monthOptions.push({ value, label });
  }

  const expenseCategories = categories.filter((c) => c.type === 'expense');

  return (
    <Layout>
      <div data-ev-id="ev_0dd377ee79" className="md:mr-52 flex flex-col gap-6 pb-24 md:pb-6">
        {/* Header */}
        <div data-ev-id="ev_bfd95ab61e" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div data-ev-id="ev_f1749d2325">
            <h2 data-ev-id="ev_311855b28c" className="text-2xl font-bold text-foreground">רשימת הוצאות</h2>
            <p data-ev-id="ev_88e2756b85" className="text-muted-foreground">
              סה"כ: ₪{totalAmount.toLocaleString()} ({filteredExpenses.length} הוצאות)
              {selectedIds.size > 0 &&
              <span data-ev-id="ev_dffb4dfa49" className={`mr-2 font-medium ${selectedAmount >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                  | נבחר: {selectedAmount < 0 ? 'זיכוי ' : ''}₪{Math.abs(selectedAmount).toLocaleString()} ({selectedIds.size})
                </span>
              }
            </p>
          </div>
          <div data-ev-id="ev_b448e6fe22" className="flex gap-2">
            <Button onClick={() => setShowAddForm(true)}>
              <Plus className="w-4 h-4" />
              הוצאה חדשה
            </Button>
            <Button variant="outline" onClick={handleExport}>
              <Download className="w-4 h-4" />
              ייצוא
            </Button>
          </div>
        </div>

        {/* Add expense form - Step 1: Name */}
        {showAddForm && addStep === 'name' &&
        <Card>
            <div data-ev-id="ev_0cdc3dfb17" className="flex items-center justify-between mb-4">
              <h3 data-ev-id="ev_1eeaa76034" className="text-lg font-semibold text-foreground">הוספת הוצאה חדשה</h3>
              <button data-ev-id="ev_b2f245145b" onClick={() => {resetAddForm();setShowAddForm(false);}} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p data-ev-id="ev_d608798735" className="text-muted-foreground mb-4">
              הזן את שם ההוצאה. אם קיים כלל מתאים, הסיווגים יוזנו אוטומטית.
            </p>
            <div data-ev-id="ev_f7cd864579" className="max-w-md">
              <Input
              label="שם ההוצאה *"
              placeholder="לדוגמה: סופר, חשמל, ביטוח..."
              value={newExpenseName}
              onChange={(e) => setNewExpenseName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && proceedToDetails()} />
            </div>
            <div data-ev-id="ev_4b98fe4085" className="flex gap-3 mt-4">
              <Button onClick={proceedToDetails} disabled={!newExpenseName.trim()}>
                המשך
              </Button>
              <Button variant="outline" onClick={() => {resetAddForm();setShowAddForm(false);}}>
                ביטול
              </Button>
            </div>
          </Card>
        }

        {/* Add expense form - Step 2: Details */}
        {showAddForm && addStep === 'details' &&
        <Card>
            <div data-ev-id="ev_fe0ab94ba5" className="flex items-center justify-between mb-4">
              <div data-ev-id="ev_4889dd11c8">
                <h3 data-ev-id="ev_6195c3c0f1" className="text-lg font-semibold text-foreground">פרטי ההוצאה</h3>
                <p data-ev-id="ev_cf2ac777b6" className="text-muted-foreground text-sm">{newExpenseName}</p>
              </div>
              <button data-ev-id="ev_47716927d0" onClick={() => {resetAddForm();setShowAddForm(false);}} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            {findExpenseRule(expenseRules, newExpenseName, newExpenseAmount) &&
          <div data-ev-id="ev_1d636e51a1" className="bg-green-500/10 text-green-700 dark:text-green-400 rounded-lg p-3 mb-4 text-sm">
                ✓ נמצא כלל מתאים - הסיווגים הוזנו אוטומטית
              </div>
          }
            <div data-ev-id="ev_f9121ab88b" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input
              label="סכום * (מינוס = זיכוי)"
              type="number"
              step="0.01"
              placeholder="100.00"
              value={newExpenseAmount}
              onChange={(e) => setNewExpenseAmount(e.target.value)} />
              <Input
              label="תאריך"
              type="date"
              value={newExpenseDate}
              onChange={(e) => setNewExpenseDate(e.target.value)} />
              <Select
              label="חודש חיוב *"
              value={newExpenseBillingMonth}
              onChange={(e) => setNewExpenseBillingMonth(e.target.value)}
              options={monthOptions} />
              <Select
              label="קטגוריה"
              value={newExpenseCategoryId}
              onChange={(e) => setNewExpenseCategoryId(e.target.value)}
              options={[
              { value: '', label: 'בחר קטגוריה...' },
              ...expenseCategories.map((c) => ({ value: c.id, label: c.name }))]
              } />
              <Select
              label="תדירות"
              value={newExpenseFrequency}
              onChange={(e) => setNewExpenseFrequency(e.target.value as Frequency)}
              options={Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="סוג סכום"
              value={newExpenseAmountType}
              onChange={(e) => setNewExpenseAmountType(e.target.value as AmountType)}
              options={Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="סוג הוצאה"
              value={newExpenseExpenseType}
              onChange={(e) => setNewExpenseExpenseType(e.target.value as ExpenseType)}
              options={Object.entries(expenseTypeLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="אמצעי תשלום"
              value={newExpensePaymentMethod}
              onChange={(e) => setNewExpensePaymentMethod(e.target.value as PaymentMethod)}
              options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))} />
              {newExpensePaymentMethod === 'credit' && creditCards.length > 0 &&
            <Select
              label="כרטיס אשראי"
              value={newExpenseCreditCardId}
              onChange={(e) => setNewExpenseCreditCardId(e.target.value)}
              options={[
              { value: '', label: 'בחר כרטיס...' },
              ...creditCards.map((c) => ({
                value: c.id,
                label: c.name + (c.last_four_digits ? ` (${c.last_four_digits})` : '')
              }))]
              } />
            }
              <Input
              label="הערות"
              placeholder="הערה או תיאור קצר"
              value={newExpenseNotes}
              onChange={(e) => setNewExpenseNotes(e.target.value)} />

              <Select
              label="הוראת קבע"
              value={newExpenseStandingOrder ? 'yes' : 'no'}
              onChange={(e) => setNewExpenseStandingOrder(e.target.value === 'yes')}
              options={[{ value: 'no', label: 'לא' }, { value: 'yes', label: 'כן' }]} />
            </div>
            <div data-ev-id="ev_b867237c23" className="flex gap-3 mt-4">
              <Button onClick={handleAddExpense} disabled={!newExpenseAmount}>
                שמור הוצאה
              </Button>
              <Button variant="outline" onClick={() => setAddStep('name')}>
                חזור
              </Button>
              <Button variant="outline" onClick={() => {resetAddForm();setShowAddForm(false);}}>
                ביטול
              </Button>
            </div>
          </Card>
        }

        {/* Search and filters */}
        <Card className="p-4">
          <div data-ev-id="ev_6519fc6f36" className="flex flex-col gap-4">
            <div data-ev-id="ev_39ace76a69" className="flex gap-3">
              <div data-ev-id="ev_17efd7bde0" className="flex-1 relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input data-ev-id="ev_84bd37f2f5"
                type="text"
                placeholder="חיפוש הוצאה..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-10 pl-4 py-2 rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary" />

              </div>
              <Button
                variant={showFilters ? 'primary' : 'outline'}
                onClick={() => setShowFilters(!showFilters)}>

                <Filter className="w-4 h-4" />
                סינון
              </Button>
              {hasActiveFilters &&
              <Button variant="outline" onClick={clearFilters}>
                  <X className="w-4 h-4" />
                  נקה
                </Button>
              }
            </div>

            {showFilters &&
            <div data-ev-id="ev_94c457395b" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
                <Select
                label="חודש"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                options={[{ value: '', label: 'כל הזמנים' }, ...monthOptions]} />

                <Select
                label="קטגוריה"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                { value: '__none__', label: 'ללא קטגוריה' },
                ...expenseCategories.map((c) => ({ value: c.id, label: c.name }))]
                } />

                <Select
                label="תדירות"
                value={filterFrequency}
                onChange={(e) => setFilterFrequency(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))]
                } />

                <Select
                label="סוג סכום"
                value={filterAmountType}
                onChange={(e) => setFilterAmountType(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))]
                } />

                <Select
                label="סוג הוצאה"
                value={filterExpenseType}
                onChange={(e) => setFilterExpenseType(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(expenseTypeLabels).map(([value, label]) => ({ value, label }))]
                } />

                <Select
                label="אמצעי תשלום"
                value={filterPaymentMethod}
                onChange={(e) => setFilterPaymentMethod(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))]
                } />

                <Select
                label="הוראת קבע"
                value={filterStandingOrder}
                onChange={(e) => setFilterStandingOrder(e.target.value)}
                options={[{ value: '', label: 'הכל' }, { value: 'yes', label: 'רק הוראות קבע' }, { value: 'no', label: 'בלי הוראות קבע' }]} />

                <Select
                label="כרטיס אשראי"
                value={filterCreditCard}
                onChange={(e) => setFilterCreditCard(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                { value: '__none__', label: 'ללא כרטיס' },
                ...creditCards.map((c) => ({ value: c.id, label: c.name + (c.last_four_digits ? ` (${c.last_four_digits})` : '') }))]
                } />

              </div>
            }
          </div>
        </Card>

        {/* Bulk actions */}
        {selectedIds.size > 0 &&
        <Card className="bg-primary/5 border-primary">
            <div data-ev-id="ev_c4f4af5d81" className="flex flex-col gap-4">
              <div data-ev-id="ev_54917c7038" className="flex items-center justify-between">
                <span data-ev-id="ev_0e73be6585" className="font-medium text-foreground">
                  נבחרו {selectedIds.size} הוצאות
                </span>
                <div data-ev-id="ev_280f91a1e1" className="flex gap-2">
                  <Button variant="outline" onClick={() => setShowBulkEdit(!showBulkEdit)}>
                    <Edit2 className="w-4 h-4" />
                    עריכה מרובה
                  </Button>
                  <Button variant="outline" onClick={handleBulkDelete} className="text-red-600 hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                    מחיקה
                  </Button>
                  <Button variant="outline" onClick={() => setSelectedIds(new Set())}>
                    ביטול
                  </Button>
                </div>
              </div>

              {showBulkEdit &&
            <div data-ev-id="ev_0430860d0f" className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-4 border-t border-border">
                  <Input
                label="שם"
                placeholder="שם חדש לכל הנבחרים"
                value={bulkName}
                onChange={(e) => setBulkName(e.target.value)} />

                  <Select
                label="קטגוריה"
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                { value: '__none__', label: 'הסר קטגוריה' },
                ...expenseCategories.map((c) => ({ value: c.id, label: c.name }))]
                } />

                  <Select
                label="תדירות"
                value={bulkFrequency}
                onChange={(e) => setBulkFrequency(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))]
                } />

                  <Select
                label="סוג סכום"
                value={bulkAmountType}
                onChange={(e) => setBulkAmountType(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))]
                } />

                  <Select
                label="סוג הוצאה"
                value={bulkExpenseType}
                onChange={(e) => setBulkExpenseType(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(expenseTypeLabels).map(([value, label]) => ({ value, label }))]
                } />

                  <Select
                label="אמצעי תשלום"
                value={bulkPaymentMethod}
                onChange={(e) => setBulkPaymentMethod(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))]
                } />

                  {creditCards.length > 0 &&
              <Select
                label="כרטיס אשראי"
                value={bulkCreditCardId}
                onChange={(e) => setBulkCreditCardId(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                { value: '__none__', label: 'הסר כרטיס' },
                ...creditCards.map((c) => ({ value: c.id, label: `${c.name}${c.last_four_digits ? ` (${c.last_four_digits})` : ''}` }))]
                } />
              }

                  <Input
                label="חודש חיוב (YYYY-MM)"
                placeholder="לדוגמא: 2025-07"
                value={bulkBillingMonth}
                onChange={(e) => setBulkBillingMonth(e.target.value)} />

                  <Input
                label="הערות"
                placeholder="הערה חדשה לכל הנבחרים"
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)} />

                  <Select
                label="הוראת קבע"
                value={bulkStandingOrder}
                onChange={(e) => setBulkStandingOrder(e.target.value)}
                options={[{ value: '', label: 'ללא שינוי' }, { value: 'yes', label: 'כן' }, { value: 'no', label: 'לא' }]} />

                  <div data-ev-id="ev_202a54d725" className="md:col-span-5 flex justify-end">
                    <Button onClick={handleBulkUpdate} disabled={loading}>
                      עדכן {selectedIds.size} הוצאות
                    </Button>
                  </div>
                </div>
            }
            </div>
          </Card>
        }

        {/* Expenses list */}
        {loading ?
        <Card className="text-center py-8">
            <div data-ev-id="ev_9563f7e1b5" className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          </Card> :
        filteredExpenses.length === 0 ?
        <Card className="text-center py-8">
            <p data-ev-id="ev_7a0db9f06a" className="text-muted-foreground">אין הוצאות להצגה</p>
          </Card> :

        <Card variant="outlined" className="p-0 overflow-hidden">
            <div data-ev-id="ev_41565faba6" className="overflow-x-auto">
              <table data-ev-id="ev_51dc7beda9" className="w-full">
                <thead data-ev-id="ev_86112514c1" className="bg-muted">
                  <tr data-ev-id="ev_dbd9b786af">
                    <th data-ev-id="ev_7a687cbdb8" className="p-3 w-10">
                      <button data-ev-id="ev_bb8e1eeeea" onClick={toggleSelectAll} className="p-1">
                        {selectedIds.size === filteredExpenses.length && filteredExpenses.length > 0 ?
                      <CheckSquare className="w-5 h-5 text-primary" /> :

                      <Square className="w-5 h-5 text-muted-foreground" />
                      }
                      </button>
                    </th>
                    {visibleColumns.map((col, idx) =>
                  <th data-ev-id="ev_99d7f6c217"
                  key={col}
                  className={`text-right p-3 text-sm font-medium text-muted-foreground ${
                  idx >= 2 ? 'hidden md:table-cell' : ''}`
                  }>

                        <button data-ev-id="ev_6a72a7a907"
                    onClick={() => handleSort(col as ExpenseSortField)}
                    className="flex items-center gap-1 hover:text-foreground">

                          {columnLabels[col]} <SortIcon field={col as ExpenseSortField} />
                        </button>
                      </th>
                  )}
                    <th data-ev-id="ev_0511020def" className="p-3"></th>
                  </tr>
                </thead>
                <tbody data-ev-id="ev_e20306a798" className="divide-y divide-border">
                  {filteredExpenses.map((expense) => {
                  const isSelected = selectedIds.has(expense.id);
                  return (
                    <tr data-ev-id="ev_50f0dffc2f" key={expense.id} className={`hover:bg-muted/50 ${isSelected ? 'bg-primary/5' : ''}`}>
                        <td data-ev-id="ev_4ef2a8400d" className="p-3">
                          <button data-ev-id="ev_c45609d61b" onClick={() => toggleSelect(expense.id)} className="p-1">
                            {isSelected ?
                          <CheckSquare className="w-5 h-5 text-primary" /> :

                          <Square className="w-5 h-5 text-muted-foreground" />
                          }
                          </button>
                        </td>
                        {visibleColumns.map((col, idx) =>
                      <td data-ev-id="ev_80b493bd6c"
                      key={col}
                      className={`p-3 ${
                      idx >= 2 ? 'hidden md:table-cell' : ''}`
                      }>

                            {renderCell(expense, col)}
                          </td>
                      )}
                        <td data-ev-id="ev_4c5d322ae0" className="p-3">
                          <div data-ev-id="ev_ed1c936f02" className="flex gap-2 justify-end">
                            <button data-ev-id="ev_caf622507e"
                          onClick={() => startEditingExpense(expense)}
                          className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">

                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button data-ev-id="ev_78a66e0ca1"
                          onClick={() => handleDelete(expense.id)}
                          className="p-2 hover:bg-red-50 rounded-lg text-muted-foreground hover:text-red-600">

                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>);

                })}
                </tbody>
              </table>
            </div>
          </Card>
        }

        {/* Edit modal */}
        {editingExpense &&
        <div data-ev-id="ev_1543ea6a6a" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" onClick={() => setEditingExpense(null)}>
            <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <h3 data-ev-id="ev_9a2ab19cca" className="text-lg font-bold text-foreground mb-4">עריכת הוצאה</h3>
              <div data-ev-id="ev_cb89f81d80" className="flex flex-col gap-4">
                <Input
                label="שם הוצאה"
                value={editingExpense.name}
                onChange={(e) => setEditingExpense({ ...editingExpense, name: e.target.value })} />

                <Input
                label="סכום"
                type="number"
                value={editingExpense.amount}
                onChange={(e) => setEditingExpense({ ...editingExpense, amount: parseFloat(e.target.value) })} />

                <Input
                label="תאריך"
                type="date"
                value={editingExpense.date}
                onChange={(e) => setEditingExpense({ ...editingExpense, date: e.target.value })} />

                <Input
                label="חודש חיוב (YYYY-MM)"
                placeholder="לדוגמא: 2025-07"
                value={editingExpense.billing_month || ''}
                onChange={(e) => setEditingExpense({ ...editingExpense, billing_month: e.target.value })} />

                <Select
                label="קטגוריה"
                value={editingExpense.category_id || ''}
                onChange={(e) => setEditingExpense({ ...editingExpense, category_id: e.target.value })}
                options={[
                { value: '', label: 'ללא קטגוריה' },
                ...expenseCategories.map((c) => ({ value: c.id, label: c.name }))]
                } />

                <Select
                label="תדירות"
                value={editingExpense.frequency}
                onChange={(e) => setEditingExpense({ ...editingExpense, frequency: e.target.value as Frequency })}
                options={Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))} />

                <Select
                label="סוג סכום"
                value={editingExpense.amount_type}
                onChange={(e) => setEditingExpense({ ...editingExpense, amount_type: e.target.value as AmountType })}
                options={Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))} />

                <Select
                label="סוג הוצאה"
                value={editingExpense.expense_type}
                onChange={(e) => setEditingExpense({ ...editingExpense, expense_type: e.target.value as ExpenseType })}
                options={Object.entries(expenseTypeLabels).map(([value, label]) => ({ value, label }))} />

                <Select
                label="אמצעי תשלום"
                value={editingExpense.payment_method}
                onChange={(e) => setEditingExpense({ ...editingExpense, payment_method: e.target.value as PaymentMethod })}
                options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))} />

                {creditCards.length > 0 &&
              <Select
                label="כרטיס אשראי"
                value={editingExpense.credit_card_id || ''}
                onChange={(e) => setEditingExpense({ ...editingExpense, credit_card_id: e.target.value })}
                options={[
                { value: '', label: 'לא נבחר' },
                ...creditCards.map((c) => ({
                  value: c.id,
                  label: c.name + (c.last_four_digits ? ` (${c.last_four_digits})` : '')
                }))]
                } />

              }
                <Input
                label="הערות"
                placeholder="הערה או תיאור קצר"
                value={editingExpense.notes || ''}
                onChange={(e) => setEditingExpense({ ...editingExpense, notes: e.target.value })} />

                <Select
                label="הוראת קבע"
                value={editingExpense.is_standing_order ? 'yes' : 'no'}
                onChange={(e) => setEditingExpense({ ...editingExpense, is_standing_order: e.target.value === 'yes' })}
                options={[{ value: 'no', label: 'לא' }, { value: 'yes', label: 'כן' }]} />

                {/* Rule indicator */}
                {findExpenseRule(expenseRules, editingExpense.name, editingExpense.amount) ?
              <div data-ev-id="ev_58f3286d8e" className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 bg-green-500/10 rounded-lg p-3">
                    <BookOpen className="w-4 h-4" />
                    <span data-ev-id="ev_06a42658f7">קיים כלל להוצאה זו</span>
                  </div> :

              <div data-ev-id="ev_25f21acc11" className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
                    <BookOpen className="w-4 h-4" />
                    <span data-ev-id="ev_2a55fd9421">אין כלל להוצאה זו</span>
                  </div>
              }

                {editingExpense.created_at &&
              <p data-ev-id="ev_6196e36e5a" className="text-xs text-muted-foreground text-center pt-2 border-t border-border">
                  נוצר בתאריך {new Date(editingExpense.created_at).toLocaleDateString('he-IL')} בשעה {new Date(editingExpense.created_at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}
                </p>
              }

                <div data-ev-id="ev_8ccc210837" className="flex gap-3 mt-4">
                  <Button onClick={() => handleUpdateExpense(editingExpense)}>שמור</Button>
                  <Button variant="outline" onClick={() => setEditingExpense(null)}>ביטול</Button>
                </div>
              </div>
            </Card>
          </div>
        }

        {/* Save as rule prompt */}
        {showSaveRulePrompt && pendingExpenseUpdate &&
        <div data-ev-id="ev_341309f55f" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onClick={() => {
          setShowSaveRulePrompt(false);
          setPendingExpenseUpdate(null);
        }}>
            <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h3 data-ev-id="ev_794e089a8d" className="text-lg font-bold text-foreground mb-4">שמירת כלל</h3>
              <p data-ev-id="ev_f0a733e21c" className="text-muted-foreground mb-6">
                שינית את הקטגוריה, התדירות או סוג הסכום.
                האם לשמור את זה ככלל להוצאות עתידיות בשם "{pendingExpenseUpdate.name}"?
              </p>
              <div data-ev-id="ev_0228e96834" className="flex gap-3">
                <Button onClick={handleSaveWithRule}>
                  כן, שמור ככלל
                </Button>
                <Button variant="outline" onClick={handleSaveWithoutRule}>
                  לא, רק להוצאה זו
                </Button>
              </div>
            </Card>
          </div>
        }

        {/* Bulk save rules prompt */}
        {showBulkRulePrompt && pendingBulkRuleNames.length > 0 &&
        <div data-ev-id="ev_3bc2d57d3a" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onClick={handleBulkSkipRules}>
            <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h3 data-ev-id="ev_0772204d2f" className="text-lg font-bold text-foreground mb-4">שמירת כללים</h3>
              <p data-ev-id="ev_5b87c31c9b" className="text-muted-foreground mb-4">
                שינית את הקטגוריה, התדירות או סוג הסכום.
                האם לשמור את זה ככללים ל-{pendingBulkRuleNames.length} הוצאות?
              </p>
              <div data-ev-id="ev_8769843a88" className="max-h-32 overflow-y-auto mb-4 bg-muted/50 rounded-lg p-2">
                {pendingBulkRuleNames.slice(0, 10).map((name, i) =>
              <div data-ev-id="ev_f77f841755" key={i} className="text-sm text-foreground py-1">• {name}</div>
              )}
                {pendingBulkRuleNames.length > 10 &&
              <div data-ev-id="ev_b161865bc5" className="text-sm text-muted-foreground py-1">...+{pendingBulkRuleNames.length - 10} נוספים</div>
              }
              </div>
              <div data-ev-id="ev_d791193091" className="flex gap-3">
                <Button onClick={handleBulkSaveRules}>
                  כן, שמור ככללים
                </Button>
                <Button variant="outline" onClick={handleBulkSkipRules}>
                  לא, לדלג
                </Button>
              </div>
            </Card>
          </div>
        }
      </div>
    </Layout>);

}
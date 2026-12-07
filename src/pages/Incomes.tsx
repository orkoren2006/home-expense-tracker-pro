import { useEffect, useState, useMemo } from 'react';
import { findIncomeRule } from '@/lib/ruleMatch';
import { Search, Filter, Edit2, Trash2, Download, Plus, X, ArrowUpDown, ArrowUp, ArrowDown, CheckSquare, Square, BookOpen } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Layout } from '@/components/Layout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useHousehold } from '@/hooks/useHousehold';
import { supabase } from '@/integrations/supabase/client';
import type { Income, Frequency, AmountType, IncomePaymentMethod, IncomeSource } from '@/types';
import {
  FREQUENCY_LABELS,
  AMOUNT_TYPE_LABELS,
  INCOME_PAYMENT_METHOD_LABELS,
  INCOME_SOURCE_LABELS,
  INCOME_COLUMN_OPTIONS } from
'@/types';

export default function Incomes() {
  const { household, incomeRules, defaultIncomeSettings, displaySettings, classificationOptions, refreshData } = useHousehold();
  const [incomes, setIncomes] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);
  const [originalIncome, setOriginalIncome] = useState<Income | null>(null);
  const [showSaveRulePrompt, setShowSaveRulePrompt] = useState(false);
  const [pendingIncomeUpdate, setPendingIncomeUpdate] = useState<Income | null>(null);

  // Filters - default to current month
  const [filterMonth, setFilterMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [filterFrequency, setFilterFrequency] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterPaymentMethod, setFilterPaymentMethod] = useState('');

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [bulkFrequency, setBulkFrequency] = useState('');
  const [bulkAmountType, setBulkAmountType] = useState('');
  const [bulkSource, setBulkSource] = useState('');
  const [bulkPaymentMethod, setBulkPaymentMethod] = useState('');
  const [bulkBillingMonth, setBulkBillingMonth] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkName, setBulkName] = useState('');
  const [showBulkRulePrompt, setShowBulkRulePrompt] = useState(false);
  const [pendingBulkRuleNames, setPendingBulkRuleNames] = useState<string[]>([]);
  const [pendingBulkRuleUpdates, setPendingBulkRuleUpdates] = useState<Partial<Income>>({});

  // Sorting - all columns are sortable
  type IncomeSortField = 'name' | 'amount' | 'date' | 'source' | 'payment_method' | 'frequency' | 'amount_type' | 'notes';
  const [sortField, setSortField] = useState<IncomeSortField>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Get visible columns from display settings or use defaults
  const visibleColumns = displaySettings?.income_columns || ['name', 'amount', 'date', 'source'];

  // Build label maps including custom options
  const sourceLabels = useMemo(() => {
    const map: Record<string, string> = { ...INCOME_SOURCE_LABELS };
    (classificationOptions ?? []).
    filter((o) => o.option_type === 'income_source').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const paymentMethodLabels = useMemo(() => {
    const map: Record<string, string> = { ...INCOME_PAYMENT_METHOD_LABELS };
    (classificationOptions ?? []).
    filter((o) => o.option_type === 'income_payment_method').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const frequencyLabels = useMemo(() => {
    const map: Record<string, string> = { ...FREQUENCY_LABELS };
    (classificationOptions ?? []).
    filter((o) => o.option_type === 'frequency').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  const amountTypeLabels = useMemo(() => {
    const map: Record<string, string> = { ...AMOUNT_TYPE_LABELS };
    (classificationOptions ?? []).
    filter((o) => o.option_type === 'amount_type').
    forEach((o) => {map[o.value] = o.label;});
    return map;
  }, [classificationOptions]);

  // Add income form - two step flow
  const [addStep, setAddStep] = useState<'name' | 'details'>('name');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newIncomeName, setNewIncomeName] = useState('');
  const [newIncomeAmount, setNewIncomeAmount] = useState('');
  const [newIncomeDate, setNewIncomeDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [newIncomeBillingMonth, setNewIncomeBillingMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });
  const [newIncomeFrequency, setNewIncomeFrequency] = useState<Frequency>(
    defaultIncomeSettings?.frequency || 'monthly'
  );
  const [newIncomeAmountType, setNewIncomeAmountType] = useState<AmountType>(
    defaultIncomeSettings?.amount_type || 'fixed'
  );
  const [newIncomePaymentMethod, setNewIncomePaymentMethod] = useState<IncomePaymentMethod>(
    defaultIncomeSettings?.payment_method || 'salary'
  );
  const [newIncomeSource, setNewIncomeSource] = useState<IncomeSource>(
    defaultIncomeSettings?.source || 'work'
  );
  const [newIncomeNotes, setNewIncomeNotes] = useState('');
  const [rememberRule, setRememberRule] = useState(true);
  const [hasExistingRule, setHasExistingRule] = useState(false);

  const loadIncomes = async () => {
    if (!supabase || !household) return;

    setLoading(true);
    let allData: Income[] = [];
    let from = 0;
    const pageSize = 1000;

    while (true) {
      let query = supabase.
      from('incomes').
      select('*').
      eq('household_id', household.id).
      order('date', { ascending: false }).
      range(from, from + pageSize - 1);

      if (filterMonth) {
        query = query.eq('billing_month', filterMonth);
      }

      const { data } = await query;
      if (!data || data.length === 0) break;
      allData = allData.concat(data as Income[]);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    setIncomes(allData);
    setLoading(false);
  };

  useEffect(() => {
    loadIncomes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [household, filterMonth]);

  // Sync form defaults when context loads
  useEffect(() => {
    if (defaultIncomeSettings) {
      setNewIncomeFrequency(defaultIncomeSettings.frequency);
      setNewIncomeAmountType(defaultIncomeSettings.amount_type);
      setNewIncomePaymentMethod(defaultIncomeSettings.payment_method);
      setNewIncomeSource(defaultIncomeSettings.source);
    }
  }, [defaultIncomeSettings]);

  const filteredIncomes = useMemo(() => {
    const filtered = incomes.filter((income) => {
      if (searchTerm && !income.name.toLowerCase().includes(searchTerm.toLowerCase())) {
        return false;
      }
      if (filterFrequency && income.frequency !== filterFrequency) return false;
      if (filterSource && income.source !== filterSource) return false;
      if (filterPaymentMethod && income.payment_method !== filterPaymentMethod) return false;
      return true;
    });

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
        case 'source':
          cmp = (sourceLabels[a.source] || a.source).localeCompare(
            sourceLabels[b.source] || b.source, 'he'
          );
          break;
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
  }, [incomes, searchTerm, filterFrequency, filterSource, filterPaymentMethod, sortField, sortDirection, sourceLabels, paymentMethodLabels, frequencyLabels, amountTypeLabels]);

  const handleSort = (field: IncomeSortField) => {
    if (sortField === field) {
      setSortDirection((d) => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const SortIcon = ({ field }: {field: IncomeSortField;}) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    return sortDirection === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />;
  };

  // Column label mapping
  const columnLabels: Record<string, string> = {
    name: 'שם',
    amount: 'סכום',
    date: 'תאריך',
    source: 'מקור',
    payment_method: 'אמצעי תשלום',
    frequency: 'תדירות',
    amount_type: 'סוג סכום',
    notes: 'הערות'
  };

  // Render cell content based on column key
  const renderCell = (income: Income, key: string) => {
    switch (key) {
      case 'name':
        return (
          <>
            <p data-ev-id="ev_5021c77e5e" className="font-medium text-foreground">{income.name}</p>
            {income.notes && visibleColumns.includes('notes') === false &&
            <p data-ev-id="ev_2d351d8fc2" className="text-xs text-muted-foreground">{income.notes}</p>
            }
            <p data-ev-id="ev_eb225f485c" className="text-sm text-muted-foreground md:hidden">
              {new Date(income.date).toLocaleDateString('he-IL')}
            </p>
          </>);

      case 'amount':
        return (
          <span data-ev-id="ev_e7ec958f48" className="font-semibold text-green-600">
            ₪{Number(income.amount).toLocaleString()}
          </span>);

      case 'date':
        return (
          <span data-ev-id="ev_888df6e180" className="text-muted-foreground">
            {new Date(income.date).toLocaleDateString('he-IL')}
          </span>);

      case 'source':
        return (
          <span data-ev-id="ev_854ee7dee7" className="text-foreground text-sm">
            {sourceLabels[income.source] || income.source}
          </span>);

      case 'payment_method':
        return (
          <span data-ev-id="ev_9108cfa12f" className="text-foreground text-sm">
            {paymentMethodLabels[income.payment_method] || income.payment_method}
          </span>);

      case 'frequency':
        return (
          <span data-ev-id="ev_0ffd473761" className="text-foreground text-sm">
            {frequencyLabels[income.frequency] || income.frequency}
          </span>);

      case 'amount_type':
        return (
          <span data-ev-id="ev_2d22777922" className="text-foreground text-sm">
            {amountTypeLabels[income.amount_type] || income.amount_type}
          </span>);

      case 'notes':
        return (
          <span data-ev-id="ev_eafdc4cdae" className="text-muted-foreground text-sm">
            {income.notes || '-'}
          </span>);

      default:
        return null;
    }
  };

  const totalAmount = filteredIncomes.reduce((sum, e) => sum + Number(e.amount), 0);
  const selectedAmount = filteredIncomes.
  filter((e) => selectedIds.has(e.id)).
  reduce((sum, e) => sum + Number(e.amount), 0);
  const hasActiveFilters = filterFrequency || filterSource || filterPaymentMethod || searchTerm;

  // Bulk operations
  const toggleSelectAll = () => {
    if (selectedIds.size === filteredIncomes.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredIncomes.map((e) => e.id)));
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
    const updates: Partial<Income> = {};
    if (bulkName) updates.name = bulkName;
    if (bulkFrequency) updates.frequency = bulkFrequency as Frequency;
    if (bulkAmountType) updates.amount_type = bulkAmountType as AmountType;
    if (bulkSource) updates.source = bulkSource as IncomeSource;
    if (bulkPaymentMethod) updates.payment_method = bulkPaymentMethod as IncomePaymentMethod;
    if (bulkBillingMonth) updates.billing_month = bulkBillingMonth;
    if (bulkNotes) updates.notes = bulkNotes === '__clear__' ? null : bulkNotes;

    if (Object.keys(updates).length === 0) {
      alert('בחר לפחות שדה אחד לעדכון');
      setLoading(false);
      return;
    }

    // Check if rule-related fields changed
    const ruleFieldsChanged = bulkFrequency || bulkAmountType || bulkSource;

    const idsArray = Array.from(selectedIds);
    const { error } = await supabase
      .from('incomes')
      .update(updates)
      .in('id', idsArray);

    if (!error) {
      // If rule fields changed, ask about saving rules
      if (ruleFieldsChanged) {
        // Get unique income names from selected incomes
        const selectedIncomes = incomes.filter((inc) => selectedIds.has(inc.id));
        const uniqueNames = [...new Set(selectedIncomes.map((inc) => inc.name.trim()))];

        setPendingBulkRuleNames(uniqueNames);
        setPendingBulkRuleUpdates(updates);
        setShowBulkRulePrompt(true);
      }

      await loadIncomes();
      setSelectedIds(new Set());
      setShowBulkEdit(false);
      setBulkFrequency('');
      setBulkAmountType('');
      setBulkSource('');
      setBulkPaymentMethod('');
      setBulkBillingMonth('');
      setBulkNotes('');
      setBulkName('');
    }
    setLoading(false);
  };

  const handleBulkSaveRules = async () => {
    if (!supabase || !household || pendingBulkRuleNames.length === 0) return;

    for (const name of pendingBulkRuleNames) {
      const existingRule = findIncomeRule(incomeRules, name, null);

      const ruleData: Record<string, unknown> = {};
      if (pendingBulkRuleUpdates.frequency) ruleData.frequency = pendingBulkRuleUpdates.frequency;
      if (pendingBulkRuleUpdates.amount_type) ruleData.amount_type = pendingBulkRuleUpdates.amount_type;
      if (pendingBulkRuleUpdates.source) ruleData.source = pendingBulkRuleUpdates.source;
      if (pendingBulkRuleUpdates.payment_method) ruleData.payment_method = pendingBulkRuleUpdates.payment_method;

      if (existingRule) {
        await supabase.
        from('income_rules').
        update(ruleData).
        eq('id', existingRule.id);
      } else {
        await supabase.from('income_rules').insert({
          household_id: household.id,
          income_name: name,
          frequency: pendingBulkRuleUpdates.frequency || 'monthly',
          amount_type: pendingBulkRuleUpdates.amount_type || 'fixed',
          source: pendingBulkRuleUpdates.source || 'salary',
          payment_method: pendingBulkRuleUpdates.payment_method || 'bank_transfer'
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
    if (!confirm(`בטוח שברצונך למחוק ${selectedIds.size} הכנסות?`)) return;

    setLoading(true);
    await supabase.from('incomes').delete().in('id', Array.from(selectedIds));
    await loadIncomes();
    setSelectedIds(new Set());
    setLoading(false);
  };

  const clearFilters = () => {
    setFilterFrequency('');
    setFilterSource('');
    setFilterPaymentMethod('');
    setSearchTerm('');
  };

  const resetAddForm = () => {
    setAddStep('name');
    setNewIncomeName('');
    setNewIncomeAmount('');
    setNewIncomeDate(new Date().toISOString().split('T')[0]);
    const now = new Date();
    setNewIncomeBillingMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
    setNewIncomeFrequency(defaultIncomeSettings?.frequency || 'monthly');
    setNewIncomeAmountType(defaultIncomeSettings?.amount_type || 'fixed');
    setNewIncomePaymentMethod(defaultIncomeSettings?.payment_method || 'salary');
    setNewIncomeSource(defaultIncomeSettings?.source || 'work');
    setNewIncomeNotes('');
    setRememberRule(true);
    setHasExistingRule(false);
  };

  const proceedToDetails = () => {
    if (!newIncomeName.trim()) return;

    const matchingRule = findIncomeRule(incomeRules, newIncomeName, newIncomeAmount);

    if (matchingRule) {
      setNewIncomeFrequency(matchingRule.frequency as Frequency);
      setNewIncomeAmountType(matchingRule.amount_type as AmountType);
      setNewIncomePaymentMethod(matchingRule.payment_method as IncomePaymentMethod);
      setNewIncomeSource(matchingRule.source as IncomeSource);
      setNewIncomeNotes(matchingRule.notes || '');
      setHasExistingRule(true);
    } else {
      setHasExistingRule(false);
    }

    setAddStep('details');
  };

  const handleAddIncome = async () => {
    if (!supabase || !household || !newIncomeName.trim() || !newIncomeAmount) return;

    const amount = parseFloat(newIncomeAmount);
    if (isNaN(amount)) return;

    // Save income rule if remember is checked and no existing rule
    if (rememberRule && !hasExistingRule) {
      const { error: ruleError } = await supabase.from('income_rules').upsert(
        {
          household_id: household.id,
          income_name: newIncomeName.trim(),
          frequency: newIncomeFrequency,
          amount_type: newIncomeAmountType,
          payment_method: newIncomePaymentMethod,
          source: newIncomeSource,
          notes: newIncomeNotes.trim() || null,
          amount: null
        },
        { onConflict: 'household_id,income_name,amount' }
      );
      if (ruleError) {
        console.error('Error saving income rule:', ruleError);
      }
    }

    const { error } = await supabase.from('incomes').insert({
      household_id: household.id,
      name: newIncomeName.trim(),
      amount: amount,
      date: newIncomeDate,
      billing_month: newIncomeBillingMonth,
      frequency: newIncomeFrequency,
      amount_type: newIncomeAmountType,
      payment_method: newIncomePaymentMethod,
      source: newIncomeSource,
      notes: newIncomeNotes.trim() || null
    });

    if (!error) {
      resetAddForm();
      setShowAddForm(false);
      await loadIncomes();
      await refreshData(); // Refresh to get updated rules
    }
  };

  const handleDelete = async (id: string) => {
    if (!supabase || !confirm('בטוח שברצונך למחוק הכנסה זו?')) return;

    await supabase.from('incomes').delete().eq('id', id);
    setIncomes((prev) => prev.filter((e) => e.id !== id));
  };

  const handleUpdateIncome = async (updatedIncome: Income) => {
    if (!supabase) return;

    // Check if rule-related fields changed
    const ruleFieldsChanged = originalIncome && (
    updatedIncome.frequency !== originalIncome.frequency ||
    updatedIncome.amount_type !== originalIncome.amount_type ||
    updatedIncome.source !== originalIncome.source);


    if (ruleFieldsChanged) {
      setPendingIncomeUpdate(updatedIncome);
      setShowSaveRulePrompt(true);
      return;
    }

    await saveIncomeToDb(updatedIncome);
  };

  const saveIncomeToDb = async (updatedIncome: Income) => {
    if (!supabase) return;

    const { error } = await supabase.
    from('incomes').
    update({
      name: updatedIncome.name,
      amount: updatedIncome.amount,
      date: updatedIncome.date,
      billing_month: updatedIncome.billing_month,
      frequency: updatedIncome.frequency,
      amount_type: updatedIncome.amount_type,
      payment_method: updatedIncome.payment_method,
      source: updatedIncome.source,
      notes: updatedIncome.notes || null
    }).
    eq('id', updatedIncome.id);

    if (!error) {
      setIncomes((prev) => prev.map((e) => e.id === updatedIncome.id ? updatedIncome : e));
      setEditingIncome(null);
      setOriginalIncome(null);
    }
  };

  const handleSaveWithRule = async () => {
    if (!supabase || !household || !pendingIncomeUpdate) return;

    // Updates the rule this income actually matches (an amount-specific one if
    // there is one); a new rule is created name-only.
    const existingRule = findIncomeRule(incomeRules, pendingIncomeUpdate.name, pendingIncomeUpdate.amount);

    if (existingRule) {
      await supabase.
      from('income_rules').
      update({
        frequency: pendingIncomeUpdate.frequency,
        amount_type: pendingIncomeUpdate.amount_type,
        payment_method: pendingIncomeUpdate.payment_method,
        source: pendingIncomeUpdate.source,
        notes: pendingIncomeUpdate.notes
      }).
      eq('id', existingRule.id);
    } else {
      await supabase.from('income_rules').insert({
        household_id: household.id,
        income_name: pendingIncomeUpdate.name.trim(),
        frequency: pendingIncomeUpdate.frequency,
        amount_type: pendingIncomeUpdate.amount_type,
        payment_method: pendingIncomeUpdate.payment_method,
        source: pendingIncomeUpdate.source,
        notes: pendingIncomeUpdate.notes
      });
    }

    await saveIncomeToDb(pendingIncomeUpdate);
    setShowSaveRulePrompt(false);
    setPendingIncomeUpdate(null);
    refreshData();
  };

  const handleSaveWithoutRule = async () => {
    if (pendingIncomeUpdate) {
      await saveIncomeToDb(pendingIncomeUpdate);
    }
    setShowSaveRulePrompt(false);
    setPendingIncomeUpdate(null);
  };

  const startEditingIncome = (income: Income) => {
    setEditingIncome(income);
    setOriginalIncome({ ...income });
  };

  const handleExport = () => {
    const data = filteredIncomes.map((income) => ({
      'שם': income.name,
      'סכום': income.amount,
      'תאריך': income.date,
      'חודש': income.billing_month,
      'תדירות': frequencyLabels[income.frequency] || income.frequency,
      'סוג סכום': amountTypeLabels[income.amount_type] || income.amount_type,
      'אמצעי תשלום': paymentMethodLabels[income.payment_method] || income.payment_method,
      'מקור': sourceLabels[income.source] || income.source,
      'הערות': income.notes || ''
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Incomes');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'incomes.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Generate month options
  const monthOptions = [];
  const now = new Date();
  for (let i = 0; i < 24; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
    monthOptions.push({ value, label });
  }

  return (
    <Layout>
      <div data-ev-id="ev_7dde391492" className="md:mr-52 flex flex-col gap-6 pb-24 md:pb-6">
        {/* Header */}
        <div data-ev-id="ev_4bd65f6b3c" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div data-ev-id="ev_fa5853f4c3">
            <h2 data-ev-id="ev_c584076ed9" className="text-2xl font-bold text-foreground">רשימת הכנסות</h2>
            <p data-ev-id="ev_6bec6f3867" className="text-muted-foreground">
              סה"כ: ₪{totalAmount.toLocaleString()} ({filteredIncomes.length} הכנסות)
              {selectedIds.size > 0 &&
              <span data-ev-id="ev_bf951e3282" className="mr-2 text-green-600 font-medium">
                  | נבחר: ₪{selectedAmount.toLocaleString()} ({selectedIds.size})
                </span>
              }
            </p>
          </div>
          <div data-ev-id="ev_3199ba68ce" className="flex gap-2">
            <Button onClick={() => setShowAddForm(true)}>
              <Plus className="w-4 h-4" />
              הכנסה חדשה
            </Button>
            <Button variant="outline" onClick={handleExport}>
              <Download className="w-4 h-4" />
              ייצוא
            </Button>
          </div>
        </div>

        {/* Add income form - Step 1: Name */}
        {showAddForm && addStep === 'name' &&
        <Card>
            <div data-ev-id="ev_9c8b473fee" className="flex items-center justify-between mb-4">
              <h3 data-ev-id="ev_ad82d1d360" className="text-lg font-semibold text-foreground">הוספת הכנסה חדשה</h3>
              <button data-ev-id="ev_faefafc655" onClick={() => {resetAddForm();setShowAddForm(false);}} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p data-ev-id="ev_a210ea6a66" className="text-muted-foreground mb-4">
              הזן את שם ההכנסה. אם קיים כלל מתאים, הסיווגים יוזנו אוטומטית.
            </p>
            <div data-ev-id="ev_44ebf7cbdd" className="max-w-md">
              <Input
              label="שם ההכנסה *"
              placeholder="לדוגמה: משכורת, שכירות..."
              value={newIncomeName}
              onChange={(e) => setNewIncomeName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && proceedToDetails()} />
            </div>
            <div data-ev-id="ev_74779fb7f2" className="flex gap-3 mt-4">
              <Button onClick={proceedToDetails} disabled={!newIncomeName.trim()}>
                המשך
              </Button>
              <Button variant="outline" onClick={() => {resetAddForm();setShowAddForm(false);}}>
                ביטול
              </Button>
            </div>
          </Card>
        }

        {/* Add income form - Step 2: Details */}
        {showAddForm && addStep === 'details' &&
        <Card>
            <div data-ev-id="ev_8360f04385" className="flex items-center justify-between mb-4">
              <div data-ev-id="ev_3009144f27">
                <h3 data-ev-id="ev_fc8c2f9ac4" className="text-lg font-semibold text-foreground">פרטי ההכנסה</h3>
                <p data-ev-id="ev_3f612b3601" className="text-muted-foreground text-sm">{newIncomeName}</p>
              </div>
              <button data-ev-id="ev_c0f8c36230" onClick={() => {resetAddForm();setShowAddForm(false);}} className="p-1 hover:bg-muted rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            {findIncomeRule(incomeRules, newIncomeName, newIncomeAmount) &&
          <div data-ev-id="ev_0ab69dab74" className="bg-green-500/10 text-green-700 dark:text-green-400 rounded-lg p-3 mb-4 text-sm">
                ✓ נמצא כלל מתאים - הסיווגים הוזנו אוטומטית
              </div>
          }
            <div data-ev-id="ev_d10e98721e" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input
              label="סכום *"
              type="number"
              step="0.01"
              placeholder="5000.00"
              value={newIncomeAmount}
              onChange={(e) => setNewIncomeAmount(e.target.value)} />
              <Input
              label="תאריך"
              type="date"
              value={newIncomeDate}
              onChange={(e) => setNewIncomeDate(e.target.value)} />
              <Select
              label="חודש הכנסה *"
              value={newIncomeBillingMonth}
              onChange={(e) => setNewIncomeBillingMonth(e.target.value)}
              options={monthOptions} />
              <Select
              label="תדירות"
              value={newIncomeFrequency}
              onChange={(e) => setNewIncomeFrequency(e.target.value as Frequency)}
              options={Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="סוג סכום"
              value={newIncomeAmountType}
              onChange={(e) => setNewIncomeAmountType(e.target.value as AmountType)}
              options={Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="אמצעי תשלום"
              value={newIncomePaymentMethod}
              onChange={(e) => setNewIncomePaymentMethod(e.target.value as IncomePaymentMethod)}
              options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))} />
              <Select
              label="מקור"
              value={newIncomeSource}
              onChange={(e) => setNewIncomeSource(e.target.value as IncomeSource)}
              options={Object.entries(sourceLabels).map(([value, label]) => ({ value, label }))} />
              <Input
              label="הערות"
              placeholder="הערה או תיאור קצר"
              value={newIncomeNotes}
              onChange={(e) => setNewIncomeNotes(e.target.value)} />
            </div>
            
            {!hasExistingRule &&
          <label data-ev-id="ev_755b6e0381" className="flex items-center gap-2 cursor-pointer mt-4">
                <input data-ev-id="ev_e37371dc47"
            type="checkbox"
            checked={rememberRule}
            onChange={(e) => setRememberRule(e.target.checked)}
            className="w-5 h-5 rounded border-border text-primary focus:ring-primary" />

                <span data-ev-id="ev_0313bb47c0" className="text-foreground">זכור להבא (סווג אוטומטית בפעם הבאה)</span>
              </label>
          }
            
            <div data-ev-id="ev_36dc287a90" className="flex gap-3 mt-4">
              <Button onClick={handleAddIncome} disabled={!newIncomeAmount}>
                שמור הכנסה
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
          <div data-ev-id="ev_a0776a10af" className="flex flex-col gap-4">
            <div data-ev-id="ev_ef4b2c374a" className="flex gap-3">
              <div data-ev-id="ev_5c24b01969" className="flex-1 relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input data-ev-id="ev_083efe9d30"
                type="text"
                placeholder="חיפוש הכנסה..."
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
            <div data-ev-id="ev_544a42822f" className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Select
                label="חודש"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                options={[{ value: '', label: 'כל הזמנים' }, ...monthOptions]} />
                <Select
                label="תדירות"
                value={filterFrequency}
                onChange={(e) => setFilterFrequency(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))]
                } />
                <Select
                label="מקור"
                value={filterSource}
                onChange={(e) => setFilterSource(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(sourceLabels).map(([value, label]) => ({ value, label }))]
                } />
                <Select
                label="אמצעי תשלום"
                value={filterPaymentMethod}
                onChange={(e) => setFilterPaymentMethod(e.target.value)}
                options={[
                { value: '', label: 'הכל' },
                ...Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))]
                } />
              </div>
            }
          </div>
        </Card>

        {/* Bulk actions */}
        {selectedIds.size > 0 &&
        <Card className="bg-green-500/5 border-green-500">
            <div data-ev-id="ev_12bb6fad7d" className="flex flex-col gap-4">
              <div data-ev-id="ev_8a6eaecbb8" className="flex items-center justify-between">
                <span data-ev-id="ev_20cca7ecb8" className="font-medium text-foreground">
                  נבחרו {selectedIds.size} הכנסות
                </span>
                <div data-ev-id="ev_d29fd8f2fd" className="flex gap-2">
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
            <div data-ev-id="ev_67b666fdf6" className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-border">
                  <Input
                label="שם"
                placeholder="שם חדש לכל הנבחרים"
                value={bulkName}
                onChange={(e) => setBulkName(e.target.value)} />

                  <Select
                label="מקור"
                value={bulkSource}
                onChange={(e) => setBulkSource(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(sourceLabels).map(([value, label]) => ({ value, label }))]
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
                label="אמצעי תשלום"
                value={bulkPaymentMethod}
                onChange={(e) => setBulkPaymentMethod(e.target.value)}
                options={[
                { value: '', label: 'ללא שינוי' },
                ...Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))]
                } />

                  <Input
                label="חודש הכנסה (YYYY-MM)"
                placeholder="לדוגמא: 2025-07"
                value={bulkBillingMonth}
                onChange={(e) => setBulkBillingMonth(e.target.value)} />

                  <Input
                label="הערות"
                placeholder="הערה חדשה לכל הנבחרים"
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)} />

                  <div data-ev-id="ev_0f1fbaf617" className="col-span-full">
                    <Button onClick={handleBulkUpdate} disabled={loading}>
                      עדכן הכנסות נבחרות
                    </Button>
                  </div>
                </div>
            }
            </div>
          </Card>
        }

        {/* Incomes list */}
        {loading ?
        <Card className="text-center py-8">
            <div data-ev-id="ev_bdaf69f24d" className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          </Card> :
        filteredIncomes.length === 0 ?
        <Card className="text-center py-8">
              <p data-ev-id="ev_9562093b34" className="text-muted-foreground">אין הכנסות להצגה</p>
            </Card> :
        <Card variant="outlined" className="p-0 overflow-hidden">
              <div data-ev-id="ev_8b563b96f8" className="overflow-x-auto">
                <table data-ev-id="ev_5b53c40a2f" className="w-full">
                  <thead data-ev-id="ev_246b79e3f1" className="bg-muted">
                    <tr data-ev-id="ev_886f95cf75">
                      <th data-ev-id="ev_944766ce6f" className="p-3 w-10">
                        <button data-ev-id="ev_6b9be05dcc" onClick={toggleSelectAll} className="p-1">
                          {selectedIds.size === filteredIncomes.length && filteredIncomes.length > 0 ?
                      <CheckSquare className="w-5 h-5 text-primary" /> :

                      <Square className="w-5 h-5 text-muted-foreground" />
                      }
                        </button>
                      </th>
                      {visibleColumns.map((col, idx) =>
                  <th data-ev-id="ev_ec51d6a068"
                  key={col}
                  className={`text-right p-3 text-sm font-medium text-muted-foreground ${
                  idx >= 2 ? 'hidden md:table-cell' : ''}`
                  }>

                          <button data-ev-id="ev_5db6265ca0"
                    onClick={() => handleSort(col as IncomeSortField)}
                    className="flex items-center gap-1 hover:text-foreground">

                            {columnLabels[col]} <SortIcon field={col as IncomeSortField} />
                          </button>
                        </th>
                  )}
                      <th data-ev-id="ev_d14795a7fa" className="p-3"></th>
                    </tr>
                  </thead>
                  <tbody data-ev-id="ev_f71a2c7e12" className="divide-y divide-border">
                    {filteredIncomes.map((income) => {
                  const isSelected = selectedIds.has(income.id);
                  return (
                    <tr data-ev-id="ev_0f40fe58b9" key={income.id} className={`hover:bg-muted/50 ${isSelected ? 'bg-green-500/5' : ''}`}>
                          <td data-ev-id="ev_63a2fa8542" className="p-3">
                            <button data-ev-id="ev_16382ad67b" onClick={() => toggleSelect(income.id)} className="p-1">
                              {isSelected ?
                          <CheckSquare className="w-5 h-5 text-primary" /> :

                          <Square className="w-5 h-5 text-muted-foreground" />
                          }
                            </button>
                          </td>
                          {visibleColumns.map((col, idx) =>
                      <td data-ev-id="ev_1a5b74d9d3"
                      key={col}
                      className={`p-3 ${
                      idx >= 2 ? 'hidden md:table-cell' : ''}`
                      }>

                              {renderCell(income, col)}
                            </td>
                      )}
                          <td data-ev-id="ev_d49ace8991" className="p-3">
                            <div data-ev-id="ev_7a17aa28a9" className="flex gap-2 justify-end">
                              <button data-ev-id="ev_325ab7e6f3"
                          onClick={() => startEditingIncome(income)}
                          className="p-2 hover:bg-muted rounded-lg text-muted-foreground hover:text-foreground">

                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button data-ev-id="ev_e399d1db0d"
                          onClick={() => handleDelete(income.id)}
                          className="p-2 hover:bg-red-500/10 rounded-lg text-muted-foreground hover:text-red-500">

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
        {editingIncome &&
        <div data-ev-id="ev_d591afb800" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" dir="rtl" onClick={() => setEditingIncome(null)}>
            <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div data-ev-id="ev_adb75226ee" className="flex items-center justify-between mb-4">
                <h3 data-ev-id="ev_3667cd9c03" className="text-lg font-semibold text-foreground">עריכת הכנסה</h3>
                <button data-ev-id="ev_e591162c58" onClick={() => setEditingIncome(null)} className="p-1 hover:bg-muted rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div data-ev-id="ev_20be0e565b" className="flex flex-col gap-4">
                <Input
                label="שם"
                value={editingIncome.name}
                onChange={(e) => setEditingIncome({ ...editingIncome, name: e.target.value })} />
                <Input
                label="סכום"
                type="number"
                step="0.01"
                value={String(editingIncome.amount)}
                onChange={(e) => setEditingIncome({ ...editingIncome, amount: parseFloat(e.target.value) || 0 })} />
                <Input
                label="תאריך"
                type="date"
                value={editingIncome.date}
                onChange={(e) => setEditingIncome({ ...editingIncome, date: e.target.value })} />
                <Select
                label="חודש הכנסה"
                value={editingIncome.billing_month || ''}
                onChange={(e) => setEditingIncome({ ...editingIncome, billing_month: e.target.value })}
                options={monthOptions} />
                <Select
                label="תדירות"
                value={editingIncome.frequency}
                onChange={(e) => setEditingIncome({ ...editingIncome, frequency: e.target.value as Frequency })}
                options={Object.entries(frequencyLabels).map(([value, label]) => ({ value, label }))} />
                <Select
                label="סוג סכום"
                value={editingIncome.amount_type}
                onChange={(e) => setEditingIncome({ ...editingIncome, amount_type: e.target.value as AmountType })}
                options={Object.entries(amountTypeLabels).map(([value, label]) => ({ value, label }))} />
                <Select
                label="אמצעי תשלום"
                value={editingIncome.payment_method}
                onChange={(e) => setEditingIncome({ ...editingIncome, payment_method: e.target.value as IncomePaymentMethod })}
                options={Object.entries(paymentMethodLabels).map(([value, label]) => ({ value, label }))} />
                <Select
                label="מקור"
                value={editingIncome.source}
                onChange={(e) => setEditingIncome({ ...editingIncome, source: e.target.value as IncomeSource })}
                options={Object.entries(sourceLabels).map(([value, label]) => ({ value, label }))} />
                <Input
                label="הערות"
                value={editingIncome.notes || ''}
                onChange={(e) => setEditingIncome({ ...editingIncome, notes: e.target.value })} />

                {/* Rule indicator */}
                {findIncomeRule(incomeRules, editingIncome.name, editingIncome.amount) ?
              <div data-ev-id="ev_6e71b6644d" className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400 bg-green-500/10 rounded-lg p-3">
                    <BookOpen className="w-4 h-4" />
                    <span data-ev-id="ev_ba257cd193">קיים כלל להכנסה זו</span>
                  </div> :

              <div data-ev-id="ev_0bb99b0bda" className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
                    <BookOpen className="w-4 h-4" />
                    <span data-ev-id="ev_04d999acdc">אין כלל להכנסה זו</span>
                  </div>
              }

                {editingIncome.created_at &&
              <p data-ev-id="ev_3d527db298" className="text-xs text-muted-foreground text-center pt-2 border-t border-border">
                  נוצר בתאריך {new Date(editingIncome.created_at).toLocaleDateString('he-IL')} בשעה {new Date(editingIncome.created_at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}
                </p>
              }

                <div data-ev-id="ev_c94d09e481" className="flex gap-3">
                  <Button onClick={() => handleUpdateIncome(editingIncome)}>שמור</Button>
                  <Button variant="outline" onClick={() => setEditingIncome(null)}>ביטול</Button>
                </div>
              </div>
            </Card>
          </div>
        }

        {/* Save as rule prompt */}
        {showSaveRulePrompt && pendingIncomeUpdate &&
        <div data-ev-id="ev_ad09c1b11d" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onClick={() => {
          setShowSaveRulePrompt(false);
          setPendingIncomeUpdate(null);
        }}>
            <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h3 data-ev-id="ev_13d6575ef6" className="text-lg font-bold text-foreground mb-4">שמירת כלל</h3>
              <p data-ev-id="ev_11e5875b0f" className="text-muted-foreground mb-6">
                שינית את התדירות, סוג הסכום או המקור.
                האם לשמור את זה ככלל להכנסות עתידיות בשם "{pendingIncomeUpdate.name}"?
              </p>
              <div data-ev-id="ev_ec37f1033c" className="flex gap-3">
                <Button onClick={handleSaveWithRule}>
                  כן, שמור ככלל
                </Button>
                <Button variant="outline" onClick={handleSaveWithoutRule}>
                  לא, רק להכנסה זו
                </Button>
              </div>
            </Card>
          </div>
        }

        {/* Bulk save rules prompt */}
        {showBulkRulePrompt && pendingBulkRuleNames.length > 0 &&
        <div data-ev-id="ev_2b117c6056" className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-[60]" onClick={handleBulkSkipRules}>
            <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
              <h3 data-ev-id="ev_0f930b03d7" className="text-lg font-bold text-foreground mb-4">שמירת כללים</h3>
              <p data-ev-id="ev_3dcbe758a1" className="text-muted-foreground mb-4">
                שינית את התדירות, סוג הסכום או המקור.
                האם לשמור את זה ככללים ל-{pendingBulkRuleNames.length} הכנסות?
              </p>
              <div data-ev-id="ev_7949a4b451" className="max-h-32 overflow-y-auto mb-4 bg-muted/50 rounded-lg p-2">
                {pendingBulkRuleNames.slice(0, 10).map((name, i) =>
              <div data-ev-id="ev_00dd3b380e" key={i} className="text-sm text-foreground py-1">• {name}</div>
              )}
                {pendingBulkRuleNames.length > 10 &&
              <div data-ev-id="ev_b27e48ace9" className="text-sm text-muted-foreground py-1">...+{pendingBulkRuleNames.length - 10} נוספים</div>
              }
              </div>
              <div data-ev-id="ev_31c547b1fb" className="flex gap-3">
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
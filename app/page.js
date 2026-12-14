'use client';
import { useState, useEffect, useMemo } from 'react';

const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxPylNFwH94mMWD0PEhxVzCVQkIffukv28r5GcxosiBvDdcQrZRlVSnWsv-yFrUvnaHvQ/exec';
const CACHE_KEY_EXPENSES = 'cached_expenses_v1';
const CACHE_KEY_META = 'cached_meta_v1';

const CURRENCIES = ['HKD', 'MOP', 'KRW', 'JPY', 'TWD', 'RMB', 'MYR', 'SGD'];

const DEFAULT_CATEGORIES = [
  { name: '未分類', icon: '🏷️' },
  { name: 'Share', icon: '🤝' },
  { name: 'wiki', icon: '🛍️' },
  { name: '機票', icon: '✈️' },
  { name: '酒店', icon: '🏨' },
  { name: '飲食', icon: '🍽️' },
  { name: '衣物', icon: '👕' },
  { name: '手信', icon: '🎁' },
  { name: '退稅', icon: '💵' },
  { name: '演唱會', icon: '🎤' },
  { name: '交通', icon: '🚖' },
  { name: '娛樂', icon: '🎡' },
  { name: '公仔/扭蛋', icon: '🧸' },
  { name: '團費', icon: '🎟️' },
  { name: '代購', icon: '📦' },
  { name: '雜項', icon: '📎' },
  { name: 'ZB1', icon: '💎' },
  { name: '家', icon: '🏠' },
  { name: '門票', icon: '🎫' },
  { name: '日用品', icon: '🧴' },
  { name: '化妝品/飾物', icon: '💄' },
  { name: '文具', icon: '✏️' },
  { name: '禮物', icon: '🎀' }
];

const DEFAULT_PAYMENT_METHODS = ['AE', 'MOX', '工商銀聯', '大西洋', '大豐', '工商', '中銀', '現金', 'Alipay HK', '渣打'];

const WOOD_COLORS = [
  '#8c6d58', '#a67c52', '#c4a482', '#d2b48c', '#a0522d',
  '#b8860b', '#cd853f', '#d2a679', '#966f33', '#b38b6d'
];

const safeStr = (val) => {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const formatDisplayDate = (dateVal) => {
  if (!dateVal) return '';
  const str = safeStr(dateVal).trim();
  const match = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (match) {
    return `${match[1]}/${String(match[2]).padStart(2, '0')}/${String(match[3]).padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return str;
};

const saveExpensesCache = (list) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CACHE_KEY_EXPENSES, JSON.stringify(list));
  } catch (_) {}
};

const saveMetaCache = (meta) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CACHE_KEY_META, JSON.stringify(meta));
  } catch (_) {}
};

export default function Home() {
  const [expenses, setExpenses] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingId, setEditingId] = useState(null);

  const [customCategories, setCustomCategories] = useState([]);
  const [customPayments, setCustomPayments] = useState([]);
  const [isAddingNewCategory, setIsAddingNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isAddingNewPayment, setIsAddingNewPayment] = useState(false);
  const [newPaymentName, setNewPaymentName] = useState('');

  const [defaultRates, setDefaultRates] = useState({
    HKD: '1.0', MOP: '0.97', JPY: '0.051', KRW: '0.0058',
    TWD: '0.24', RMB: '1.09', MYR: '1.75', SGD: '5.85'
  });

  const [filterTripDate, setFilterTripDate] = useState('ALL');
  const [isCustomTripDate, setIsCustomTripDate] = useState(false);
  const [customTripDate, setCustomTripDate] = useState('');

  const [selectedCategories, setSelectedCategories] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [form, setForm] = useState({
    item: '',
    currency: 'HKD',
    amount: '',
    statementAmount: '',
    exchangeRate: '1.0',
    category: '未分類',
    date: todayStr,
    paymentMethod: '現金',
    note: '',
    destination: '',
    tripDate: ''
  });

  const allCategories = useMemo(() => {
    const customList = (Array.isArray(customCategories) ? customCategories : []).map(rawName => {
      const name = safeStr(rawName).trim();
      let icon = '🏷️';
      if (name.includes('飛機') || name.includes('機票')) icon = '✈️';
      else if (name.includes('車') || name.includes('交通')) icon = '🚖';
      else if (name.includes('食') || name.includes('餐') || name.includes('啡')) icon = '🍽️';
      else if (name.includes('買') || name.includes('購')) icon = '🛍️';
      return { name, icon };
    }).filter(c => c.name);
    return [...DEFAULT_CATEGORIES, ...customList];
  }, [customCategories]);

  const allPaymentMethods = useMemo(() => {
    const customList = (Array.isArray(customPayments) ? customPayments : []).map(p => safeStr(p).trim()).filter(Boolean);
    return [...DEFAULT_PAYMENT_METHODS, ...customList];
  }, [customPayments]);

  const fetchFromGoogleSheet = async () => {
    if (!GOOGLE_SCRIPT_URL || GOOGLE_SCRIPT_URL === 'YOUR_GOOGLE_SCRIPT_URL') return;

    if (typeof window !== 'undefined') {
      try {
        const cachedExp = localStorage.getItem(CACHE_KEY_EXPENSES);
        if (cachedExp) {
          const parsedExp = JSON.parse(cachedExp);
          if (Array.isArray(parsedExp) && parsedExp.length > 0) {
            setExpenses(prev => (prev.length === 0 ? parsedExp : prev));
          }
        }
        const cachedMeta = localStorage.getItem(CACHE_KEY_META);
        if (cachedMeta) {
          const parsedMeta = JSON.parse(cachedMeta);
          if (parsedMeta.defaultRates) setDefaultRates(parsedMeta.defaultRates);
          if (Array.isArray(parsedMeta.customCategories)) setCustomCategories(parsedMeta.customCategories);
          if (Array.isArray(parsedMeta.customPayments)) setCustomPayments(parsedMeta.customPayments);
        }
      } catch (_) {}
    }

    setIsLoading(true);
    try {
      const res = await fetch(GOOGLE_SCRIPT_URL);
      const data = await res.json();

      if (data && Array.isArray(data.expenses)) {
        const normalizedExpenses = data.expenses.map((exp, idx) => ({
          ...exp,
          item: safeStr(exp.item),
          currency: safeStr(exp.currency || 'HKD'),
          category: safeStr(exp.category || '未分類'),
          date: formatDisplayDate(exp.date),
          paymentMethod: safeStr(exp.paymentMethod || '現金'),
          statementAmount:
            exp.statementAmount !== '' && exp.statementAmount !== null && exp.statementAmount !== undefined
              ? safeStr(exp.statementAmount)
              : '',
          note: safeStr(exp.note),
          destination: safeStr(exp.destination),
          tripDate: safeStr(exp.tripDate).trim(),
          id: exp.id ? safeStr(exp.id) : `row_${idx}`
        })).reverse();

        setExpenses(normalizedExpenses);
        saveExpensesCache(normalizedExpenses);

        const nextRates = (data.defaultRates && typeof data.defaultRates === 'object') ? data.defaultRates : defaultRates;
        const nextCats = Array.isArray(data.customCategories) ? data.customCategories : customCategories;
        const nextPays = Array.isArray(data.customPayments) ? data.customPayments : customPayments;

        setDefaultRates(nextRates);
        setCustomCategories(nextCats);
        setCustomPayments(nextPays);
        saveMetaCache({
          defaultRates: nextRates,
          customCategories: nextCats,
          customPayments: nextPays
        });
      }
    } catch (err) {
      console.warn('同步雲端資料失敗:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchFromGoogleSheet();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const lastCurrency = localStorage.getItem('last_currency') || 'HKD';
      const lastPayment = localStorage.getItem('last_paymentMethod') || '現金';
      const lastTripDate = localStorage.getItem('last_tripDate') || '';
      const lastDate = localStorage.getItem('last_date') || todayStr;
      const lastFilterTripDate = localStorage.getItem('last_filterTripDate') || 'ALL';

      setForm(prev => ({
        ...prev,
        currency: lastCurrency,
        paymentMethod: lastPayment,
        tripDate: lastTripDate,
        date: lastDate,
        exchangeRate: defaultRates[lastCurrency] || '1.0'
      }));

      if (lastFilterTripDate) {
        setFilterTripDate(lastFilterTripDate);
      }
    }
  }, [defaultRates, todayStr]);

  const handleFilterTripDateChange = (selectedDate) => {
    setFilterTripDate(selectedDate);
    if (typeof window !== 'undefined') {
      localStorage.setItem('last_filterTripDate', selectedDate);
    }
  };

  const uniqueTripDates = useMemo(() => {
    const dates = expenses.map(e => safeStr(e.tripDate).trim()).filter(Boolean);
    return Array.from(new Set(dates));
  }, [expenses]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterTripDate, selectedCategories]);

  const handleCurrencyChange = (selectedCurrency) => {
    const defaultRate = defaultRates[selectedCurrency] || '1.0';
    setForm(prev => ({
      ...prev,
      currency: selectedCurrency,
      exchangeRate: defaultRate
    }));
  };

  const handleAddNewCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (!customCategories.includes(trimmed) && !DEFAULT_CATEGORIES.some(c => c.name === trimmed)) {
      const nextCats = [...customCategories, trimmed];
      setCustomCategories(nextCats);
      saveMetaCache({ defaultRates, customCategories: nextCats, customPayments });
      if (GOOGLE_SCRIPT_URL && GOOGLE_SCRIPT_URL !== 'YOUR_GOOGLE_SCRIPT_URL') {
        fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_metadata', metaType: 'category', metaName: trimmed }),
        }).catch(err => console.error(err));
      }
    }
    setForm(prev => ({ ...prev, category: trimmed }));
    setIsAddingNewCategory(false);
    setNewCategoryName('');
  };

  const handleAddNewPayment = async () => {
    const trimmed = newPaymentName.trim();
    if (!trimmed) return;
    if (!customPayments.includes(trimmed) && !DEFAULT_PAYMENT_METHODS.includes(trimmed)) {
      const nextPays = [...customPayments, trimmed];
      setCustomPayments(nextPays);
      saveMetaCache({ defaultRates, customCategories, customPayments: nextPays });
      if (GOOGLE_SCRIPT_URL && GOOGLE_SCRIPT_URL !== 'YOUR_GOOGLE_SCRIPT_URL') {
        fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_metadata', metaType: 'payment', metaName: trimmed }),
        }).catch(err => console.error(err));
      }
    }
    setForm(prev => ({ ...prev, paymentMethod: trimmed }));
    setIsAddingNewPayment(false);
    setNewPaymentName('');
  };

  const evalMathExpr = (rawVal) => {
    try {
      const sanitized = safeStr(rawVal).replace(/[^0-9+\-*/().]/g, '');
      if (!sanitized) return '';
      const result = Function('"use strict";return (' + sanitized + ')')();
      if (typeof result === 'number' && !isNaN(result) && isFinite(result)) {
        return String(Number(result.toFixed(2)));
      }
      return '';
    } catch (e) {
      return '';
    }
  };

  const handleEvaluateAmount = () => {
    const evaluatedStr = evalMathExpr(form.amount);
    if (evaluatedStr !== '') {
      setForm(prev => ({ ...prev, amount: evaluatedStr }));
    }
  };

  const handleFillStatementAmount = () => {
    const evaluatedStr = evalMathExpr(form.amount);
    const targetVal = evaluatedStr !== '' ? evaluatedStr : (isNaN(parseFloat(form.amount)) ? '' : String(parseFloat(form.amount)));
    if (targetVal !== '') {
      setForm(prev => ({ ...prev, statementAmount: targetVal }));
    }
  };

  const actualAmount = useMemo(() => {
    const rawAmt = parseFloat(form.amount) || 0;
    return form.category === 'Share' ? rawAmt / 2 : rawAmt;
  }, [form.amount, form.category]);

  const calculatedHKD = useMemo(() => {
    const rate = parseFloat(form.exchangeRate) || 1;
    return (actualAmount * rate).toFixed(2);
  }, [actualAmount, form.exchangeRate]);

  const formatDateForInput = (dateStr) => {
    if (!dateStr) return todayStr;
    const str = safeStr(dateStr).trim();
    const slashOrDash = str.replace(/\//g, '-').split('-');
    if (slashOrDash.length === 3 && slashOrDash[0].length === 4) {
      const year = slashOrDash[0];
      const month = slashOrDash[1].padStart(2, '0');
      const day = slashOrDash[2].padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const year = parsed.getFullYear();
      const month = String(parsed.getMonth() + 1).padStart(2, '0');
      const day = String(parsed.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    return todayStr;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.item || !form.amount) return;

    const finalTripDate = isCustomTripDate ? customTripDate : form.tripDate;
    const rawAmt = parseFloat(form.amount) || 0;
    const sheetFormattedDate = formatDisplayDate(form.date);
    const targetId = editingId || String(Date.now());
    const effectiveAmt = form.category === 'Share' ? rawAmt / 2 : rawAmt;
    const calculatedHKDNum = Number((effectiveAmt * (parseFloat(form.exchangeRate) || 1)).toFixed(2));
    const statementNum =
      form.statementAmount !== '' && !isNaN(parseFloat(form.statementAmount))
        ? parseFloat(form.statementAmount)
        : '';

    const payloadForSheet = {
      id: targetId,
      item: form.item,
      currency: form.currency,
      amount: rawAmt,
      statementAmount: statementNum,
      exchangeRate: form.exchangeRate,
      category: form.category,
      date: sheetFormattedDate,
      paymentMethod: form.paymentMethod,
      note: form.note,
      destination: form.destination,
      tripDate: finalTripDate,
      amountHKD: calculatedHKDNum
    };

    const localExpenseItem = {
      ...payloadForSheet,
      amount: effectiveAmt
    };

    if (editingId) {
      setExpenses(prev => {
        const next = prev.map(item => (item.id === editingId ? localExpenseItem : item));
        saveExpensesCache(next);
        return next;
      });
    } else {
      setExpenses(prev => {
        const next = [localExpenseItem, ...prev];
        saveExpensesCache(next);
        return next;
      });
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem('last_currency', form.currency);
      localStorage.setItem('last_paymentMethod', form.paymentMethod);
      localStorage.setItem('last_tripDate', finalTripDate);
      localStorage.setItem('last_date', form.date);
    }

    setForm(prev => ({
      ...prev,
      item: '',
      amount: '',
      statementAmount: '',
      category: '未分類',
      note: '',
      tripDate: finalTripDate
    }));
    setEditingId(null);

    if (isCustomTripDate) {
      setIsCustomTripDate(false);
      setCustomTripDate('');
    }

    if (GOOGLE_SCRIPT_URL && GOOGLE_SCRIPT_URL !== 'YOUR_GOOGLE_SCRIPT_URL') {
      setIsSubmitting(true);
      try {
        await fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadForSheet),
        });
      } catch (err) {
        console.error('背景同步失敗:', err);
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const extractRawAmount = (item) => {
    if (item.amount === undefined || item.amount === null) return '';
    const strAmt = safeStr(item.amount).trim();
    if (strAmt.startsWith('=')) {
      const expr = strAmt.slice(1).trim();
      const parts = expr.split('/');
      return safeStr(parseFloat(parts[0]) || 0);
    }
    const numAmt = parseFloat(strAmt) || 0;
    return item.category === 'Share' ? String(Number((numAmt * 2).toFixed(4))) : String(numAmt);
  };

  const handleCopyExpenseToForm = (item, e) => {
    if (e) e.stopPropagation();
    const stmtVal =
      item.statementAmount !== '' && item.statementAmount !== undefined && item.statementAmount !== null
        ? safeStr(item.statementAmount)
        : '';

    setEditingId(null);
    setForm({
      item: safeStr(item.item),
      currency: safeStr(item.currency || 'HKD'),
      amount: extractRawAmount(item),
      statementAmount: stmtVal,
      exchangeRate: item.exchangeRate ? safeStr(item.exchangeRate) : (defaultRates[item.currency] || '1.0'),
      category: safeStr(item.category || '未分類'),
      paymentMethod: safeStr(item.paymentMethod || '現金'),
      note: safeStr(item.note),
      destination: safeStr(item.destination),
      tripDate: safeStr(item.tripDate || form.tripDate),
      date: formatDateForInput(item.date)
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditExpenseItem = (item, e) => {
    if (e) e.stopPropagation();
    const stmtVal =
      item.statementAmount !== '' && item.statementAmount !== undefined && item.statementAmount !== null
        ? safeStr(item.statementAmount)
        : '';

    setEditingId(item.id);
    setForm({
      item: safeStr(item.item),
      currency: safeStr(item.currency || 'HKD'),
      amount: extractRawAmount(item),
      statementAmount: stmtVal,
      exchangeRate: item.exchangeRate ? safeStr(item.exchangeRate) : (defaultRates[item.currency] || '1.0'),
      category: safeStr(item.category || '未分類'),
      paymentMethod: safeStr(item.paymentMethod || '現金'),
      note: safeStr(item.note),
      destination: safeStr(item.destination),
      tripDate: safeStr(item.tripDate || form.tripDate),
      date: formatDateForInput(item.date)
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setForm(prev => ({
      ...prev,
      item: '',
      amount: '',
      statementAmount: '',
      category: '未分類',
      note: ''
    }));
  };

  const toggleCategoryFilter = (categoryName) => {
    setSelectedCategories(prev => {
      if (prev.includes(categoryName)) {
        return prev.filter(c => c !== categoryName);
      } else {
        return [...prev, categoryName];
      }
    });
  };

  const filteredByTripExpenses = useMemo(() => {
    if (filterTripDate === 'ALL') return expenses;
    return expenses.filter(e => safeStr(e.tripDate).trim() === filterTripDate);
  }, [expenses, filterTripDate]);

  const finalFilteredExpenses = useMemo(() => {
    if (selectedCategories.length === 0) return filteredByTripExpenses;
    return filteredByTripExpenses.filter(e => selectedCategories.includes(e.category));
  }, [filteredByTripExpenses, selectedCategories]);

  const parseExpenseAmount = (e) => {
    let amtNum = 0;
    let origNum = 0;
    const strAmt = safeStr(e.amount);

    if (strAmt.startsWith('=')) {
      const expr = strAmt.replace('=', '');
      const parts = expr.split('/');
      origNum = parseFloat(parts[0]) || 0;
      amtNum = parts[1] ? origNum / parseFloat(parts[1]) : origNum;
    } else {
      amtNum = parseFloat(strAmt) || 0;
      origNum = e.category === 'Share' ? amtNum * 2 : amtNum;
    }

    const rate = parseFloat(e.exchangeRate) || 1;
    const hkdVal =
      e.amountHKD !== undefined && !isNaN(parseFloat(e.amountHKD)) && parseFloat(e.amountHKD) > 0
        ? parseFloat(e.amountHKD)
        : amtNum * rate;

    return { amtNum, origNum, hkdVal };
  };

  const personalExpenses = useMemo(() => {
    return filteredByTripExpenses.filter(e => e.category !== 'wiki' && e.category !== '代購');
  }, [filteredByTripExpenses]);

  const grandTotal = useMemo(() => {
    return personalExpenses.reduce((sum, e) => sum + parseExpenseAmount(e).hkdVal, 0);
  }, [personalExpenses]);

  const currentFilteredTotal = useMemo(() => {
    return finalFilteredExpenses.reduce((sum, e) => sum + parseExpenseAmount(e).hkdVal, 0);
  }, [finalFilteredExpenses]);

  const excludedItemsSummary = useMemo(() => {
    let wikiTotal = 0;
    let proxyTotal = 0;
    filteredByTripExpenses.forEach(e => {
      const { hkdVal } = parseExpenseAmount(e);
      if (e.category === 'wiki') wikiTotal += hkdVal;
      if (e.category === '代購') proxyTotal += hkdVal;
    });
    return { wikiTotal, proxyTotal };
  }, [filteredByTripExpenses]);

  const categoryData = useMemo(() => {
    const map = {};
    personalExpenses.forEach(e => {
      const cat = safeStr(e.category) || '未分類';
      map[cat] = (map[cat] || 0) + parseExpenseAmount(e).hkdVal;
    });

    return Object.entries(map)
      .map(([name, value]) => ({
        name,
        value,
        percent: grandTotal > 0 ? (value / grandTotal) * 100 : 0
      }))
      .sort((a, b) => b.value - a.value);
  }, [personalExpenses, grandTotal]);

  const totalPages = Math.max(1, Math.ceil(finalFilteredExpenses.length / itemsPerPage));
  const paginatedExpenses = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return finalFilteredExpenses.slice(start, start + itemsPerPage);
  }, [finalFilteredExpenses, currentPage]);

  const renderPieChart = () => {
    if (grandTotal === 0 || categoryData.length === 0) {
      return <p style={{ color: '#a39281', textAlign: 'center', margin: '20px 0', fontSize: '13px' }}>尚無消費數據</p>;
    }

    let cumulativePercent = 0;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', marginTop: '16px' }}>
        <svg viewBox="-1 -1 2 2" style={{ transform: 'rotate(-90deg)', width: '140px', height: '140px', borderRadius: '50%' }}>
          {categoryData.map((slice, i) => {
            const startAngle = cumulativePercent * 2 * Math.PI;
            cumulativePercent += slice.percent / 100;
            const endAngle = cumulativePercent * 2 * Math.PI;

            const x1 = Math.cos(startAngle);
            const y1 = Math.sin(startAngle);
            const x2 = Math.cos(endAngle);
            const y2 = Math.sin(endAngle);

            const largeArcFlag = slice.percent > 50 ? 1 : 0;

            if (slice.percent >= 99.99) {
              return <circle key={i} cx="0" cy="0" r="1" fill={WOOD_COLORS[i % WOOD_COLORS.length]} />;
            }

            const pathData = `M 0 0 L ${x1} ${y1} A 1 1 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
            return (
              <path key={i} d={pathData} fill={WOOD_COLORS[i % WOOD_COLORS.length]}>
                <title>{`${slice.name}: HKD $${slice.value.toFixed(2)} (${slice.percent.toFixed(1)}%)`}</title>
              </path>
            );
          })}
        </svg>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', width: '100%' }}>
          {categoryData.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', background: '#efe9e0', padding: '4px 10px', borderRadius: '20px' }}>
              <span style={{ width: '8px', height: '8px', backgroundColor: WOOD_COLORS[i % WOOD_COLORS.length], borderRadius: '50%' }}></span>
              <span style={{ color: '#4a3525', fontWeight: '500' }}>{item.name}</span>
              <span style={{ color: '#7c6a58' }}>${item.value.toFixed(0)} ({item.percent.toFixed(0)}%)</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const inputStyle = {
    padding: '12px 14px',
    borderRadius: '10px',
    border: '1px solid #e2d7c7',
    backgroundColor: '#ffffff',
    width: '100%',
    boxSizing: 'border-box',
    fontSize: '14px',
    color: '#3d2b1f',
    outline: 'none'
  };

  const getCategoryIcon = (catName) => {
    const found = allCategories.find(c => c.name === catName);
    return found ? found.icon : '🏷️';
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f6f3ed', padding: '16px 12px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ maxWidth: '520px', margin: '0 auto' }}>

        <div style={{ textAlign: 'center', margin: '10px 0 20px 0' }}>
          <h1 style={{ fontSize: '20px', fontWeight: '700', color: '#4a3525', letterSpacing: '-0.02em', margin: 0 }}>
            ☕ 旅行與消費記帳
          </h1>
          <p style={{ fontSize: '12px', color: '#8c7663', marginTop: '4px' }}>溫暖木質風格 • 輕鬆紀錄每筆花費</p>
        </div>

        <form onSubmit={handleSubmit} style={{ backgroundColor: '#fdfbf7', padding: '20px', borderRadius: '20px', marginBottom: '20px', boxShadow: '0 4px 15px rgba(92, 64, 51, 0.05)', border: editingId ? '2px solid #a0522d' : '1px solid #ece4d8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '600', color: '#4a3525' }}>
              {editingId ? '✏️ 編輯消費紀錄' : '✍️ 新增消費紀錄'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={cancelEditing}
                style={{ background: 'none', border: 'none', color: '#a0522d', fontSize: '12px', cursor: 'pointer', textDecoration: 'underline' }}
              >
                取消編輯 (轉為新增)
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <input placeholder="項目名稱 (例如: 咖啡 / 門票)" value={form.item} onChange={e => setForm({...form, item: e.target.value})} required style={inputStyle} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '10px' }}>
              <select value={form.currency} onChange={e => handleCurrencyChange(e.target.value)} style={inputStyle}>
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="text"
                  placeholder="金額 (支援 100+50)"
                  value={form.amount}
                  onChange={e => setForm({...form, amount: e.target.value})}
                  required
                  style={{ ...inputStyle, flex: 1 }}
                />
                <button
                  type="button"
                  onClick={handleEvaluateAmount}
                  title="計算結果"
                  style={{ background: '#e2d7c7', border: 'none', borderRadius: '10px', padding: '0 10px', fontWeight: 'bold', color: '#4a3525', cursor: 'pointer' }}
                >
                  =
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                type="text"
                inputMode="decimal"
                placeholder="帳單金額 (選填，可手動輸入或按右側帶入)"
                value={form.statementAmount}
                onChange={e => setForm({...form, statementAmount: e.target.value})}
                style={{ ...inputStyle, flex: 1 }}
              />
              <button
                type="button"
                onClick={handleFillStatementAmount}
                title="將金額欄數值放入帳單金額"
                style={{
                  background: '#efe9e0',
                  border: '1px solid #d2b48c',
                  borderRadius: '10px',
                  padding: '10px 10px',
                  fontSize: '12px',
                  fontWeight: '600',
                  color: '#5c4033',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                帶入金額
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', alignItems: 'center' }}>
              <input type="number" step="0.0001" placeholder="匯率" value={form.exchangeRate} onChange={e => setForm({...form, exchangeRate: e.target.value})} style={inputStyle} />
              <div style={{ backgroundColor: '#f5efe6', border: '1px solid #e0d5c1', padding: '10px', borderRadius: '10px', fontWeight: '600', fontSize: '12px', color: '#735238', textAlign: 'center' }}>
                折合 HKD ${calculatedHKD}
                {form.category === 'Share' && (
                  <span style={{ display: 'block', fontSize: '10px', color: '#a0522d', marginTop: '2px' }}>
                    (寫入公式: ={parseFloat(form.amount || 0)}/2)
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <select
                  value={isAddingNewCategory ? 'ADD_NEW' : form.category}
                  onChange={e => {
                    if (e.target.value === 'ADD_NEW') {
                      setIsAddingNewCategory(true);
                    } else {
                      setIsAddingNewCategory(false);
                      setForm({...form, category: e.target.value});
                    }
                  }}
                  style={inputStyle}
                >
                  {allCategories.map(c => (
                    <option key={c.name} value={c.name}>{c.icon} {c.name}</option>
                  ))}
                  <option value="ADD_NEW">➕ + 新增自訂類別...</option>
                </select>

                {isAddingNewCategory && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      placeholder="新類別名稱"
                      value={newCategoryName}
                      onChange={e => setNewCategoryName(e.target.value)}
                      style={{ ...inputStyle, padding: '8px' }}
                    />
                    <button
                      type="button"
                      onClick={handleAddNewCategory}
                      style={{ background: '#5c4033', color: '#fff', border: 'none', borderRadius: '8px', padding: '0 10px', cursor: 'pointer', fontSize: '12px', whiteSpace: 'nowrap' }}
                    >
                      確定
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <select
                  value={isAddingNewPayment ? 'ADD_NEW' : form.paymentMethod}
                  onChange={e => {
                    if (e.target.value === 'ADD_NEW') {
                      setIsAddingNewPayment(true);
                    } else {
                      setIsAddingNewPayment(false);
                      setForm({...form, paymentMethod: e.target.value});
                    }
                  }}
                  style={inputStyle}
                >
                  {allPaymentMethods.map(p => <option key={p} value={p}>💳 {p}</option>)}
                  <option value="ADD_NEW">➕ + 新增付款方式...</option>
                </select>

                {isAddingNewPayment && (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      placeholder="新付款方式"
                      value={newPaymentName}
                      onChange={e => setNewPaymentName(e.target.value)}
                      style={{ ...inputStyle, padding: '8px' }}
                    />
                    <button
                      type="button"
                      onClick={handleAddNewPayment}
                      style={{ background: '#5c4033', color: '#fff', border: 'none', borderRadius: '8px', padding: '0 10px', cursor: 'pointer', fontSize: '12px', whiteSpace: 'nowrap' }}
                    >
                      確定
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <select
                value={isCustomTripDate ? 'NEW' : form.tripDate}
                onChange={e => {
                  if (e.target.value === 'NEW') {
                    setIsCustomTripDate(true);
                  } else {
                    setIsCustomTripDate(false);
                    setForm({...form, tripDate: e.target.value});
                  }
                }}
                style={inputStyle}
              >
                <option value="">🗓️ 選擇旅程日期...</option>
                {uniqueTripDates.map(d => <option key={d} value={d}>{d}</option>)}
                <option value="NEW">+ 新增旅程日期 (手動輸入)</option>
              </select>

              {isCustomTripDate && (
                <input
                  placeholder="旅程區間 (例如: 2026/08/05-2026/08/09)"
                  value={customTripDate}
                  onChange={e => setCustomTripDate(e.target.value)}
                  required
                  style={{ ...inputStyle, borderColor: '#8c6d58' }}
                />
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                <input type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})} style={{ ...inputStyle, flex: 1 }} />
                <button
                  type="button"
                  onClick={() => setForm(prev => ({ ...prev, date: todayStr }))}
                  title="跳至今天"
                  style={{ background: '#e2d7c7', border: 'none', borderRadius: '8px', padding: '8px 8px', fontSize: '11px', color: '#4a3525', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  今天
                </button>
              </div>
              <input placeholder="目的地 (例如: 京都)" value={form.destination} onChange={e => setForm({...form, destination: e.target.value})} style={inputStyle} />
            </div>

            <input placeholder="備註 (選填)" value={form.note} onChange={e => setForm({...form, note: e.target.value})} style={inputStyle} />

            <button
              type="submit"
              style={{
                padding: '14px',
                background: editingId ? '#a0522d' : '#5c4033',
                color: '#ffffff',
                border: 'none',
                borderRadius: '12px',
                cursor: 'pointer',
                fontWeight: '600',
                fontSize: '15px',
                marginTop: '4px',
                boxShadow: '0 4px 12px rgba(92, 64, 51, 0.2)',
                transition: 'all 0.2s'
              }}
            >
              {isSubmitting ? '同步至雲端中...' : editingId ? '💾 覆蓋並更新此筆紀錄' : '記錄並同步至 Google Sheet'}
            </button>
          </div>
        </form>

        <div style={{
          backgroundColor: '#f5efe6',
          border: '1px solid #e6dcce',
          color: '#4a3525',
          padding: '20px',
          borderRadius: '20px',
          marginBottom: '20px',
          boxShadow: '0 4px 15px rgba(92, 64, 51, 0.04)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '13px', color: '#7c6a58', fontWeight: '600' }}>📊 消費總覽與分析</span>
            <select
              value={filterTripDate}
              onChange={e => handleFilterTripDateChange(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #d4c5b3',
                background: '#ffffff',
                color: '#4a3525',
                fontSize: '12px',
                outline: 'none'
              }}
            >
              <option value="ALL">全部行程總計</option>
              {uniqueTripDates.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <div style={{ fontSize: '12px', color: '#8c7663' }}>
              {filterTripDate === 'ALL' ? '個人開支總計' : `行程 [${filterTripDate}] 個人花費`}
            </div>
            <div style={{ fontSize: '28px', fontWeight: '800', color: '#5c4033', marginTop: '2px', letterSpacing: '-0.03em' }}>
              HKD ${grandTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>

          <div style={{ backgroundColor: '#ffffff', padding: '12px 14px', borderRadius: '12px', border: '1px solid #e8dec8' }}>
            <div style={{ fontSize: '12px', color: '#8c7663', fontWeight: '600', marginBottom: '6px' }}>
              🛍️ 獨立小計
            </div>
            <div style={{ display: 'flex', gap: '20px', fontSize: '12px', color: '#4a3525' }}>
              <span>wiki: <strong>${excludedItemsSummary.wikiTotal.toFixed(1)}</strong></span>
              <span>代購: <strong>${excludedItemsSummary.proxyTotal.toFixed(1)}</strong></span>
            </div>
          </div>

          <div style={{ borderTop: '1px solid #e0d5c1', marginTop: '16px', paddingTop: '12px' }}>
            <div style={{ fontSize: '12px', textAlign: 'center', color: '#8c7663' }}>🏷️ 個人類別消費佔比</div>
            {renderPieChart()}
          </div>
        </div>

        <div style={{ backgroundColor: '#fdfbf7', padding: '20px', borderRadius: '20px', boxShadow: '0 4px 15px rgba(92, 64, 51, 0.05)', border: '1px solid #ece4d8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '600', color: '#4a3525' }}>📋 消費明細 ({finalFilteredExpenses.length})</h3>
              <div style={{ fontSize: '12px', color: '#a0522d', fontWeight: '600', marginTop: '2px' }}>
                當前篩選小計: HKD ${currentFilteredTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>
            <button
              onClick={fetchFromGoogleSheet}
              disabled={isLoading}
              style={{ padding: '6px 12px', background: '#efe9e0', color: '#5c4033', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: '500' }}
            >
              {isLoading ? '同步中...' : '🔄 重新整理'}
            </button>
          </div>

          <div style={{ marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px dashed #e2d7c7' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#8c7663', fontWeight: '600' }}>🔍 依類別篩選 (點擊可多選)：</span>
              {selectedCategories.length > 0 && (
                <button
                  onClick={() => setSelectedCategories([])}
                  style={{ background: 'none', border: 'none', color: '#a0522d', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}
                >
                  清除重設
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {allCategories.map(cat => {
                const isSelected = selectedCategories.includes(cat.name);
                return (
                  <button
                    key={cat.name}
                    onClick={() => toggleCategoryFilter(cat.name)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '11px',
                      fontWeight: isSelected ? '600' : 'normal',
                      border: isSelected ? '1px solid #5c4033' : '1px solid #e2d7c7',
                      backgroundColor: isSelected ? '#5c4033' : '#ffffff',
                      color: isSelected ? '#ffffff' : '#4a3525',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {cat.icon} {cat.name} {isSelected && '✓'}
                  </button>
                );
              })}
            </div>
          </div>

          <p style={{ fontSize: '11px', color: '#a39281', margin: '-4px 0 12px 0' }}>💡 提示：點擊卡片快速「複製」發票，點右側 ✏️ 圖示進入「編輯覆蓋」。</p>

          {isLoading && expenses.length === 0 ? (
            <p style={{ color: '#a39281', textAlign: 'center', padding: '20px 0', fontSize: '13px' }}>資料同步中...</p>
          ) : finalFilteredExpenses.length === 0 ? (
            <p style={{ color: '#a39281', textAlign: 'center', padding: '20px 0', fontSize: '13px' }}>該篩選條件下無消費紀錄</p>
          ) : (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {paginatedExpenses.map((e, idx) => {
                  const { amtNum, origNum, hkdVal } = parseExpenseAmount(e);
                  const isShare = e.category === 'Share';

                  return (
                    <div
                      key={e.id || idx}
                      onClick={(evt) => handleCopyExpenseToForm(e, evt)}
                      title="點擊以複製此筆資料到新增表單"
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        backgroundColor: editingId === e.id ? '#fdf3e7' : '#ffffff',
                        border: editingId === e.id ? '2px solid #a0522d' : '1px solid #eee6db',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease-in-out'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '14px', flexShrink: 0 }}>{getCategoryIcon(e.category)}</span>
                          <strong style={{ fontSize: '14px', color: '#3d2b1f', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {e.item} {editingId === e.id && '✏️ (編輯中)'}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#8c7663', flexWrap: 'wrap' }}>
                          <span>{formatDisplayDate(e.date)}</span>
                          <span>•</span>
                          <span style={{ backgroundColor: '#efe9e0', color: '#5c4033', padding: '1px 6px', borderRadius: '4px' }}>{e.category}</span>
                          <span style={{ backgroundColor: '#f5efe6', color: '#735238', padding: '1px 6px', borderRadius: '4px' }}>{e.paymentMethod}</span>
                          {e.destination && <span>• {e.destination}</span>}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '15px', fontWeight: '700', color: e.category === 'wiki' || e.category === '代購' ? '#b85e32' : '#5c4033' }}>
                            HKD ${hkdVal.toFixed(2)}
                          </div>
                          <div style={{ fontSize: '11px', color: '#a39281' }}>
                            {isShare ? (
                              `${e.currency} $${amtNum.toFixed(2)} (原價 ${e.currency} $${origNum.toFixed(2)})`
                            ) : (
                              `${e.currency} $${amtNum.toFixed(2)}`
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(evt) => handleEditExpenseItem(e, evt)}
                          title="修改覆蓋此筆紀錄"
                          style={{
                            padding: '6px 8px',
                            borderRadius: '8px',
                            border: '1px solid #d2b48c',
                            backgroundColor: '#f5efe6',
                            color: '#5c4033',
                            fontSize: '12px',
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                        >
                          ✏️
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginTop: '20px' }}>
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2d7c7', background: currentPage === 1 ? '#f6f3ed' : '#ffffff', color: '#5c4033', fontSize: '12px', cursor: currentPage === 1 ? 'not-allowed' : 'pointer' }}
                  >
                    ◀ 上一頁
                  </button>
                  <span style={{ fontSize: '12px', color: '#7c6a58' }}>第 {currentPage} / {totalPages} 頁</span>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #e2d7c7', background: currentPage === totalPages ? '#f6f3ed' : '#ffffff', color: '#5c4033', fontSize: '12px', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer' }}
                  >
                    下一頁 ▶
                  </button>
                </div>
              )}
            </>
          )}
        </div>

      </div>
    </div>
  );
}

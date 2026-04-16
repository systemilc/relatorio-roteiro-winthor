import React, { useState, useMemo, useCallback, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { 
  Upload, 
  FileSpreadsheet, 
  Download, 
  Filter, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Calendar,
  Search,
  ChevronRight,
  Table as TableIcon,
  RefreshCcw,
  Plus,
  Trash2,
  Settings2,
  Lock,
  LogOut
} from 'lucide-react';
import { format, parse, startOfMonth, endOfMonth, eachMonthOfInterval, getMonth } from 'date-fns';
import { cn } from './lib/utils';
import { Login } from './components/Login';
import { Admin } from './components/Admin';

// --- Types ---

interface RoteiroRow {
  CODSUPERVISOR: string | number;
  SUPERVISOR: string;
  CODUSUR: string | number;
  RCA: string;
  CLIENTE_BASE: string | number;
  CLIENTE: string;
  FANTASIA: string;
  CNPJ: string;
  RAMO: string;
  MUNICENT: string;
}

interface VendaRow {
  DTPED: string | number | Date;
  CODCLI: string | number;
  REAL_FIN_MOV: string | number;
  [key: string]: any;
}

interface ProcessedMonth {
  monthName: string;
  monthKey: string; // YYYY-MM
  value: number;
  percentage: number;
}

interface ProcessedRow extends RoteiroRow {
  months: Record<string, ProcessedMonth>;
  totalPeriod: number;
}

type FilterOperator = 
  | 'EQUALS' 
  | 'NOT_EQUALS' 
  | 'GREATER_THAN' 
  | 'LESS_THAN' 
  | 'GREATER_OR_EQUAL' 
  | 'LESS_OR_EQUAL' 
  | 'BETWEEN' 
  | 'CONTAINS' 
  | 'STARTS_WITH';

interface FilterCondition {
  id: string;
  column: string;
  operator: FilterOperator;
  value: string;
  value2?: string;
}

// --- Constants ---

const MONTHS_PT = [
  'JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO',
  'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'
];

export default function App() {
  // Authentication state
  const [token, setToken] = useState<string | null>(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  });
  const [currentUser, setCurrentUser] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      const user = localStorage.getItem('user');
      return user ? JSON.parse(user) : null;
    }
    return null;
  });
  const [showAdmin, setShowAdmin] = useState(false);
  const [validatingToken, setValidatingToken] = useState(!!token);

  // Validate token on mount
  useEffect(() => {
    if (token) {
      validateToken();
    } else {
      setValidatingToken(false);
    }
  }, []);

  const API_URL = import.meta.env.VITE_API_URL || '';

  const validateToken = async () => {
    try {
      const response = await fetch(`${API_URL}/api/validate`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        handleLogout();
        return;
      }

      const data = await response.json();
      setCurrentUser(data.user);
      localStorage.setItem('user', JSON.stringify(data.user));
    } catch (err) {
      console.error('Token validation error:', err);
      handleLogout();
    } finally {
      setValidatingToken(false);
    }
  };

  const handleLoginSuccess = (newToken: string, user: any) => {
    setToken(newToken);
    setCurrentUser(user);
    setShowAdmin(false);
  };

  const handleLogout = () => {
    setToken(null);
    setCurrentUser(null);
    setShowAdmin(false);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  };

  // Show loading screen while validating token
  if (validatingToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          <p className="text-slate-600 font-medium">Validando acesso...</p>
        </div>
      </div>
    );
  }

  // Show login if no token
  if (!token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // Show admin panel if requested and user is admin
  if (showAdmin && currentUser?.isAdmin) {
    return <Admin token={token} onLogout={handleLogout} currentUser={currentUser} />;
  }

  // Show main app
  return <AppContent token={token} currentUser={currentUser} onLogout={handleLogout} onShowAdmin={() => setShowAdmin(true)} />;
}

interface AppContentProps {
  token: string;
  currentUser: any;
  onLogout: () => void;
  onShowAdmin: () => void;
}

function AppContent({ token, currentUser, onLogout, onShowAdmin }: AppContentProps) {
  const [roteiroData, setRoteiroData] = useState<RoteiroRow[]>([]);
  const [vendasData, setVendasData] = useState<VendaRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [startMonth, setStartMonth] = useState<string>(() => format(new Date(), 'yyyy-MM'));
  const [endMonth, setEndMonth] = useState<string>(() => format(new Date(), 'yyyy-MM'));
  
  const [searchTerm, setSearchTerm] = useState('');
  const [showDuplicatesOnly, setShowDuplicatesOnly] = useState(false);
  
  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 50;

  // Advanced Filters State
  const [activeFilters, setActiveFilters] = useState<FilterCondition[]>([]);
  const [newFilterColumn, setNewFilterColumn] = useState('');
  const [newFilterOperator, setNewFilterOperator] = useState<FilterOperator>('EQUALS');
  const [newFilterValue, setNewFilterValue] = useState('');
  const [newFilterValue2, setNewFilterValue2] = useState('');

  // Get available columns from vendasData
  const vendasColumns = useMemo(() => {
    if (vendasData.length === 0) return [];
    return Object.keys(vendasData[0]).filter(key => key !== 'parsedDate' && key !== 'parsedValue');
  }, [vendasData]);

  const addFilter = () => {
    if (!newFilterColumn) return;
    const newFilter: FilterCondition = {
      id: Math.random().toString(36).substr(2, 9),
      column: newFilterColumn,
      operator: newFilterOperator,
      value: newFilterValue,
      value2: newFilterOperator === 'BETWEEN' ? newFilterValue2 : undefined
    };
    setActiveFilters([...activeFilters, newFilter]);
    setNewFilterValue('');
    setNewFilterValue2('');
  };

  const removeFilter = (id: string) => {
    setActiveFilters(activeFilters.filter(f => f.id !== id));
  };

  // Identify duplicate customers across different RCAs
  const duplicateClientIds = useMemo(() => {
    const clientToRcas = new Map<string | number, Set<string | number>>();
    roteiroData.forEach(row => {
      const clientId = row.CLIENTE_BASE;
      const rcaId = row.CODUSUR;
      if (!clientToRcas.has(clientId)) {
        clientToRcas.set(clientId, new Set());
      }
      clientToRcas.get(clientId)!.add(rcaId);
    });

    const duplicates = new Set<string | number>();
    clientToRcas.forEach((rcas, clientId) => {
      if (rcas.size > 1) {
        duplicates.add(clientId);
      }
    });
    return duplicates;
  }, [roteiroData]);

  // Clear state if it seems corrupted
  const handleReset = () => {
    setRoteiroData([]);
    setVendasData([]);
    setError(null);
    setSearchTerm('');
    setActiveFilters([]);
  };

  // --- File Handling ---

  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>, type: 'roteiro' | 'vendas') => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError(null);

    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: '' }) as any[];

      if (type === 'roteiro') {
        setRoteiroData(jsonData);
      } else {
        setVendasData(jsonData);
      }
    } catch (err) {
      console.error(err);
      setError(`Erro ao ler o arquivo de ${type === 'roteiro' ? 'roteiro' : 'vendas'}. Verifique se o arquivo está corrompido ou em formato inválido.`);
    } finally {
      setLoading(false);
      // Reset input
      e.target.value = '';
    }
  }, []);

  // --- Processing Logic ---

  const processedData = useMemo(() => {
    try {
      if (!roteiroData || roteiroData.length === 0) return [];

      const startParsed = parse(startMonth, 'yyyy-MM', new Date());
      const endParsed = parse(endMonth, 'yyyy-MM', new Date());

      if (isNaN(startParsed.getTime()) || isNaN(endParsed.getTime())) return [];

      const start = startOfMonth(startParsed);
      const end = endOfMonth(endParsed);
      
      if (start > end) return [];

      const intervalMonths = eachMonthOfInterval({ start, end });
      const monthKeys = intervalMonths.map(m => format(m, 'yyyy-MM'));

      // Apply Advanced Filters to vendasData
      let filteredVendas = vendasData;
      if (activeFilters.length > 0) {
        filteredVendas = vendasData.filter(v => {
          return activeFilters.every(filter => {
            const cellValue = v[filter.column];
            const val1 = filter.value;
            const val2 = filter.value2;

            const nCell = Number(cellValue);
            const nVal1 = Number(val1);
            const nVal2 = Number(val2);
            const isNumeric = !isNaN(nCell) && !isNaN(nVal1);

            switch (filter.operator) {
              case 'EQUALS':
                return String(cellValue).toLowerCase() === val1.toLowerCase();
              case 'NOT_EQUALS':
                return String(cellValue).toLowerCase() !== val1.toLowerCase();
              case 'GREATER_THAN':
                return isNumeric ? nCell > nVal1 : String(cellValue) > val1;
              case 'LESS_THAN':
                return isNumeric ? nCell < nVal1 : String(cellValue) < val1;
              case 'GREATER_OR_EQUAL':
                return isNumeric ? nCell >= nVal1 : String(cellValue) >= val1;
              case 'LESS_OR_EQUAL':
                return isNumeric ? nCell <= nVal1 : String(cellValue) <= val1;
              case 'BETWEEN':
                if (isNumeric && !isNaN(nVal2)) {
                  return nCell >= nVal1 && nCell <= nVal2;
                }
                return String(cellValue) >= val1 && String(cellValue) <= (val2 || '');
              case 'CONTAINS':
                return String(cellValue).toLowerCase().includes(val1.toLowerCase());
              case 'STARTS_WITH':
                return String(cellValue).toLowerCase().startsWith(val1.toLowerCase());
              default:
                return true;
            }
          });
        });
      }

      // 1. Pre-aggregate sales for O(1) lookup
      const totalSalesPerMonth: Record<string, number> = {};
      const clientSalesLookup = new Map<string, number>(); // key: "CODCLI|monthKey"
      
      monthKeys.forEach(key => (totalSalesPerMonth[key] = 0));

      filteredVendas.forEach(v => {
        let date: Date | null = null;
        try {
          if (v.DTPED) {
            if (typeof v.DTPED === 'number') {
              date = new Date((v.DTPED - 25569) * 86400 * 1000);
            } else if (v.DTPED instanceof Date) {
              date = v.DTPED;
            } else if (typeof v.DTPED === 'string') {
              if (v.DTPED.includes('/')) {
                const parts = v.DTPED.split('/');
                if (parts.length === 3) {
                  const day = parseInt(parts[0], 10);
                  const month = parseInt(parts[1], 10) - 1;
                  const year = parseInt(parts[2], 10);
                  if (!isNaN(day) && !isNaN(month) && !isNaN(year)) date = new Date(year, month, day);
                }
              }
              if (!date || isNaN(date.getTime())) {
                const fallbackDate = new Date(v.DTPED);
                if (!isNaN(fallbackDate.getTime())) date = fallbackDate;
              }
            }
          }
        } catch (e) { date = null; }

        if (date && !isNaN(date.getTime())) {
          const monthKey = format(date, 'yyyy-MM');
          if (totalSalesPerMonth[monthKey] !== undefined) {
            let value = 0;
            try {
              if (typeof v.REAL_FIN_MOV === 'string') {
                value = parseFloat(v.REAL_FIN_MOV.replace(',', '.'));
              } else {
                value = Number(v.REAL_FIN_MOV || 0);
              }
            } catch (e) { value = 0; }
            
            const val = isNaN(value) ? 0 : value;
            totalSalesPerMonth[monthKey] += val;
            
            const lookupKey = `${v.CODCLI}|${monthKey}`;
            clientSalesLookup.set(lookupKey, (clientSalesLookup.get(lookupKey) || 0) + val);
          }
        }
      });

      // 2. Process each client from roteiro using the lookup map
      const results: ProcessedRow[] = roteiroData.map(client => {
        const clientMonths: Record<string, ProcessedMonth> = {};
        let totalPeriod = 0;

        monthKeys.forEach(key => {
          const monthDate = parse(key, 'yyyy-MM', new Date());
          const monthName = MONTHS_PT[getMonth(monthDate)];
          
          const clientSalesInMonth = clientSalesLookup.get(`${client.CLIENTE_BASE}|${key}`) || 0;
          const totalMonthSales = totalSalesPerMonth[key] || 0;
          const percentage = totalMonthSales > 0 ? (clientSalesInMonth / totalMonthSales) * 100 : 0;

          clientMonths[key] = {
            monthName,
            monthKey: key,
            value: clientSalesInMonth,
            percentage
          };
          
          totalPeriod += clientSalesInMonth;
        });

        return {
          ...client,
          months: clientMonths,
          totalPeriod
        };
      });

      return results;
    } catch (err) {
      console.error('Error processing data:', err);
      return [];
    }
  }, [roteiroData, vendasData, startMonth, endMonth, activeFilters]);

  const filteredData = useMemo(() => {
    try {
      let data = processedData;
      
      if (showDuplicatesOnly) {
        data = data.filter(row => duplicateClientIds.has(row.CLIENTE_BASE));
      }

      if (searchTerm) {
        const lowerSearch = searchTerm.toLowerCase();
        data = data.filter(row => 
          (row.CLIENTE && String(row.CLIENTE).toLowerCase().includes(lowerSearch)) ||
          (row.FANTASIA && String(row.FANTASIA).toLowerCase().includes(lowerSearch)) ||
          String(row.CLIENTE_BASE).includes(lowerSearch) ||
          (row.CNPJ && String(row.CNPJ).includes(lowerSearch)) ||
          (row.RCA && String(row.RCA).toLowerCase().includes(lowerSearch))
        );
      }

      return data;
    } catch (e) {
      return processedData;
    }
  }, [processedData, searchTerm, showDuplicatesOnly, duplicateClientIds]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * rowsPerPage;
    return filteredData.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredData, currentPage]);

  const totalPages = Math.ceil(filteredData.length / rowsPerPage);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, showDuplicatesOnly, activeFilters, startMonth, endMonth]);

  // --- Export ---

  const handleExport = () => {
    try {
      if (filteredData.length === 0) return;

      const startParsed = parse(startMonth, 'yyyy-MM', new Date());
      const endParsed = parse(endMonth, 'yyyy-MM', new Date());

      if (isNaN(startParsed.getTime()) || isNaN(endParsed.getTime())) return;

      const start = startOfMonth(startParsed);
      const end = endOfMonth(endParsed);
      const intervalMonths = eachMonthOfInterval({ start, end });
      const monthKeys = intervalMonths.map(m => format(m, 'yyyy-MM'));

      const exportData = filteredData.map(row => {
        const base: any = {
          'CODSUPERVISOR': row.CODSUPERVISOR,
          'SUPERVISOR': row.SUPERVISOR,
          'CODUSUR': row.CODUSUR,
          'RCA': row.RCA,
          'CLIENTE_BASE': row.CLIENTE_BASE,
          'CLIENTE': row.CLIENTE,
          'FANTASIA': row.FANTASIA,
          'CNPJ': row.CNPJ,
          'RAMO': row.RAMO,
          'MUNICENT': row.MUNICENT,
        };

        monthKeys.forEach(key => {
          const m = row.months[key];
          base[`${m.monthName} (R$)`] = m.value;
          base[`${m.monthName} (%)`] = m.percentage.toFixed(2) + '%';
        });

        base['TOTAL PERÍODO'] = row.totalPeriod;
        return base;
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Resumo de Vendas");
      XLSX.writeFile(wb, `Resumo_Vendas_${startMonth}_a_${endMonth}.xlsx`);
    } catch (err) {
      console.error(err);
      alert('Erro ao exportar arquivo. Verifique os dados.');
    }
  };

  // --- Render Helpers ---

  const monthKeys = useMemo(() => {
    try {
      const startParsed = parse(startMonth, 'yyyy-MM', new Date());
      const endParsed = parse(endMonth, 'yyyy-MM', new Date());

      if (isNaN(startParsed.getTime()) || isNaN(endParsed.getTime())) return [];

      const start = startOfMonth(startParsed);
      const end = endOfMonth(endParsed);
      if (start > end) return [];
      return eachMonthOfInterval({ start, end }).map(m => format(m, 'yyyy-MM'));
    } catch (e) {
      return [];
    }
  }, [startMonth, endMonth]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <FileSpreadsheet className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">GERADOR DE RELATÓRIOS ROTEIRO WINTHOR</h1>
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Performance Analytics</p>
          </div>
        </div>
        
        <div className="flex items-center gap-4">
          {roteiroData.length > 0 && (
            <button
              onClick={() => setShowDuplicatesOnly(!showDuplicatesOnly)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-all shadow-sm active:scale-95",
                showDuplicatesOnly 
                  ? "bg-amber-500 hover:bg-amber-600 text-white" 
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              )}
            >
              <AlertCircle className="w-4 h-4" />
              {showDuplicatesOnly ? "Ver Todos Clientes" : "Ver Clientes Duplicados"}
            </button>
          )}
          {(roteiroData.length > 0 || vendasData.length > 0) && (
            <button
              onClick={handleReset}
              className="flex items-center gap-2 text-slate-500 hover:text-red-600 px-3 py-2 rounded-lg font-medium transition-all"
              title="Limpar todos os dados"
            >
              <RefreshCcw className="w-4 h-4" />
              Limpar
            </button>
          )}
          {filteredData.length > 0 && (
            <button
              onClick={handleExport}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-medium transition-all shadow-sm active:scale-95"
            >
              <Download className="w-4 h-4" />
              Exportar Excel
            </button>
          )}
          
          {/* User Menu */}
          <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
            <span className="text-xs text-slate-500 font-medium">{currentUser?.username}</span>
            {currentUser?.isAdmin && (
              <button
                onClick={onShowAdmin}
                className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-all text-sm"
                title="Administração"
              >
                <Lock className="w-4 h-4" />
                Admin
              </button>
            )}
            <button
              onClick={onLogout}
              className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:bg-red-100 hover:text-red-700 rounded-lg font-medium transition-all text-sm"
              title="Sair"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-[1600px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar / Controls */}
        <aside className="lg:col-span-3 space-y-6">
          {/* Upload Section */}
          <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Upload className="w-4 h-4 text-indigo-500" />
              Upload de Planilhas
            </h2>
            
            <div className="space-y-3">
              <div className="relative group">
                <label className={cn(
                  "flex flex-col items-center justify-center w-full h-24 border-2 border-dashed rounded-lg cursor-pointer transition-all",
                  roteiroData.length > 0 ? "border-green-200 bg-green-50" : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                )}>
                  <div className="flex flex-col items-center justify-center pt-2 pb-2 text-center px-2">
                    {roteiroData.length > 0 ? (
                      <CheckCircle2 className="w-6 h-6 text-green-500 mb-1" />
                    ) : (
                      <Upload className="w-6 h-6 text-slate-400 mb-1" />
                    )}
                    <p className="text-[10px] text-slate-500 font-bold uppercase">BASE DE CLIENTES</p>
                    <p className="text-[9px] text-slate-400">{roteiroData.length > 0 ? `${roteiroData.length} registros` : 'Excel ou CSV'}</p>
                  </div>
                  <input type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={(e) => handleFileUpload(e, 'roteiro')} />
                </label>
              </div>

              <div className="relative group">
                <label className={cn(
                  "flex flex-col items-center justify-center w-full h-24 border-2 border-dashed rounded-lg cursor-pointer transition-all",
                  vendasData.length > 0 ? "border-green-200 bg-green-50" : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                )}>
                  <div className="flex flex-col items-center justify-center pt-2 pb-2 text-center px-2">
                    {vendasData.length > 0 ? (
                      <CheckCircle2 className="w-6 h-6 text-green-500 mb-1" />
                    ) : (
                      <Upload className="w-6 h-6 text-slate-400 mb-1" />
                    )}
                    <p className="text-[10px] text-slate-500 font-bold uppercase">BASE DE VENDAS</p>
                    <p className="text-[9px] text-slate-400">{vendasData.length > 0 ? `${vendasData.length} registros` : 'Excel ou CSV'}</p>
                  </div>
                  <input type="file" className="hidden" accept=".xlsx, .xls, .csv" onChange={(e) => handleFileUpload(e, 'vendas')} />
                </label>
              </div>
            </div>
          </section>

          {/* Filters Section */}
          <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Filter className="w-4 h-4 text-indigo-500" />
              Filtros de Período
            </h2>
            
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Mês Inicial</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="month" 
                    value={startMonth}
                    onChange={(e) => setStartMonth(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-500 uppercase">Mês Final</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input 
                    type="month" 
                    value={endMonth}
                    onChange={(e) => setEndMonth(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Advanced Filters Section */}
          <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-indigo-500" />
              Filtros Avançados (Vendas)
            </h2>
            
            <div className="space-y-3">
              <div className="space-y-2">
                <select 
                  value={newFilterColumn}
                  onChange={(e) => setNewFilterColumn(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">Selecionar Coluna...</option>
                  {vendasColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </select>

                <select 
                  value={newFilterOperator}
                  onChange={(e) => setNewFilterOperator(e.target.value as FilterOperator)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="EQUALS">IGUAL A</option>
                  <option value="NOT_EQUALS">DIFERENTE DE</option>
                  <option value="GREATER_THAN">MAIOR QUE</option>
                  <option value="LESS_THAN">MENOR QUE</option>
                  <option value="GREATER_OR_EQUAL">MAIOR OU IGUAL A</option>
                  <option value="LESS_OR_EQUAL">MENOR OU IGUAL A</option>
                  <option value="BETWEEN">ENTRE</option>
                  <option value="CONTAINS">CONTÉM</option>
                  <option value="STARTS_WITH">COMEÇA COM</option>
                </select>

                <div className="flex gap-2">
                  <input 
                    type="text" 
                    placeholder="Valor"
                    value={newFilterValue}
                    onChange={(e) => setNewFilterValue(e.target.value)}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                  {newFilterOperator === 'BETWEEN' && (
                    <input 
                      type="text" 
                      placeholder="Valor 2"
                      value={newFilterValue2}
                      onChange={(e) => setNewFilterValue2(e.target.value)}
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  )}
                </div>

                <button 
                  onClick={addFilter}
                  disabled={!newFilterColumn}
                  className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                >
                  <Plus className="w-3 h-3" />
                  ADICIONAR FILTRO
                </button>
              </div>

              {activeFilters.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  {activeFilters.map(filter => (
                    <div key={filter.id} className="flex items-center justify-between bg-indigo-50/50 p-2 rounded-lg border border-indigo-100">
                      <div className="flex flex-col">
                        <span className="text-[9px] font-bold text-indigo-400 uppercase">{filter.column}</span>
                        <span className="text-[10px] text-indigo-700 font-medium">
                          {filter.operator} {filter.value} {filter.value2 ? `e ${filter.value2}` : ''}
                        </span>
                      </div>
                      <button 
                        onClick={() => removeFilter(filter.id)}
                        className="text-slate-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {error && (
            <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex gap-3 items-start">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}
        </aside>

        {/* Main Content / Table */}
        <div className="lg:col-span-9 space-y-6">
          {/* Search and Stats */}
          <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Buscar por cliente, CNPJ, RCA..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm"
              />
            </div>
            
            <div className="flex gap-4">
              <div className="bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center min-w-[100px]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Clientes</span>
                <span className="text-lg font-bold text-indigo-600">{filteredData.length}</span>
              </div>
              <div className="bg-white px-4 py-2 rounded-xl border border-slate-200 shadow-sm flex flex-col items-center min-w-[150px]">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Total Período</span>
                <span className="text-lg font-bold text-indigo-600">
                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                    filteredData.reduce((sum, row) => sum + row.totalPeriod, 0)
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col min-h-[500px]">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-10 h-10 text-indigo-500 animate-spin" />
                <p className="text-slate-500 font-medium">Processando dados...</p>
              </div>
            ) : filteredData.length > 0 ? (
              <>
                <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-4 py-3 text-[11px] font-bold text-slate-500 uppercase sticky left-0 bg-slate-50 z-20">Cliente / RCA</th>
                      <th className="px-4 py-3 text-[11px] font-bold text-slate-500 uppercase">CNPJ / Ramo</th>
                      {monthKeys.map(key => {
                        const monthDate = parse(key, 'yyyy-MM', new Date());
                        const name = MONTHS_PT[getMonth(monthDate)];
                        return (
                          <th key={key} className="px-4 py-3 text-[11px] font-bold text-slate-500 uppercase text-center border-l border-slate-200">
                            {name}
                          </th>
                        );
                      })}
                      <th className="px-4 py-3 text-[11px] font-bold text-slate-500 uppercase text-right border-l border-slate-200">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedData.map((row, idx) => (
                      <tr 
                        key={`${row.CLIENTE_BASE}-${idx}`} 
                        className="hover:bg-slate-50/50 transition-colors group"
                      >
                        <td className="px-4 py-4 sticky left-0 bg-white group-hover:bg-slate-50/50 z-10">
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900 leading-tight">{row.CLIENTE}</span>
                              {duplicateClientIds.has(row.CLIENTE_BASE) && (
                                <span className="bg-amber-100 text-amber-700 text-[9px] font-bold px-1.5 py-0.5 rounded border border-amber-200" title="Cliente em mais de um representante">
                                  DUPLICADO
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 flex items-center gap-1">
                              <span className="font-semibold text-indigo-500">{row.CLIENTE_BASE}</span>
                              <ChevronRight className="w-3 h-3" />
                              {row.RCA}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex flex-col">
                            <span className="text-xs font-mono text-slate-600">{row.CNPJ}</span>
                            <span className="text-[10px] text-slate-400 uppercase font-medium">{row.RAMO}</span>
                          </div>
                        </td>
                        {monthKeys.map(key => (
                          <td key={key} className="px-4 py-4 text-center border-l border-slate-100">
                            <div className="flex flex-col items-center">
                              <span className="text-sm font-semibold text-slate-700">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(row.months[key].value)}
                              </span>
                              <span className="text-[10px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded">
                                {row.months[key].percentage.toFixed(2)}%
                              </span>
                            </div>
                          </td>
                        ))}
                        <td className="px-4 py-4 text-right border-l border-slate-100 bg-slate-50/30">
                          <span className="text-sm font-bold text-indigo-700">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(row.totalPeriod)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <p className="text-xs text-slate-500 font-medium">
                    Mostrando <span className="text-slate-900 font-bold">{(currentPage - 1) * rowsPerPage + 1}</span> a <span className="text-slate-900 font-bold">{Math.min(currentPage * rowsPerPage, filteredData.length)}</span> de <span className="text-slate-900 font-bold">{filteredData.length}</span> clientes
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1 bg-white border border-slate-200 rounded text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-all"
                    >
                      Anterior
                    </button>
                    <div className="flex items-center gap-1 px-2">
                      <span className="text-xs font-bold text-indigo-600">{currentPage}</span>
                      <span className="text-xs text-slate-400">/</span>
                      <span className="text-xs text-slate-600">{totalPages}</span>
                    </div>
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1 bg-white border border-slate-200 rounded text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50 transition-all"
                    >
                      Próxima
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-4">
                <div className="bg-slate-50 p-6 rounded-full">
                  <TableIcon className="w-12 h-12 text-slate-300" />
                </div>
                <div className="max-w-xs">
                  <h3 className="text-slate-900 font-bold">Nenhum dado disponível</h3>
                  <p className="text-sm text-slate-500">Faça o upload das planilhas de roteiro e vendas para começar a análise.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 px-6 py-4 mt-auto">
        <div className="max-w-[1600px] mx-auto flex justify-between items-center text-[11px] text-slate-400 font-medium uppercase tracking-widest">
          <p>© 2026 WinThor Sales Performance Analytics</p>
          <div className="flex gap-4">
            <span>v1.0.1</span>
            <span className="text-indigo-400">Powered by AI Studio</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

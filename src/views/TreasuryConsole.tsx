import React, { useEffect, useState } from 'react';
import { 
  Wallet, 
  LineChart, 
  Percent, 
  Plus, 
  Trash2, 
  AlertTriangle,
  Upload,
  History,
  CheckCircle2,
  Edit2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '../api';

interface TreasuryConsoleProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

export const TreasuryConsole: React.FC<TreasuryConsoleProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [activeTab, setActiveTab] = useState<'balances' | 'projections' | 'financing' | 'reconciliation'>('balances');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 1. Balances States
  const [accounts, setAccounts] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [accBank, setAccBank] = useState('');
  const [accBankCode, setAccBankCode] = useState('');
  const [accNumber, setAccNumber] = useState('');
  const [accCci, setAccCci] = useState('');
  const [accCurrency, setAccCurrency] = useState<'PEN' | 'USD'>('PEN');
  const [accBalance, setAccBalance] = useState('');
  const [accNro, setAccNro] = useState('1');

  // Balance editing states
  const [balanceLogs, setBalanceLogs] = useState<any[]>([]);
  const [editingAccount, setEditingAccount] = useState<any | null>(null);
  const [newInitialBalance, setNewInitialBalance] = useState('');

  // 2. Projections States
  const [projectionData, setProjectionData] = useState<any>(null);

  // 3. Financing States
  const [loans, setLoans] = useState<any[]>([]);
  const [loanBank, setLoanBank] = useState('');
  const [loanAmount, setLoanAmount] = useState('');
  const [loanTea, setLoanTea] = useState('');
  const [loanTerm, setLoanTerm] = useState('12');
  const [loanDate, setLoanDate] = useState(new Date().toISOString().split('T')[0]);

  // 4. Reconciliation States
  const [excelFileName, setExcelFileName] = useState('');
  const [reconciling, setReconciling] = useState(false);
  const [matchedResults, setMatchedResults] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, [activeCompanyCode, refreshTrigger, activeTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingAccount(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const loadData = async () => {
    if (!activeCompanyCode) {
      setAccounts([]);
      setProjectionData(null);
      setLoans([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'balances') {
        const [accList, bankList, logsList] = await Promise.all([
          api.getBankAccounts(),
          api.getBanks(),
          api.getBalanceLogs(activeCompanyCode)
        ]);
        setAccounts(accList.filter(a => a.companyCode === activeCompanyCode));
        setBanks(bankList);
        setBalanceLogs(logsList);
        if (bankList.length > 0 && !accBank) {
          setAccBank(bankList[0].name);
          setAccBankCode(bankList[0].code);
        }
      } else if (activeTab === 'projections') {
        const data = await api.getCashFlowProjection(activeCompanyCode);
        setProjectionData(data);
      } else if (activeTab === 'financing') {
        const [loansList, bankList] = await Promise.all([
          api.getLoans(activeCompanyCode),
          api.getBanks()
        ]);
        setLoans(loansList);
        setBanks(bankList);
        if (bankList.length > 0 && !loanBank) {
          setLoanBank(bankList[0].name);
        }
      } else if (activeTab === 'reconciliation') {
        const colls = await api.getTreasuryHistory(activeCompanyCode);
        setCollections(colls);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos financieros');
    } finally {
      setLoading(false);
    }
  };

  const handleBankChange = (bankName: string) => {
    setAccBank(bankName);
    const code = banks.find(b => b.name === bankName)?.code || '';
    setAccBankCode(code);
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setExcelFileName(file.name);
    setError('');
    setSuccess('');
    setMatchedResults([]);

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(worksheet);

        // Map to structured rows supporting inflows (Abonos) and outflows (Cargos)
        const parsedRows = rows.map((r, index) => {
          const inflow = parseFloat(r['Abono'] || r['Ingreso'] || 0);
          const outflow = parseFloat(r['Cargo'] || r['Egreso'] || 0);
          let amount = 0;
          if (inflow > 0) {
            amount = inflow;
          } else if (outflow > 0) {
            amount = -outflow; // negative represents outflow (cargo)
          } else {
            amount = parseFloat(r['Monto'] || r['IMPORTE'] || 0);
          }
          return {
            rowId: index,
            date: String(r['Fecha'] || r['FECHA'] || new Date().toISOString().split('T')[0]).trim(),
            description: String(r['Descripción'] || r['DESCRIPCION'] || r['Glosa'] || '').trim(),
            opNum: String(r['Nro. Operación'] || r['OPERACION'] || r['Referencia'] || '').trim(),
            amount
          };
        }).filter(r => r.amount !== 0);

        if (parsedRows.length === 0) {
          throw new Error('El archivo Excel no contiene transacciones válidas.');
        }

        runReconciliationMatch(parsedRows);
      } catch (err: any) {
        setError(err.message || 'Error al procesar archivo Excel');
        setExcelFileName('');
      }
    };
    reader.readAsBinaryString(file);
  };

  const runReconciliationMatch = async (rows: any[]) => {
    setReconciling(true);
    setError('');
    try {
      const res = await api.reconcileTreasuryStatement(activeCompanyCode, rows);
      setMatchedResults(res.matches || []);
      setSuccess('Cruce finalizado. Se encontraron propuestas de conciliación.');
    } catch (err: any) {
      setError(err.message || 'Error al ejecutar cruce inteligente');
    } finally {
      setReconciling(false);
    }
  };

  const handleConfirmMatch = async (matchId: string, type: 'sale' | 'purchase', opNum: string, rowId: number) => {
    setError('');
    setSuccess('');
    try {
      await api.confirmTreasuryReconciliation([{ id: matchId, type, opNum }]);
      setSuccess('Conciliación confirmada y registrada en los libros contables.');
      setMatchedResults(prev => prev.filter(m => m.rowId !== rowId));
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al confirmar la conciliación');
    }
  };

  // 1. Account Actions
  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!accBank || !accBankCode || !accNumber || !accCci || !accBalance) {
      setError('Por favor completa todos los campos');
      return;
    }
    try {
      await api.createBankAccount({
        companyCode: activeCompanyCode,
        bank: accBank,
        bankCode: accBankCode,
        nro: parseFloat(accBalance) || 0,
        currency: accCurrency,
        accountNumber: accNumber
      });
      setSuccess('Cuenta corriente registrada con éxito');
      setAccNumber('');
      setAccCci('');
      setAccBalance('');
      setAccNro('1');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar cuenta');
    }
  };

  const handleUpdateInitialBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount || !newInitialBalance) return;
    setError('');
    setSuccess('');
    try {
      await api.updateInitialBalance(editingAccount.id, parseFloat(newInitialBalance));
      setSuccess('Saldo inicial actualizado correctamente.');
      setEditingAccount(null);
      setNewInitialBalance('');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al actualizar el saldo inicial.');
    }
  };

  // 3. Loan Actions
  const handleAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!loanBank || !loanAmount || !loanTea || !loanTerm) {
      setError('Por favor completa todos los campos del préstamo');
      return;
    }
    try {
      await api.addLoan({
        companyCode: activeCompanyCode,
        bank: loanBank,
        amount: parseFloat(loanAmount),
        tea: parseFloat(loanTea),
        termMonths: parseInt(loanTerm),
        startDate: loanDate
      });
      setSuccess('Préstamo registrado. Las cuotas mensuales han sido integradas al Flujo Proyectado.');
      setLoanAmount('');
      setLoanTea('');
      setLoanTerm('12');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar préstamo');
    }
  };

  const handleDeleteLoan = async (id: string) => {
    if (!window.confirm('¿Deseas eliminar este préstamo del flujo financiero?')) return;
    try {
      await api.deleteLoan(id);
      setSuccess('Préstamo eliminado');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar préstamo');
    }
  };

  // Loan Amortization Calculation helper (TEA to TEM and Monthly Installment)
  const calculateAmortization = (amount: number, tea: number, term: number) => {
    const tem = Math.pow(1 + tea / 100, 1 / 12) - 1; // Monthly Effective Rate
    const installment = amount * (tem * Math.pow(1 + tem, term)) / (Math.pow(1 + tem, term) - 1);
    return { tem, installment };
  };

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Consola de Tesorería y Caja</h1>
          <p className="view-subtitle">Supervisa tus saldos bancarios en tiempo real, analiza proyecciones de flujo de caja y gestiona financiamientos activos.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <button 
          className={`btn ${activeTab === 'balances' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('balances')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Wallet size={16} />
          <span>Cuentas y Saldos</span>
        </button>
        <button 
          className={`btn ${activeTab === 'projections' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('projections')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <LineChart size={16} />
          <span>Flujo de Caja Proyectado</span>
        </button>
        <button 
          className={`btn ${activeTab === 'financing' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('financing')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Percent size={16} />
          <span>Financiamiento Bancario</span>
        </button>
        <button 
          className={`btn ${activeTab === 'reconciliation' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('reconciliation')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Upload size={16} />
          <span>Conciliación Bancaria</span>
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
          <div className="spinner"></div>
        </div>
      ) : (
        <>
          {/* TAB 1: BALANCES */}
          {activeTab === 'balances' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
              <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap-reverse', alignItems: 'flex-start' }}>
                {/* Accounts list */}
                <div className="glass-panel" style={{ padding: '1.5rem', flex: 2, minWidth: '320px' }}>
                  <h3 className="card-title" style={{ marginBottom: '1rem' }}>Cuentas Corrientes Registradas</h3>
                  
                  {accounts.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                      No hay cuentas bancarias registradas para esta empresa.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Banco</th>
                            <th>Nro. Cuenta</th>
                            <th>CCI</th>
                            <th>Moneda</th>
                            <th>Saldo Inicial</th>
                            <th>Saldo Disponible</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {accounts.map(a => (
                            <tr key={a.id}>
                              <td style={{ fontWeight: 600 }}>{a.bank}</td>
                              <td>{a.accountNumber}</td>
                              <td style={{ fontFamily: 'monospace' }}>{a.cci}</td>
                              <td>{a.currency}</td>
                              <td style={{ color: 'var(--text-secondary)' }}>
                                {a.currency} {a.nro.toFixed(2)}
                              </td>
                              <td style={{ fontWeight: 700, color: a.currentBalance >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                                {a.currency} {a.currentBalance.toFixed(2)}
                              </td>
                              <td>
                                <span className="badge badge-success">Activo</span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                                  onClick={() => {
                                    setEditingAccount(a);
                                    setNewInitialBalance(a.nro.toString());
                                  }}
                                  title="Editar Saldo Inicial"
                                >
                                  <Edit2 size={12} />
                                  <span>Editar</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Add Account Panel */}
                <div className="glass-panel" style={{ padding: '1.5rem', flex: 1.2, minWidth: '280px' }}>
                  <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                    <Plus size={20} style={{ color: 'var(--color-primary)' }} />
                    <span>Agregar Cuenta Corriente</span>
                  </h3>
                  <form onSubmit={handleAddAccount} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                      <div className="form-group">
                        <label>Banco</label>
                        <select className="form-control" value={accBank} onChange={(e) => handleBankChange(e.target.value)} required>
                          {banks.map(b => (
                            <option key={b.id} value={b.name}>{b.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Código Banco</label>
                        <input 
                          type="text" 
                          className="form-control" 
                          value={accBankCode} 
                          disabled 
                        />
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                      <div className="form-group">
                        <label>Número de Cuenta</label>
                        <input 
                          type="text" 
                          className="form-control" 
                          placeholder="Ej. 191-4567890-0-12"
                          value={accNumber}
                          onChange={(e) => setAccNumber(e.target.value)}
                          required 
                        />
                      </div>
                      <div className="form-group">
                        <label>Correlativo Planilla</label>
                        <input 
                          type="number" 
                          className="form-control" 
                          placeholder="1"
                          min="1"
                          value={accNro}
                          onChange={(e) => setAccNro(e.target.value)}
                          required 
                        />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>CCI (20 dígitos)</label>
                      <input 
                        type="text" 
                        className="form-control" 
                        placeholder="Ej. 00219100456789001290"
                        maxLength={20}
                        value={accCci}
                        onChange={(e) => setAccCci(e.target.value)}
                        required 
                      />
                    </div>
                    <div className="form-group">
                      <label>Moneda</label>
                      <select className="form-control" value={accCurrency} onChange={(e) => setAccCurrency(e.target.value as 'PEN' | 'USD')}>
                        <option value="PEN">Soles (PEN)</option>
                        <option value="USD">Dólares (USD)</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Saldo Inicial</label>
                      <input 
                        type="number" 
                        step="0.01" 
                        placeholder="0.00"
                        className="form-control" 
                        value={accBalance}
                        onChange={(e) => setAccBalance(e.target.value)}
                        required 
                      />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                      Registrar Cuenta
                    </button>
                  </form>
                </div>
              </div>

              {/* Balance Modifications History */}
              <div className="glass-panel" style={{ padding: '1.5rem' }}>
                <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <History size={18} style={{ color: 'var(--color-primary)' }} />
                  <span>Historial de Modificaciones de Saldos Iniciales</span>
                </h3>
                {balanceLogs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No se han registrado modificaciones de saldos iniciales.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Fecha y Hora</th>
                          <th>Banco</th>
                          <th>Cuenta</th>
                          <th>Moneda</th>
                          <th>Saldo Anterior</th>
                          <th>Nuevo Saldo</th>
                          <th>Modificado Por</th>
                        </tr>
                      </thead>
                      <tbody>
                        {balanceLogs.map(log => (
                          <tr key={log.id}>
                            <td>{new Date(log.changedAt).toLocaleString()}</td>
                            <td style={{ fontWeight: 650 }}>{log.bank}</td>
                            <td>{log.accountNumber}</td>
                            <td>{log.currency}</td>
                            <td style={{ color: 'var(--text-secondary)' }}>{log.currency} {log.oldBalance.toFixed(2)}</td>
                            <td style={{ color: '#fff', fontWeight: 600 }}>{log.currency} {log.newBalance.toFixed(2)}</td>
                            <td>{log.userEmail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Edit Initial Balance Modal */}
          {editingAccount && (
            <div className="modal-overlay" onClick={() => setEditingAccount(null)}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
                <div className="modal-header">
                  <h3>Editar Saldo Inicial</h3>
                  <button className="modal-close" onClick={() => setEditingAccount(null)}>×</button>
                </div>
                <form onSubmit={handleUpdateInitialBalance}>
                  <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      <div>Banco: <strong style={{ color: '#fff' }}>{editingAccount.bank}</strong></div>
                      <div>Cuenta: <strong style={{ color: '#fff' }}>{editingAccount.accountNumber}</strong></div>
                      <div>Moneda: <strong style={{ color: '#fff' }}>{editingAccount.currency}</strong></div>
                      <div>Saldo Inicial Actual: <strong style={{ color: '#fff' }}>{editingAccount.currency} {editingAccount.nro.toFixed(2)}</strong></div>
                    </div>
                    
                    <div className="form-group">
                      <label>Nuevo Saldo Inicial *</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control"
                        value={newInitialBalance}
                        onChange={(e) => setNewInitialBalance(e.target.value)}
                        required
                        autoFocus
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setEditingAccount(null)}>
                      Cancelar
                    </button>
                    <button type="submit" className="btn btn-primary">
                      Guardar Cambios
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* TAB 2: PROJECTIONS */}
          {activeTab === 'projections' && projectionData && (
            <div className="glass-panel" style={{ padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h3 className="card-title">Proyección de Liquidez Diaria (30 Días)</h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                    Pronóstico de tesorería basado en cobros y egresos programados para el mes actual.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <div className="glass-panel" style={{ padding: '0.5rem 1rem', border: '1px solid var(--border-color)', textAlign: 'right' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Saldo Inicial Consolidado</span>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      PEN {projectionData.initialBalancePEN.toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>

              {projectionData.hasLiquidityAlert && (
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', backgroundColor: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '1rem', borderRadius: '4px', marginBottom: '1.5rem' }}>
                  <AlertTriangle size={24} style={{ color: '#ef4444', flexShrink: 0 }} />
                  <div style={{ fontSize: '0.85rem' }}>
                    <strong>Alerta de Déficit de Caja:</strong> Se proyectan saldos negativos en el transcurso del mes. 
                    Revisa las cuentas por cobrar pendientes o simula un financiamiento para evitar quiebres de caja.
                  </div>
                </div>
              )}

              {/* Cash Flow Projection Chart (Custom CSS Div bar chart) */}
              <div style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ height: '240px', display: 'flex', alignItems: 'flex-end', gap: '0.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', overflowX: 'auto' }}>
                  {projectionData.dailyForecast.map((day: any, idx: number) => {
                    const maxBalance = Math.max(...projectionData.dailyForecast.map((d: any) => Math.abs(d.balance)), 1000);
                    const percent = Math.min((Math.abs(day.balance) / maxBalance) * 100, 100);
                    const isNegative = day.balance < 0;

                    return (
                      <div key={idx} style={{ flex: 1, minWidth: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', position: 'relative' }} className="projection-bar-container">
                        {/* Hover Tooltip */}
                        <div className="projection-tooltip" style={{ display: 'none', position: 'absolute', bottom: '100%', backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', padding: '0.5rem', borderRadius: '4px', zIndex: 10, width: '150px', fontSize: '0.75rem', boxShadow: '0 4px 10px rgba(0,0,0,0.5)' }}>
                          <div style={{ fontWeight: 700, color: '#fff', marginBottom: '0.25rem' }}>{day.date}</div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Saldo:</span>
                            <span style={{ fontWeight: 600, color: isNegative ? '#ef4444' : '#10b981' }}>{day.balance.toFixed(0)}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                            <span>Ingresos:</span>
                            <span>+{day.inflow.toFixed(0)}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-danger)' }}>
                            <span>Egresos:</span>
                            <span>-{day.outflow.toFixed(0)}</span>
                          </div>
                        </div>

                        {/* Bar */}
                        <div style={{ 
                          width: '100%', 
                          height: `${percent}%`, 
                          backgroundColor: isNegative ? 'rgba(239, 68, 68, 0.4)' : 'rgba(16, 185, 129, 0.4)',
                          border: isNegative ? '1px solid #ef4444' : '1px solid #10b981',
                          borderRadius: '2px 2px 0 0',
                          cursor: 'pointer'
                        }} 
                        onMouseEnter={(e) => {
                          const tooltip = e.currentTarget.parentElement?.querySelector('.projection-tooltip') as HTMLDivElement;
                          if (tooltip) tooltip.style.display = 'block';
                        }}
                        onMouseLeave={(e) => {
                          const tooltip = e.currentTarget.parentElement?.querySelector('.projection-tooltip') as HTMLDivElement;
                          if (tooltip) tooltip.style.display = 'none';
                        }}
                        />
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.25rem', transform: 'rotate(-45deg)', transformOrigin: 'top left', whiteSpace: 'nowrap' }}>
                          {day.date.split('-')[2]}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1.5rem', fontSize: '0.8rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <div style={{ width: '12px', height: '12px', backgroundColor: 'rgba(16, 185, 129, 0.4)', border: '1px solid #10b981', borderRadius: '2px' }} />
                    <span>Saldo Proyectado Positivo</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <div style={{ width: '12px', height: '12px', backgroundColor: 'rgba(239, 68, 68, 0.4)', border: '1px solid #ef4444', borderRadius: '2px' }} />
                    <span>Déficit / Caja Negativa</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FINANCING */}
          {activeTab === 'financing' && (
            <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap-reverse', alignItems: 'flex-start' }}>
              
              {/* Loans list */}
              <div className="glass-panel" style={{ padding: '1.5rem', flex: 2, minWidth: '320px' }}>
                <h3 className="card-title" style={{ marginBottom: '1.25rem' }}>Préstamos Bancarios Registrados</h3>

                {loans.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No hay obligaciones financieras activas registradas para esta empresa.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    {loans.map(loan => {
                      const { tem, installment } = calculateAmortization(loan.amount, loan.tea, loan.termMonths);
                      return (
                        <div key={loan.id} className="card" style={{ border: '1px solid var(--border-color)', position: 'relative' }}>
                          <button 
                            className="btn btn-danger btn-sm"
                            style={{ position: 'absolute', right: '15px', top: '15px', padding: '0.35rem' }}
                            onClick={() => handleDeleteLoan(loan.id)}
                            title="Eliminar Financiamiento"
                          >
                            <Trash2 size={14} />
                          </button>
                          
                          <h4 style={{ color: '#fff', fontSize: '1.05rem', margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>Préstamo - {loan.bank}</span>
                            <span className="badge badge-info" style={{ fontSize: '0.65rem' }}>Activo</span>
                          </h4>

                          <div className="grid grid-3" style={{ gap: '1rem', marginBottom: '1rem' }}>
                            <div>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Monto Prestado</span>
                              <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#fff' }}>
                                PEN {loan.amount.toFixed(2)}
                              </div>
                            </div>
                            <div>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Tasa (TEA / TEM)</span>
                              <div style={{ fontWeight: 650, color: 'var(--color-primary)' }}>
                                {loan.tea}% TEA / {(tem * 100).toFixed(2)}% TEM
                              </div>
                            </div>
                            <div>
                              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Cuota Mensual</span>
                              <div style={{ fontWeight: 750, color: 'var(--color-success)', fontSize: '1.1rem' }}>
                                PEN {installment.toFixed(2)}
                              </div>
                            </div>
                          </div>

                          {/* Quick Installment Table */}
                          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#fff', display: 'block', marginBottom: '0.5rem' }}>Resumen del Cronograma ({loan.termMonths} meses)</span>
                            <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.5rem' }}>
                              {Array.from({ length: Math.min(loan.termMonths, 6) }).map((_, i) => (
                                <div key={i} style={{ backgroundColor: 'var(--bg-secondary)', padding: '0.5rem', borderRadius: '4px', minWidth: '90px', fontSize: '0.75rem', textAlign: 'center', border: '1px solid var(--border-color)' }}>
                                  <span style={{ color: 'var(--text-muted)' }}>Mes {i+1}</span>
                                  <div style={{ fontWeight: 600, color: '#fff', marginTop: '0.15rem' }}>PEN {installment.toFixed(0)}</div>
                                </div>
                              ))}
                              {loan.termMonths > 6 && (
                                <div style={{ display: 'flex', alignItems: 'center', padding: '0.5rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  + {loan.termMonths - 6} más...
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Loan panel */}
              <div className="glass-panel" style={{ padding: '1.5rem', flex: 1.2, minWidth: '280px' }}>
                <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <Plus size={20} style={{ color: 'var(--color-primary)' }} />
                  <span>Simular y Registrar Préstamo</span>
                </h3>

                <form onSubmit={handleAddLoan} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="form-group">
                    <label>Banco Financista</label>
                    <select className="form-control" value={loanBank} onChange={(e) => setLoanBank(e.target.value)} required>
                      {banks.map(b => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Monto del Préstamo (Capital) *</label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className="form-control"
                      value={loanAmount}
                      onChange={(e) => setLoanAmount(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Tasa Efectiva Anual (TEA %) *</label>
                    <input 
                      type="number"
                      step="0.01"
                      placeholder="Ej. 12.5"
                      className="form-control"
                      value={loanTea}
                      onChange={(e) => setLoanTea(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Plazo de Devolución</label>
                    <select className="form-control" value={loanTerm} onChange={(e) => setLoanTerm(e.target.value)}>
                      <option value="6">6 Meses</option>
                      <option value="12">12 Meses</option>
                      <option value="18">18 Meses</option>
                      <option value="24">24 Meses</option>
                      <option value="36">36 Meses</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Fecha de Desembolso</label>
                    <input 
                      type="date"
                      className="form-control"
                      value={loanDate}
                      onChange={(e) => setLoanDate(e.target.value)}
                      required
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                    Registrar Obligación
                  </button>
                </form>
              </div>

            </div>
          )}

          {activeTab === 'reconciliation' && (
            <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap-reverse', alignItems: 'flex-start' }}>
              
              {/* Left: Collections Ledger */}
              <div style={{ flex: 2, minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div className="card">
                  <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                    <History size={18} style={{ color: 'var(--color-primary)' }} />
                    <span>Historial de Transacciones Conciliadas (Abonos y Cargos)</span>
                  </h3>

                  {collections.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      No se han registrado cobros, pagos o conciliaciones contables en este periodo.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Detalle / Razón Social</th>
                            <th>Tipo</th>
                            <th>Op. Bancaria</th>
                            <th>Monto</th>
                            <th>Conciliado En</th>
                          </tr>
                        </thead>
                        <tbody>
                          {collections.map(c => (
                            <tr key={c.id}>
                              <td>{c.date}</td>
                              <td style={{ color: '#fff', fontWeight: 550 }}>{c.description}</td>
                              <td>
                                <span className={`badge ${c.type === 'abono' ? 'badge-success' : 'badge-danger'}`}>
                                  {c.type === 'abono' ? 'Abono (Ingreso)' : 'Cargo (Egreso)'}
                                </span>
                              </td>
                              <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{c.opNumber}</td>
                              <td style={{ fontWeight: 700, color: c.type === 'abono' ? 'var(--color-success)' : 'var(--color-danger)' }}>
                                {c.type === 'abono' ? '+' : '-'}{c.currency} {c.amount.toFixed(2)}
                              </td>
                              <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {new Date(c.reconciledAt).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Bank Statement Upload & Auto-Match Panel */}
              <div style={{ flex: 1.2, minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div className="file-dropzone" style={{ position: 'relative' }}>
                  <Upload size={32} style={{ color: 'var(--color-primary)' }} />
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: '#fff' }}>Subir Extracto Bancario</h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0 }}>
                    Carga el extracto de cuenta bancaria en formato Excel para conciliar de forma cruzada ingresos (abonos) y egresos (cargos).
                  </p>
                  
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.5rem' }}>
                    <button type="button" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
                      <Upload size={16} />
                      <span>{excelFileName ? 'Cambiar Excel' : 'Cargar Extracto'}</span>
                      <input 
                        type="file" 
                        accept=".xlsx, .xls"
                        onChange={handleExcelUpload}
                        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                      />
                    </button>
                    {excelFileName && (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', wordBreak: 'break-all', fontWeight: 600 }}>{excelFileName}</span>
                    )}
                  </div>
                </div>

                {reconciling && (
                  <div className="card" style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                    <div className="spinner"></div>
                  </div>
                )}

                {/* Auto Reconciliation Match Queue */}
                {!reconciling && matchedResults.length > 0 && (
                  <div className="card">
                    <h3 className="card-title" style={{ marginBottom: '1rem' }}>Propuestas de Conciliación Cruzada</h3>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '450px', overflowY: 'auto' }}>
                      {matchedResults.map((m, idx) => (
                        <div key={idx} className="glass-panel" style={{ padding: '0.75rem', border: '1px solid var(--border-color)', fontSize: '0.85rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                              {m.date} | Op: {m.opNum || 'S/N'}
                            </span>
                            <span style={{ fontWeight: 700, color: m.amount > 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                              {m.amount > 0 ? `+${m.amount.toFixed(2)}` : `${m.amount.toFixed(2)}`}
                            </span>
                          </div>
                          
                          <p style={{ margin: '0 0 0.5rem 0', fontStyle: 'italic', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            Concepto banco: {m.description}
                          </p>

                          {m.matched ? (
                            <div style={{ backgroundColor: m.matched.type === 'sale' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)', border: `1px solid ${m.matched.type === 'sale' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`, padding: '0.5rem', borderRadius: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <div style={{ fontWeight: 600, color: '#fff', fontSize: '0.8rem' }}>
                                  {m.matched.name} 
                                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '0.5rem' }}>
                                    ({m.matched.type === 'sale' ? 'Cobro Venta' : 'Pago Compra'})
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  Doc: {m.matched.docNum || 'S/N'} | Monto: {m.matched.amount.toFixed(2)} | Coincidencia: {m.matched.score}%
                                </div>
                                {m.matched.reason && (
                                  <div style={{ fontSize: '0.7rem', color: 'var(--color-info)', marginTop: '0.25rem' }}>
                                    Criterio: {m.matched.reason}
                                  </div>
                                )}
                              </div>
                              <button 
                                className="btn btn-primary btn-sm"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem' }}
                                onClick={() => handleConfirmMatch(m.matched.id, m.matched.type, m.opNum, m.rowId)}
                              >
                                <CheckCircle2 size={12} />
                                <span>Aceptar</span>
                              </button>
                            </div>
                          ) : (
                            <div style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', border: '1px dashed var(--border-color)', padding: '0.5rem', borderRadius: '4px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              No se encontró ningún comprobante o planilla que coincida con este importe.
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

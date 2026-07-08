import React, { useEffect, useState } from 'react';
import { 
  Download, 
  Upload, 
  Trash2, 
  History, 
  Calendar,
  HelpCircle
} from 'lucide-react';
import { api } from '../api';
import type { PurchaseOrder, Provider } from '../types';

interface PurchasesPaymentsProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

export const PurchasesPayments: React.FC<PurchasesPaymentsProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Bulk CSV Temporary Payments State
  const [tempPayments, setTempPayments] = useState<any[]>([]);
  const [csvFileName, setCsvFileName] = useState('');

  useEffect(() => {
    loadData();
  }, [activeCompanyCode, refreshTrigger]);

  const loadData = async () => {
    if (!activeCompanyCode) {
      setOrders([]);
      setProviders([]);
      setBankAccounts([]);
      setBatches([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [poList, accList, batchList, provList] = await Promise.all([
        api.getPayments(activeCompanyCode),
        api.getBankAccounts(),
        api.getPaymentBatches(activeCompanyCode),
        api.getProviders()
      ]);
      
      // Only keep approved_supported orders
      setOrders(poList.filter(o => o.status === 'approved_supported'));
      setProviders(provList);
      
      // Filter bank accounts of active company
      const activeAccs = accList.filter(a => a.companyCode === activeCompanyCode);
      setBankAccounts(activeAccs);
      if (activeAccs.length > 0 && !selectedAccountId) {
        setSelectedAccountId(activeAccs[0].id);
      }
      
      setBatches(batchList);
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos de pago');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOrder = (id: string) => {
    setSelectedOrderIds(prev => 
      prev.includes(id) ? prev.filter(oid => oid !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedOrderIds.length === orders.length) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(orders.map(o => o.id));
    }
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFileName(file.name);
    setError('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        const lines = text.split('\n');
        const list: any[] = [];
        const missingDocs: string[] = [];

        // Skip header
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          // Schema: RUC/DNI, Codigo Banco, Monto, Moneda, Glosa
          const parts = line.split(',');
          if (parts.length >= 4) {
            const docNum = parts[0].trim();
            const bankCode = parts[1].trim() || '002';
            const amount = parseFloat(parts[2].trim()) || 0;
            const currency = (parts[3] || 'PEN').toUpperCase().trim();
            const glosa = parts[4] ? parts[4].trim() : 'Pago CSV';

            // Find provider in masters
            const prov = providers.find(p => p.docNum === docNum);
            if (prov) {
              list.push({
                id: `temp-${i}`,
                providerDocNum: docNum,
                providerName: prov.name,
                bankCode: bankCode,
                amount: amount,
                currency: currency,
                glosa: glosa,
                accountNumber: prov.accountNumber,
                cci: prov.cci
              });
            } else {
              if (!missingDocs.includes(docNum)) {
                missingDocs.push(docNum);
              }
            }
          }
        }

        if (missingDocs.length > 0) {
          throw new Error(`Los siguientes RUC/DNI no existen en la lista de proveedores del maestro: ${missingDocs.join(', ')}. Por favor regístralos primero en el panel Configuración -> Maestros.`);
        }

        if (list.length === 0) {
          throw new Error('El archivo CSV no contiene registros válidos');
        }

        setTempPayments(list);
        setSuccess(`Se cargaron ${list.length} pagos temporales desde el CSV.`);
      } catch (err: any) {
        setError(err.message || 'Error al procesar archivo CSV');
        setTempPayments([]);
      }
    };
    reader.readAsText(file);
  };

  const handleExportPlanilla = async () => {
    setError('');
    setSuccess('');

    if (!selectedAccountId) {
      setError('Por favor selecciona una cuenta corriente origen');
      return;
    }

    if (selectedOrderIds.length === 0 && tempPayments.length === 0) {
      setError('Debes seleccionar órdenes aprobadas o cargar un archivo CSV de pagos temporales');
      return;
    }

    try {
      setLoading(true);
      const res = await api.exportPayments(
        activeCompanyCode,
        selectedAccountId,
        selectedOrderIds,
        tempPayments
      );

      // Trigger file download
      const element = document.createElement("a");
      const file = new Blob([res.txtContent], { type: 'text/plain' });
      element.href = URL.createObjectURL(file);
      element.download = res.fileName;
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);

      setSuccess(`Planilla bancaria TXT generada y guardada con éxito: ${res.fileName}`);
      setSelectedOrderIds([]);
      setTempPayments([]);
      setCsvFileName('');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al generar planilla bancaria');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBatch = async (batchId: string) => {
    setError('');
    setSuccess('');
    try {
      const res = await api.downloadPaymentBatch(batchId);
      const element = document.createElement("a");
      const file = new Blob([res.txtContent], { type: 'text/plain' });
      element.href = URL.createObjectURL(file);
      element.download = res.filename;
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
      setSuccess(`Lote TXT redescargado: ${res.filename}`);
    } catch (err: any) {
      setError(err.message || 'Error al redescargar el lote');
    }
  };

  if (loading && orders.length === 0 && batches.length === 0) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Planillas y Ejecución de Pagos</h1>
          <p className="view-subtitle">Genera archivos de pago masivo (Net Cash) para BCP/BBVA e inspecciona el historial de planillas ejecutadas.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        
        {/* Left: Execution Form */}
        <div style={{ flex: 2, minWidth: '320px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Bank Account Selector Card */}
          <div className="card">
            <h3 className="card-title">1. Seleccionar Cuenta Bancaria Origen</h3>
            <div className="form-group" style={{ marginTop: '1rem' }}>
              <select 
                className="form-control"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                {bankAccounts.length === 0 ? (
                  <option value="">-- No hay cuentas corrientes activas registradas --</option>
                ) : (
                  bankAccounts.map(ba => (
                    <option key={ba.id} value={ba.id}>
                      {ba.bank} - {ba.accountNumber} ({ba.currency}) | Correlativo Planilla: {String(ba.correlative).padStart(6, '0')}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Pending payments selection */}
          <div className="card">
            <h3 className="card-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>2. Órdenes Aprobadas para Pago</span>
              {orders.length > 0 && (
                <button className="btn btn-secondary btn-sm" onClick={handleSelectAll}>
                  {selectedOrderIds.length === orders.length ? 'Desmarcar Todos' : 'Marcar Todos'}
                </button>
              )}
            </h3>

            <div className="table-container" style={{ marginTop: '1rem' }}>
              {orders.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  No hay órdenes con sustento aprobado pendientes de pago.
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}></th>
                      <th>Proveedor</th>
                      <th>Glosa / Concepto</th>
                      <th>Importe</th>
                      <th>Moneda</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map(o => (
                      <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => handleSelectOrder(o.id)}>
                        <td>
                          <input 
                            type="checkbox" 
                            checked={selectedOrderIds.includes(o.id)}
                            onChange={() => {}} // handled by row click
                          />
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{o.providerName}</div>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{o.providerDocNum}</span>
                        </td>
                        <td>{o.glosa}</td>
                        <td style={{ fontWeight: 600 }}>{o.amount.toFixed(2)}</td>
                        <td>{o.currency || 'PEN'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* CSV Loader for non-saved temporary payments */}
          <div className="card">
            <h3 className="card-title">3. Cargar Egresos Adicionales vía CSV (Temporal - No se guarda en BD)</h3>
            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                Sube una lista de pagos externos en formato CSV sin guardarlos en el historial comercial para generar lotes de pago rápido.
              </p>
              
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
                  <Upload size={16} />
                  <span>{csvFileName ? 'Cambiar CSV' : 'Subir Archivo CSV'}</span>
                  <input 
                    type="file" 
                    accept=".csv"
                    onChange={handleCsvUpload}
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                  />
                </button>
                {csvFileName && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>{csvFileName}</span>
                )}
                {tempPayments.length > 0 && (
                  <button className="btn btn-danger btn-sm" onClick={() => { setTempPayments([]); setCsvFileName(''); }} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Trash2 size={12} />
                    <span>Limpiar CSV</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', backgroundColor: 'var(--bg-secondary)', padding: '0.5rem', borderRadius: '4px', border: '1px dashed var(--border-color)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <HelpCircle size={14} style={{ color: 'var(--color-primary)' }} />
                <span>Formato de columnas: <code>RUC/DNI, Codigo Banco, Monto, Moneda, Glosa</code></span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Actions Summary & History */}
        <div style={{ flex: 1, minWidth: '280px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Action Trigger Card */}
          <div className="card">
            <h3 className="card-title">Resumen de Planilla</h3>
            
            <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Pagos Aprobados Seleccionados:</span>
                <span style={{ fontWeight: 600, color: '#fff' }}>{selectedOrderIds.length}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Pagos Temporales CSV:</span>
                <span style={{ fontWeight: 600, color: '#fff' }}>{tempPayments.length}</span>
              </div>
              
              <div style={{ borderTop: '1px solid var(--border-color)', margin: '0.5rem 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', fontWeight: 700 }}>
                <span style={{ color: '#fff' }}>Total a Transferir:</span>
                <span style={{ color: 'var(--color-primary)' }}>
                  {orders.filter(o => selectedOrderIds.includes(o.id)).reduce((s, o) => s + o.amount, 0) + tempPayments.reduce((s, p) => s + p.amount, 0)} PEN/USD
                </span>
              </div>

              <button 
                className="btn btn-primary" 
                style={{ width: '100%', marginTop: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                onClick={handleExportPlanilla}
                disabled={selectedOrderIds.length === 0 && tempPayments.length === 0}
              >
                <Download size={16} />
                <span>Generar Planilla TXT</span>
              </button>
            </div>
          </div>

          {/* History Batches Card */}
          <div className="card">
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History size={18} style={{ color: 'var(--color-primary)' }} />
              <span>Historial de Planillas</span>
            </h3>

            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '400px', overflowY: 'auto' }}>
              {batches.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                  No se han registrado planillas aún.
                </div>
              ) : (
                batches.map(b => (
                  <div key={b.id} className="glass-panel" style={{ padding: '0.75rem', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', overflow: 'hidden' }}>
                      <span style={{ fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={b.filename}>
                        {b.filename}
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                        {b.bankAccountName} | {b.paymentCount} pagos
                      </span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Calendar size={12} />
                        {new Date(b.generatedAt).toLocaleString()}
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem', flexShrink: 0 }}>
                      <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                        {b.currency} {b.totalAmount.toFixed(2)}
                      </span>
                      <button 
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.25rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        onClick={() => handleDownloadBatch(b.id)}
                        title="Redescargar TXT"
                      >
                        <Download size={12} />
                        <span>TXT</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

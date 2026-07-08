import React, { useEffect, useState, useMemo } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  Upload,
  Paperclip,
  CheckCircle,
  X,
  FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '../api';
import type { Provider, PurchaseOrder } from '../types';

interface PurchasesOrdersProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

export const PurchasesOrders: React.FC<PurchasesOrdersProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Search & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // New/Edit Form State
  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);

  const [providerDocNum, setProviderDocNum] = useState('');
  const [providerName, setProviderName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('PEN');
  const [glosa, setGlosa] = useState('');
  const [category, setCategory] = useState('Servicios Terceros');
  const [costCenter, setCostCenter] = useState('ADMINISTRACION');
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'reimbursement'>('transfer');
  const [laborStatus, setLaborStatus] = useState<'RH' | 'PLANILLA'>('RH');
  const [observation, setObservation] = useState('');
  const [approveNow, setApproveNow] = useState(false);
  const [exchangeRate, setExchangeRate] = useState('');
  const [todayRate, setTodayRate] = useState<number | null>(null);

  // Support / Approval Modal State
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null);
  const [evidenceType, setEvidenceType] = useState('Factura');
  const [evidenceDocNum, setEvidenceDocNum] = useState('');
  const [evidenceFile, setEvidenceFile] = useState('');
  const [evidenceFileName, setEvidenceFileName] = useState('');

  useEffect(() => {
    loadData();
  }, [activeCompanyCode, refreshTrigger]);

  const loadData = async () => {
    if (!activeCompanyCode) {
      setOrders([]);
      setProviders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [poList, provList, exRate] = await Promise.all([
        api.getPayments(activeCompanyCode),
        api.getProviders(),
        api.getTodayExchangeRate().catch(() => null)
      ]);
      setOrders(poList);
      setProviders(provList);
      if (exRate) {
        setTodayRate(exRate.sellRate);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar los datos');
    } finally {
      setLoading(false);
    }
  };

  const handleProviderSelect = (docNum: string) => {
    setProviderDocNum(docNum);
    const p = providers.find(prov => prov.docNum === docNum);
    if (p) {
      setProviderName(p.name);
      if (p.laborStatus) {
        setLaborStatus(p.laborStatus as 'RH' | 'PLANILLA');
      }
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!providerDocNum || !providerName || !amount) {
      setError('Por favor complete los campos obligatorios');
      return;
    }

    const orderData = {
      date: editingOrder ? editingOrder.date : new Date().toISOString().split('T')[0],
      providerDocNum,
      providerName,
      providerDocType: providerDocNum.length === 11 ? 'RUC' : 'DNI',
      amount: parseFloat(amount),
      currency,
      glosa,
      category,
      costCenter,
      paymentMethod,
      laborStatus,
      observation,
      companyCode: activeCompanyCode,
      approveNow,
      exchangeRate: exchangeRate ? parseFloat(exchangeRate) : undefined
    };

    try {
      if (editingOrder) {
        await api.updatePayment(editingOrder.id, orderData);
        setSuccess('Orden de compra actualizada con éxito');
      } else {
        await api.createPurchaseOrder(orderData);
        setSuccess('Orden de compra registrada con éxito');
      }
      setShowForm(false);
      setEditingOrder(null);
      resetForm();
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al guardar la orden');
    }
  };

  const handleEditClick = (o: PurchaseOrder) => {
    setEditingOrder(o);
    setProviderDocNum(o.providerDocNum);
    setProviderName(o.providerName);
    setAmount(o.amount.toString());
    setCurrency(o.currency || 'PEN');
    setExchangeRate(o.exchangeRate ? o.exchangeRate.toString() : '');
    setGlosa(o.glosa);
    setCategory(o.category);
    setCostCenter(o.costCenter);
    setPaymentMethod(o.paymentMethod);
    setLaborStatus(o.laborStatus as 'RH' | 'PLANILLA');
    setObservation(o.observation);
    setShowForm(true);
  };

  const handleDeleteClick = async (id: string) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar esta orden de compra?')) return;
    try {
      await api.deletePayment(id);
      setSuccess('Orden de compra eliminada');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar la orden');
    }
  };

  const resetForm = () => {
    setEditingOrder(null);
    setProviderDocNum('');
    setProviderName('');
    setAmount('');
    setCurrency('PEN');
    setExchangeRate(todayRate ? todayRate.toString() : '');
    setGlosa('');
    setCategory('Servicios Terceros');
    setCostCenter('ADMINISTRACION');
    setPaymentMethod('transfer');
    setLaborStatus('RH');
    setObservation('');
    setApproveNow(false);
  };

  // Support upload handlers
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEvidenceFileName(file.name);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEvidenceFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUploadSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setError('');
    setSuccess('');

    if (!evidenceDocNum) {
      setError('Ingresa el número correlativo del comprobante');
      return;
    }

    try {
      await api.uploadEvidence(selectedOrder.id, {
        type: evidenceType,
        docNum: evidenceDocNum,
        fileName: evidenceFileName || 'comprobante.pdf',
        fileData: evidenceFile || undefined
      });
      setSuccess('Sustento vinculado exitosamente. Orden aprobada.');
      setSelectedOrder(null);
      resetSupportForm();
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al subir comprobante');
    }
  };

  const handleApproveWithoutSupport = async () => {
    if (!selectedOrder) return;
    if (!window.confirm('¿Deseas aprobar el pago de esta orden directamente sin cargar sustento físico?')) return;

    try {
      await api.approveWithoutSupport(selectedOrder.id);
      setSuccess('Orden aprobada directamente sin comprobante físico.');
      setSelectedOrder(null);
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al aprobar orden');
    }
  };

  const handleDeleteSupport = async (id: string) => {
    if (!window.confirm('¿Deseas eliminar el comprobante y devolver la orden a pendiente?')) return;
    try {
      await api.deleteEvidence(id);
      setSuccess('Comprobante removido. La orden vuelve a estar pendiente.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al remover sustento');
    }
  };

  const resetSupportForm = () => {
    setEvidenceDocNum('');
    setEvidenceFile('');
    setEvidenceFileName('');
  };

  // Bulk Excel Import
  const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target?.result;
        const workbook = XLSX.read(data, { type: 'binary' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(worksheet);

        const paymentsToImport = rows.map((r) => ({
          providerDocNum: String(r['RUC/DNI Proveedor'] || r['Documento'] || '').trim(),
          providerName: String(r['Nombre Proveedor'] || r['Proveedor'] || '').trim(),
          amount: parseFloat(r['Monto'] || r['Importe'] || 0),
          currency: String(r['Moneda'] || 'PEN').toUpperCase().trim(),
          glosa: String(r['Glosa'] || r['Concepto'] || 'Importación Masiva'),
          category: String(r['Categoría'] || 'Servicios Terceros'),
          costCenter: String(r['Centro Costo'] || 'ADMINISTRACION'),
          paymentMethod: String(r['Método Pago'] || 'transfer').toLowerCase().includes('reembolso') ? 'reimbursement' : 'transfer',
          laborStatus: String(r['Estado Laboral'] || 'RH').toUpperCase().trim(),
          observation: String(r['Observación'] || '')
        }));

        setLoading(true);
        const res = await api.uploadPaymentsBulk(paymentsToImport);
        setSuccess(`Carga masiva completada: ${res.imported} órdenes registradas.`);
        loadData();
        onRefresh();
      } catch (err: any) {
        setError(err.message || 'Error al procesar el archivo Excel');
      } finally {
        setLoading(false);
      }
    };
    reader.readAsBinaryString(file);
  };

  // Filters
  const filteredOrders = orders.filter(o =>
    o.providerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    o.providerDocNum.includes(searchQuery) ||
    o.glosa.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const totalsByCurrency = useMemo(() => {
    const soles = filteredOrders.filter(o => (o.currency || 'PEN') === 'PEN').reduce((s, o) => s + o.amount, 0);
    const usd = filteredOrders.filter(o => o.currency === 'USD').reduce((s, o) => s + o.amount, 0);
    return { soles, usd };
  }, [filteredOrders]);

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Órdenes de Compra y Gastos</h1>
          <p className="view-subtitle">Registra adquisiciones, adjunta sustentos de pago (XML/PDF) y aprueba egresos.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}
          >
            <FileSpreadsheet size={16} />
            <span>Carga Masiva Excel</span>
            <input
              type="file"
              accept=".xlsx, .xls"
              onChange={handleExcelImport}
              style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
            />
          </button>
          <button
            className="btn btn-primary"
            onClick={() => { resetForm(); setShowForm(true); }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
          >
            <Plus size={16} />
            <span>Registrar Compra</span>
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Register/Edit Form Modal */}
      {showForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '700px' }}>
            <div className="modal-header">
              <h3>{editingOrder ? 'Editar Orden de Compra' : 'Registrar Nueva Compra / Gasto'}</h3>
              <button className="modal-close" onClick={() => setShowForm(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveOrder} className="grid grid-2" style={{ padding: '1.5rem', gap: '1rem' }}>
              <div className="form-group">
                <label>Proveedor (RUC/DNI) *</label>
                <select
                  className="form-control"
                  value={providerDocNum}
                  onChange={(e) => handleProviderSelect(e.target.value)}
                  required
                >
                  <option value="">-- Seleccionar Proveedor --</option>
                  {providers.map(p => (
                    <option key={p.docNum} value={p.docNum}>{p.name} ({p.docNum})</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Nombre del Proveedor</label>
                <input
                  type="text"
                  className="form-control"
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  readOnly
                />
              </div>

              <div className="form-group">
                <label>Importe *</label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  className="form-control"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label>Moneda</label>
                  <select className="form-control" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    <option value="PEN">Soles (PEN)</option>
                    <option value="USD">Dólares (USD)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Tipo de Cambio (TC)</label>
                  <input
                    type="number"
                    step="0.001"
                    className="form-control"
                    placeholder="Ej. 3.750"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Glosa / Concepto *</label>
                <input
                  type="text"
                  placeholder="Ej. Alquiler oficinas, Plan de Hosting"
                  className="form-control"
                  value={glosa}
                  onChange={(e) => setGlosa(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Categoría</label>
                <select className="form-control" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Servicios Terceros">Servicios Terceros</option>
                  <option value="Suministros">Suministros</option>
                  <option value="Impuestos/Tributos">Impuestos/Tributos</option>
                  <option value="Planilla/Haberes">Planilla/Haberes</option>
                  <option value="Otros Gastos">Otros Gastos</option>
                </select>
              </div>

              <div className="form-group">
                <label>Centro de Costo</label>
                <select className="form-control" value={costCenter} onChange={(e) => setCostCenter(e.target.value)}>
                  <option value="ADMINISTRACION">ADMINISTRACION</option>
                  <option value="OPERACIONES">OPERACIONES</option>
                  <option value="VENTAS">VENTAS</option>
                  <option value="FINANZAS">FINANZAS</option>
                </select>
              </div>

              <div className="form-group">
                <label>Método de Pago</label>
                <select className="form-control" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)}>
                  <option value="transfer">Transferencia Bancaria</option>
                  <option value="reimbursement">Reembolso / Caja Chica</option>
                </select>
              </div>

              <div className="form-group">
                <label>Régimen del Proveedor</label>
                <select className="form-control" value={laborStatus} onChange={(e) => setLaborStatus(e.target.value as any)}>
                  <option value="RH">Recibo por Honorarios (4ta)</option>
                  <option value="PLANILLA">Planilla Ordinaria (5ta)</option>
                </select>
              </div>

              <div className="form-group grid-full">
                <label>Observaciones</label>
                <textarea
                  className="form-control"
                  rows={2}
                  placeholder="Detalles de pago o plazos..."
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                />
              </div>

              <div className="form-group grid-full" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.5rem' }}>
                <input
                  type="checkbox"
                  id="approveNow"
                  checked={approveNow}
                  onChange={(e) => setApproveNow(e.target.checked)}
                  style={{ width: 'auto', cursor: 'pointer' }}
                />
                <label htmlFor="approveNow" style={{ margin: 0, cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                  ¿Aprobar pago directamente?
                </label>
              </div>

              <div className="modal-footer grid-full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Guardar Registro</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* List Search */}
      <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', gap: '0.75rem', maxWidth: '400px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-control"
              style={{ paddingLeft: '2.25rem' }}
              placeholder="Buscar por proveedor o glosa..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Orders List Table */}
      <div className="glass-panel" style={{ padding: '1.5rem' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
            <div className="spinner"></div>
          </div>
        ) : orders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
            No hay órdenes de compra o gastos registrados.
          </div>
        ) : (
          <>
            <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th>Glosa</th>
                  <th>Importe</th>
                  <th>Moneda</th>
                  <th>Sustento / Evidencia</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedOrders.map(o => {
                  let statusClass = 'badge-secondary';
                  let statusText: string = o.status;
                  if (o.status === 'draft') { statusClass = 'badge-secondary'; statusText = 'Borrador'; }
                  else if (o.status === 'pending_support') { statusClass = 'badge-warning'; statusText = 'Sustento Pend.'; }
                  else if (o.status === 'approved_supported') { statusClass = 'badge-info'; statusText = 'Listo para Pago'; }
                  else if (o.status === 'reimbursement_pending') { statusClass = 'badge-warning'; statusText = 'Reembolso Pend.'; }
                  else if (o.status === 'paid') { statusClass = 'badge-success'; statusText = 'Pagado'; }

                  return (
                    <tr key={o.id}>
                      <td>{o.date}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{o.providerName}</div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{o.providerDocNum}</span>
                      </td>
                      <td>{o.glosa}</td>
                      <td style={{ fontWeight: 600 }}>{o.amount.toFixed(2)}</td>
                      <td>
                        <div>{o.currency || 'PEN'}</div>
                        {o.currency === 'USD' && o.exchangeRate && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            TC: {o.exchangeRate.toFixed(3)}
                          </div>
                        )}
                      </td>
                      <td>
                        {o.evidence?.docNum ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.85rem' }}>
                            <Paperclip size={14} style={{ color: 'var(--color-primary)' }} />
                            <span>{o.evidence.type}: {o.evidence.docNum}</span>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '0.1rem 0.25rem', border: 'none', color: 'var(--color-danger)' }}
                              onClick={() => handleDeleteSupport(o.id)}
                              title="Remover sustento"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontStyle: 'italic', color: 'var(--text-muted)', fontSize: '0.85rem' }}>Ninguno</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${statusClass}`}>{statusText}</span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {(o.status === 'draft' || o.status === 'pending_support') && (
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                            onClick={() => setSelectedOrder(o)}
                            title="Aprobar / Sustentar Pago"
                          >
                            <CheckCircle size={14} />
                          </button>
                        )}
                        {o.status !== 'paid' && (
                          <>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                              onClick={() => handleEditClick(o)}
                              title="Editar"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                              onClick={() => handleDeleteClick(o.id)}
                              title="Eliminar"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ 
            marginTop: '1.5rem', 
            paddingTop: '1rem', 
            borderTop: '1px solid var(--border-color)', 
            display: 'flex', 
            justifyContent: 'flex-end', 
            gap: '2rem', 
            flexWrap: 'wrap' 
          }}>
            {totalsByCurrency.soles > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total Soles (PEN):</span>
                <span style={{ fontWeight: 700, color: 'var(--color-success)', fontSize: '1rem' }}>S/. {totalsByCurrency.soles.toFixed(2)}</span>
              </div>
            )}
            {totalsByCurrency.usd > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total Dólares (USD):</span>
                <span style={{ fontWeight: 700, color: 'var(--color-success)', fontSize: '1rem' }}>$ {totalsByCurrency.usd.toFixed(2)}</span>
              </div>
            )}
          </div>
          </>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Mostrando página {currentPage} de {totalPages}
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              >
                Anterior
              </button>
              <button
                className="btn btn-secondary btn-sm"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Support / Upload Modal */}
      {selectedOrder && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>Aprobar / Sustentar Pago</h3>
              <button className="modal-close" onClick={() => setSelectedOrder(null)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ padding: '1.5rem' }}>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
                Orden de <strong>{selectedOrder.providerName}</strong> por <strong>{selectedOrder.currency} {selectedOrder.amount.toFixed(2)}</strong>.
              </p>

              <form onSubmit={handleUploadSupport} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="form-group">
                  <label>Tipo de Comprobante</label>
                  <select className="form-control" value={evidenceType} onChange={(e) => setEvidenceType(e.target.value)}>
                    <option value="Factura">Factura</option>
                    <option value="Boleta de Venta">Boleta de Venta</option>
                    <option value="Recibo por Honorarios">Recibo por Honorarios</option>
                    <option value="Recibo Interno (00)">Recibo Interno (00)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Número de Serie y Correlativo *</label>
                  <input
                    type="text"
                    placeholder="Ej. F001-000045"
                    className="form-control"
                    value={evidenceDocNum}
                    onChange={(e) => setEvidenceDocNum(e.target.value)}
                    required
                  />
                </div>

                {evidenceType !== 'Recibo Interno (00)' && (
                  <div className="form-group">
                    <label>Archivo Comprobante (PDF, XML, Imagen)</label>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button type="button" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', position: 'relative' }}>
                        <Upload size={16} />
                        <span>{evidenceFileName ? 'Cambiar Archivo' : 'Subir Archivo'}</span>
                        <input
                          type="file"
                          accept=".pdf,.xml,.png,.jpg,.jpeg"
                          onChange={handleFileChange}
                          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
                        />
                      </button>
                      {evidenceFileName && (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-primary)', wordBreak: 'break-all' }}>{evidenceFileName}</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="modal-footer" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem', marginTop: '1rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleApproveWithoutSupport}
                    title="Aprobar el egreso directamente en planilla sin adjuntar un sustento físico"
                  >
                    Aprobar Sin Sustento
                  </button>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setSelectedOrder(null)}>Cerrar</button>
                    <button type="submit" className="btn btn-primary">Aprobar</button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { 
  Plus, 
  Search, 
  Trash2, 
  Edit2, 
  Inbox,
  FileText,
  X,
  Send,
  Link2,
  Zap,
  RotateCcw,
  Eye,
  Link2Off,
  Printer
} from 'lucide-react';
import { api } from '../api';

interface SalesOrdersProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

export const SalesOrders: React.FC<SalesOrdersProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Tabs: 'list' (Mis Ventas) or 'received' (Órdenes de Compra Recibidas - Canje intercompany)
  const [activeTab, setActiveTab] = useState<'list' | 'received'>('list');

  // Lists
  const [salesOrders, setSalesOrders] = useState<any[]>([]);
  const [receivedPOs, setReceivedPOs] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);

  // Search/Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // New/Edit Form Modal State
  const [showForm, setShowForm] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editId, setEditId] = useState('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewOrder, setPreviewOrder] = useState<any>(null);

  // Form Fields
  const [customerName, setCustomerName] = useState('');
  const [customerDocType, setCustomerDocType] = useState('RUC');
  const [customerDocNum, setCustomerDocNum] = useState('');
  const [glosa, setGlosa] = useState('');
  const [category, setCategory] = useState('Venta Servicios');
  const [costCenter, setCostCenter] = useState('OFICINA PRINCIPAL');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('PEN');
  const [exchangeRate, setExchangeRate] = useState('');
  const [todayRate, setTodayRate] = useState<number | null>(null);

  // Invoice Emission Modal State
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [availableInvoices, setAvailableInvoices] = useState<any[]>([]);
  const [selectedLinkInvoice, setSelectedLinkInvoice] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowForm(false);
        setShowInvoiceModal(false);
        setShowPreviewModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    loadData();
  }, [activeCompanyCode, refreshTrigger, activeTab]);

  const loadData = async () => {
    if (!activeCompanyCode) {
      setSalesOrders([]);
      setReceivedPOs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [salesList, posList, exRate, companyList] = await Promise.all([
        api.getSales(activeCompanyCode),
        api.getReceivedPOs(activeCompanyCode),
        api.getTodayExchangeRate().catch(() => null),
        api.getCompanies().catch(() => [])
      ]);
      setSalesOrders(salesList);
      setReceivedPOs(posList);
      setCompanies(companyList);
      if (exRate) {
        setTodayRate(exRate.buyRate);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos del pipeline de ventas');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenNewModal = () => {
    setIsEdit(false);
    setCustomerName('');
    setCustomerDocType('RUC');
    setCustomerDocNum('');
    setGlosa('');
    setCategory('Venta Servicios');
    setCostCenter('OFICINA PRINCIPAL');
    setAmount('');
    setCurrency('PEN');
    setExchangeRate(todayRate ? todayRate.toString() : '');
    setShowForm(true);
  };

  const handleOpenEditModal = (so: any) => {
    setIsEdit(true);
    setEditId(so.id);
    setCustomerName(so.customerName);
    setCustomerDocType(so.customerDocType);
    setCustomerDocNum(so.customerDocNum);
    setGlosa(so.glosa);
    setCategory(so.category || 'Venta Servicios');
    setCostCenter(so.costCenter || 'OFICINA PRINCIPAL');
    setAmount(so.amount.toString());
    setCurrency(so.currency || 'PEN');
    setExchangeRate(so.exchangeRate ? so.exchangeRate.toString() : '');
    setShowForm(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!customerDocNum || !amount) {
      setError('Por favor complete los campos obligatorios');
      return;
    }

    const orderData = {
      date: new Date().toISOString().split('T')[0],
      customerName,
      customerDocType,
      customerDocNum,
      glosa,
      category,
      costCenter,
      amount: parseFloat(amount),
      currency,
      companyCode: activeCompanyCode,
      exchangeRate: exchangeRate ? parseFloat(exchangeRate) : undefined
    };

    try {
      if (isEdit) {
        await api.updateSalesOrder(editId, orderData);
        setSuccess('Orden de venta modificada correctamente');
      } else {
        await api.addSalesOrder(orderData);
        setSuccess('Orden de venta registrada en borrador');
      }
      setShowForm(false);
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al guardar orden de venta');
    }
  };

  const handleDeleteOrder = async (id: string) => {
    if (!window.confirm('¿Deseas eliminar esta orden de venta?')) return;
    try {
      await api.deleteSalesOrder(id);
      setSuccess('Orden de venta eliminada');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar orden de venta');
    }
  };

  // Redeeming Intercompany POs
  const handleRedeemPO = async (poId: string) => {
    if (!window.confirm('¿Deseas canjear esta orden de compra y generar automáticamente una orden de venta?')) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.redeemPO(poId, activeCompanyCode);
      setSuccess('Orden de compra canjeada. Venta registrada con éxito.');
      setActiveTab('list');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al canjear orden de compra');
      setLoading(false);
    }
  };

  // Invoice emission handlers
  const handleOpenInvoiceModal = async (id: string) => {
    setSelectedOrderId(id);
    setSelectedLinkInvoice('');
    setError('');
    try {
      const list = await api.getSales(activeCompanyCode);
      // Filter list: only keep records that have an invoice document number and are not draft invoices
      const invoicesOnly = list.filter(s => s.invoice && s.invoice.docNum);
      setAvailableInvoices(invoicesOnly);
      setShowInvoiceModal(true);
    } catch (err: any) {
      setError(err.message || 'Error al cargar comprobantes disponibles');
    }
  };

  const handlePublishSalesOrder = async (orderId: string) => {
    if (!window.confirm('¿Deseas publicar esta Orden de Venta? Se le asignará un correlativo oficial.')) return;
    setError('');
    setSuccess('');
    try {
      await api.updateSalesOrder(orderId, { status: 'published' });
      setSuccess('Orden de venta publicada con éxito.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al publicar orden de venta');
    }
  };

  const handleRevertToDraft = async (orderId: string) => {
    if (!window.confirm('¿Deseas regresar esta Orden de Venta al estado Borrador? El correlativo asignado se liberará.')) return;
    setError('');
    setSuccess('');
    try {
      await api.updateSalesOrder(orderId, { status: 'draft' });
      setSuccess('Orden de venta regresada a Borrador.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al regresar a borrador');
    }
  };

  const handleVoidSalesOrder = async (orderId: string) => {
    if (!window.confirm('¿Deseas anular esta Orden de Venta? Sus montos ya no se considerarán en los totales.')) return;
    setError('');
    setSuccess('');
    try {
      await api.updateSalesOrder(orderId, { status: 'voided' });
      setSuccess('Orden de venta anulada.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al anular orden de venta');
    }
  };

  const handleUndoVoidSalesOrder = async (orderId: string) => {
    setError('');
    setSuccess('');
    try {
      await api.updateSalesOrder(orderId, { status: 'published' });
      setSuccess('Se deshizo la anulación de la orden de venta.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al deshacer anulación');
    }
  };

  const handleUnlinkSalesOrder = async (orderId: string) => {
    if (!window.confirm('¿Deseas desvincular esta Orden de Venta del comprobante?')) return;
    setError('');
    setSuccess('');
    try {
      await api.updateSalesOrder(orderId, { 
        status: 'published',
        invoiceType: null,
        invoiceDocNum: null
      });
      setSuccess('Orden de venta desvinculada con éxito.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al desvincular comprobante');
    }
  };

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!selectedLinkInvoice) {
      setError('Por favor selecciona un comprobante para vincular');
      return;
    }

    const [type, docNum] = selectedLinkInvoice.split('|');

    try {
      await api.updateSalesOrder(selectedOrderId, {
        status: 'emitted',
        invoiceType: type,
        invoiceDocNum: docNum
      });

      setSuccess(`Orden de venta vinculada con éxito al comprobante: ${docNum}`);
      setShowInvoiceModal(false);
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al vincular comprobante');
    }
  };

  // Filters
  const filteredOrders = salesOrders.filter(so => {
    // Only show sales orders (which do not have a detailed item grid)
    const isSalesOrder = !so.itemsJson || so.itemsJson.length === 0;
    if (!isSalesOrder) return false;

    const matchesSearch = 
      so.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      so.customerDocNum.includes(searchQuery) ||
      (so.glosa || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    if (statusFilter === 'all') return matchesSearch;
    return matchesSearch && so.status === statusFilter;
  });

  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);

  const totalsByCurrency = React.useMemo(() => {
    const activeOrders = filteredOrders.filter(o => o.status !== 'voided');
    const soles = activeOrders.filter(o => (o.currency || 'PEN') === 'PEN').reduce((s, o) => s + o.amount, 0);
    const usd = activeOrders.filter(o => o.currency === 'USD').reduce((s, o) => s + o.amount, 0);
    return { soles, usd };
  }, [filteredOrders]);

  return (
    <div className="view-container">
      {/* Hide print CSS block for window.print() */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-order-area, #print-order-area * {
            visibility: visible;
          }
          #print-order-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white !important;
            color: black !important;
            padding: 1.5cm !important;
            box-shadow: none !important;
            border: none !important;
          }
        }
      `}</style>
      <div className="view-header">
        <div>
          <h1 className="view-title">Órdenes de Venta y Facturación</h1>
          <p className="view-subtitle">Administra cotizaciones, canjea órdenes de compra recibidas e ingresa comprobantes electrónicos (CPE).</p>
        </div>
        <div>
          <button className="btn btn-primary" onClick={handleOpenNewModal} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Plus size={16} />
            <span>Registrar Venta</span>
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <button 
          className={`btn ${activeTab === 'list' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('list')}
        >
          Mis Ventas ({salesOrders.filter(so => !so.itemsJson || so.itemsJson.length === 0).length})
        </button>
        <button 
          className={`btn ${activeTab === 'received' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('received')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Inbox size={16} />
          <span>Órdenes de Compra Recibidas ({receivedPOs.length})</span>
        </button>
      </div>

      {activeTab === 'list' ? (
        <>
          {/* Filters Bar */}
          <div className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text" 
                className="form-control"
                style={{ paddingLeft: '2.25rem' }}
                placeholder="Buscar por cliente, documento o concepto..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>Estado:</label>
              <select className="form-control" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">Todos</option>
                <option value="draft">Borrador</option>
                <option value="published">Publicado</option>
                <option value="emitted">Emitido (Vinculado)</option>
                <option value="voided">Anulado</option>
              </select>
            </div>
          </div>

          {/* Sales List Table */}
          <div className="glass-panel" style={{ padding: '1.5rem' }}>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
                <div className="spinner"></div>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                No se encontraron órdenes de venta para los filtros aplicados.
              </div>
            ) : (
              <>
                <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Cliente</th>
                      <th>Glosa / Concepto</th>
                      <th>Monto</th>
                      <th>Moneda</th>
                      <th>Comprobante</th>
                      <th>Estado</th>
                      <th style={{ textAlign: 'right' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedOrders.map(so => {
                      let badgeClass = 'badge-secondary';
                      let badgeText = so.status;
                      if (so.status === 'draft') { badgeClass = 'badge-secondary'; badgeText = 'Borrador'; }
                      else if (so.status === 'published') { badgeClass = 'badge-info'; badgeText = 'Publicado'; }
                      else if (so.status === 'emitted') { badgeClass = 'badge-success'; badgeText = 'Emitido'; }
                      else if (so.status === 'voided') { badgeClass = 'badge-danger'; badgeText = 'Anulado'; }

                      return (
                        <tr key={so.id}>
                          <td>{so.date}</td>
                          <td>
                            <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                              {so.salesOrderCorrelative || 'Borrador'}
                            </div>
                            <div style={{ fontWeight: 600 }}>{so.customerName}</div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{so.customerDocNum}</span>
                          </td>
                          <td>{so.glosa || <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Sin glosa</span>}</td>
                          <td style={{ fontWeight: 600 }}>{so.amount.toFixed(2)}</td>
                          <td>
                        <div>{so.currency || 'PEN'}</div>
                        {so.currency === 'USD' && so.exchangeRate && (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                            TC: {so.exchangeRate.toFixed(3)}
                          </div>
                        )}
                      </td>
                          <td>
                            {so.invoiceDocNum ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.85rem' }}>
                                <FileText size={14} style={{ color: 'var(--color-primary)' }} />
                                <span>{so.invoiceDocNum}</span>
                              </div>
                            ) : (
                              <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Pendiente</span>
                            )}
                          </td>
                          <td>
                            <span className={`badge ${badgeClass}`}>{badgeText}</span>
                          </td>
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {so.status === 'draft' && (
                              <>
                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handlePublishSalesOrder(so.id)}
                                  title="Publicar"
                                >
                                  <Send size={14} />
                                </button>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleOpenEditModal(so)}
                                  title="Editar"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  className="btn btn-danger btn-sm"
                                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleDeleteOrder(so.id)}
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                            {so.status === 'published' && (
                              <>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleRevertToDraft(so.id)}
                                  title="Regresar a Borrador"
                                >
                                  <Inbox size={14} />
                                </button>
                                <button
                                  className="btn btn-info btn-sm"
                                  style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => {
                                    setPreviewOrder(so);
                                    setShowPreviewModal(true);
                                  }}
                                  title="Ver (Vista Previa/Imprimir)"
                                >
                                  <Eye size={14} />
                                </button>
                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ marginRight: '0.35rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleOpenInvoiceModal(so.id)}
                                  title="Vincular con CPE/Comprobante"
                                >
                                  <Link2 size={14} />
                                </button>
                                <button
                                  className="btn btn-danger btn-sm"
                                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleVoidSalesOrder(so.id)}
                                  title="Anular"
                                >
                                  <X size={14} />
                                </button>
                              </>
                            )}
                            {so.status === 'emitted' && (
                              <>
                                <button
                                  className="btn btn-warning btn-sm"
                                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleUnlinkSalesOrder(so.id)}
                                  title="Desvincular"
                                >
                                  <Link2Off size={14} />
                                </button>
                              </>
                            )}
                            {so.status === 'voided' && (
                              <>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                                  onClick={() => handleUndoVoidSalesOrder(so.id)}
                                  title="Deshacer Anulación"
                                >
                                  <RotateCcw size={14} />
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
        </>
      ) : (
        /* Received POs intercompany redemption tab */
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '1rem' }}>Órdenes de Compra Recibidas desde Floubis</h2>
          
          <div className="table-container">
            {receivedPOs.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                No hay órdenes de compra intercompany recibidas para esta empresa.
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha Emisión</th>
                    <th>Empresa Compradora</th>
                    <th>Concepto / Glosa</th>
                    <th>Importe</th>
                    <th>Moneda</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {receivedPOs.map(po => (
                    <tr key={po.id}>
                      <td>{po.date}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{po.buyerCompanyName || 'Empresa Compradora'}</div>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Código: {po.company_code}</span>
                      </td>
                      <td>{po.glosa}</td>
                      <td style={{ fontWeight: 600 }}>{po.amount.toFixed(2)}</td>
                      <td>{po.currency || 'PEN'}</td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                          onClick={() => handleRedeemPO(po.id)}
                        >
                          <Zap size={14} />
                          <span>Canjear por Orden de Venta</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* New/Edit Sales Order Modal */}
      {showForm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h3>{isEdit ? 'Modificar Orden de Venta' : 'Registrar Nueva Venta'}</h3>
              <button className="modal-close" onClick={() => setShowForm(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveOrder} className="grid grid-2" style={{ padding: '1.5rem', gap: '1rem' }}>
              <div className="form-group grid-full">
                <label>Nombre / Razón Social Cliente *</label>
                <input 
                  type="text"
                  className="form-control"
                  placeholder="Ej. Alicorp S.A.A."
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Tipo Documento Cliente</label>
                <select className="form-control" value={customerDocType} onChange={(e) => setCustomerDocType(e.target.value)}>
                  <option value="RUC">RUC</option>
                  <option value="DNI">DNI</option>
                  <option value="CE">C.E.</option>
                </select>
              </div>

              <div className="form-group">
                <label>Nro. Documento Cliente *</label>
                <input 
                  type="text"
                  className="form-control"
                  placeholder="Ej. 20100045612"
                  value={customerDocNum}
                  onChange={(e) => setCustomerDocNum(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Monto de la Venta *</label>
                <input 
                  type="number"
                  step="0.01"
                  className="form-control"
                  placeholder="0.00"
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

              <div className="form-group grid-full">
                <label>Glosa / Concepto de Facturación</label>
                <input 
                  type="text"
                  className="form-control"
                  placeholder="Ej. Servicios de Consultoría en Software de TI"
                  value={glosa}
                  onChange={(e) => setGlosa(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label>Línea / Categoría</label>
                <select className="form-control" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="Venta Servicios">Venta Servicios</option>
                  <option value="Venta Productos">Venta Productos</option>
                  <option value="Otros Ingresos">Otros Ingresos</option>
                </select>
              </div>

              <div className="form-group">
                <label>Centro de Costo</label>
                <select className="form-control" value={costCenter} onChange={(e) => setCostCenter(e.target.value)}>
                  <option value="OFICINA PRINCIPAL">OFICINA PRINCIPAL</option>
                  <option value="PRODUCCION">PRODUCCION</option>
                  <option value="VENTAS DIRECTAS">VENTAS DIRECTAS</option>
                </select>
              </div>

              <div className="modal-footer grid-full">
                <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Registrar Venta</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Linking Modal */}
      {showInvoiceModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>Vincular con Comprobante Emitido</h3>
              <button className="modal-close" onClick={() => setShowInvoiceModal(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitInvoice} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              
              <div className="form-group">
                <label>Selecciona la Factura o Boleta</label>
                <select 
                  className="form-control" 
                  value={selectedLinkInvoice} 
                  onChange={(e) => setSelectedLinkInvoice(e.target.value)}
                  required
                >
                  <option value="" disabled>-- Selecciona un comprobante --</option>
                  {availableInvoices.map(inv => (
                    <option key={inv.id} value={`${inv.invoice.type}|${inv.invoice.docNum}`}>
                      {inv.invoice.type} {inv.invoice.docNum} - {inv.customerName} ({inv.amount.toFixed(2)} {inv.currency})
                    </option>
                  ))}
                </select>
                {availableInvoices.length === 0 && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--color-danger)', marginTop: '0.5rem' }}>
                    No hay comprobantes emitidos en "Facturación y Cobros" disponibles para vincular.
                  </p>
                )}
              </div>

              <div className="modal-footer" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem', marginTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowInvoiceModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={availableInvoices.length === 0}>Vincular Comprobante</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sales Order Preview Modal */}
      {showPreviewModal && previewOrder && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '800px', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
            <div className="modal-header">
              <h3>Vista Previa - Orden de Venta</h3>
              <button className="modal-close" onClick={() => setShowPreviewModal(false)}>
                <X size={20} />
              </button>
            </div>
            
            <div style={{ padding: '1.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
              <div id="print-order-area" style={{ backgroundColor: 'var(--bg-primary)', padding: '2rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                {/* Printable header */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '2rem', marginBottom: '2rem', borderBottom: '2px solid var(--border-color)', paddingBottom: '1.5rem' }}>
                  <div>
                    <h2 style={{ margin: '0 0 0.5rem 0', color: 'var(--color-primary)', fontSize: '1.8rem', fontWeight: 800 }}>
                      {companies.find(c => c.code === activeCompanyCode)?.razonSocial || 'EMPRESA ACTIVA'}
                    </h2>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      RUC: {companies.find(c => c.code === activeCompanyCode)?.ruc || '10000000000'}
                    </p>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                      Dirección Fiscal de la Empresa
                    </p>
                  </div>
                  
                  <div style={{ border: '2px solid var(--color-primary)', borderRadius: '8px', padding: '1rem', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-primary)', letterSpacing: '1px', marginBottom: '0.25rem' }}>
                      R.U.C. {companies.find(c => c.code === activeCompanyCode)?.ruc || '10000000000'}
                    </div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0.25rem 0' }}>
                      ORDEN DE VENTA
                    </div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      {previewOrder.salesOrderCorrelative || 'Borrador'}
                    </div>
                  </div>
                </div>

                {/* Customer Details */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)', marginBottom: '0.5rem' }}>DATOS DEL CLIENTE:</div>
                    <p style={{ margin: '0 0 0.25rem 0' }}><strong>Cliente:</strong> {previewOrder.customerName}</p>
                    <p style={{ margin: 0 }}><strong>{previewOrder.customerDocType}:</strong> {previewOrder.customerDocNum}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)', marginBottom: '0.5rem' }}>DETALLES DE LA ORDEN:</div>
                    <p style={{ margin: '0 0 0.25rem 0' }}><strong>Fecha Emisión:</strong> {previewOrder.date}</p>
                    <p style={{ margin: 0 }}><strong>Moneda:</strong> {previewOrder.currency || 'PEN'}</p>
                  </div>
                </div>

                {/* Items Grid */}
                <table className="table" style={{ width: '100%', fontSize: '0.8rem', marginBottom: '1.5rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'rgba(255,255,255,0.03)' }}>
                      <th>Descripción del Servicio/Producto</th>
                      <th style={{ textAlign: 'right', width: '80px' }}>Cant.</th>
                      <th style={{ textAlign: 'right', width: '120px' }}>P. Unit.</th>
                      <th style={{ textAlign: 'right', width: '120px' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewOrder.itemsJson && previewOrder.itemsJson.length > 0 ? (
                      previewOrder.itemsJson.map((item: any, idx: number) => (
                        <tr key={idx}>
                          <td>{item.description}</td>
                          <td style={{ textAlign: 'right' }}>{item.quantity}</td>
                          <td style={{ textAlign: 'right' }}>{item.price.toFixed(2)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{(item.quantity * item.price).toFixed(2)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td>{previewOrder.glosa || 'Venta general'}</td>
                        <td style={{ textAlign: 'right' }}>1</td>
                        <td style={{ textAlign: 'right' }}>{previewOrder.amount.toFixed(2)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{previewOrder.amount.toFixed(2)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Printable totals summary */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Operación Gravada:</span>
                      <span>{(previewOrder.amount / 1.18).toFixed(2)} {previewOrder.currency || 'PEN'}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>I.G.V. (18%):</span>
                      <span>{(previewOrder.amount - (previewOrder.amount / 1.18)).toFixed(2)} {previewOrder.currency || 'PEN'}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--color-primary)', paddingTop: '0.5rem', fontWeight: 800, fontSize: '1rem' }}>
                      <span>Monto Total:</span>
                      <span style={{ color: 'var(--color-primary)' }}>{previewOrder.amount.toFixed(2)} {previewOrder.currency || 'PEN'}</span>
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '3rem', borderTop: '1px dashed var(--border-color)', paddingTop: '1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Representación impresa de una Orden de Venta. Documento informativo no válido como comprobante de pago SUNAT.
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowPreviewModal(false)}>Cerrar</button>
              <button className="btn btn-primary" onClick={() => window.print()} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Printer size={16} />
                <span>Imprimir / Exportar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

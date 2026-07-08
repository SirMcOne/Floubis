import React, { useEffect, useState, useMemo } from 'react';
import { 
  Plus, 
  Trash2, 
  History, 
  FileText, 
  Send, 
  Check, 
  AlertCircle, 
  X, 
  Search,
  ChevronDown,
  ChevronUp,
  Printer,
  Eye,
  Edit2
} from 'lucide-react';
import { api } from '../api';

interface SalesInvoicesProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

interface InvoiceItem {
  description: string;
  quantity: number;
  price: number;
}

export const SalesInvoices: React.FC<SalesInvoicesProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Tabs: 'invoices' | 'history'
  const [activeTab, setActiveTab] = useState<'invoices' | 'history'>('invoices');

  // Lists
  const [invoices, setInvoices] = useState<any[]>([]);
  const [availableSalesOrders, setAvailableSalesOrders] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  
  // Active company info for printing
  const [companyName, setCompanyName] = useState('Mi Empresa S.A.C.');
  const [companyRuc, setCompanyRuc] = useState('20601234567');

  // Checkbox selection for Group Collection (N Invoices)
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);

  // Search/Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Expanded details rows
  const [expandedInvoiceId, setExpandedInvoiceId] = useState<string | null>(null);

  // New Invoice Modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [editId, setEditId] = useState('');
  const [invoiceTypeSelect, setInvoiceTypeSelect] = useState('01'); // '01' Factura, '03' Boleta
  const [customerName, setCustomerName] = useState('');
  const [customerDocType, setCustomerDocType] = useState('RUC');
  const [customerDocNum, setCustomerDocNum] = useState('');
  const [currency, setCurrency] = useState('PEN');
  const [exchangeRate, setExchangeRate] = useState('');
  const [todayRate, setTodayRate] = useState<number | null>(null);
  const [glosa, setGlosa] = useState('');
  const [category, setCategory] = useState('Venta Servicios');
  const [costCenter, setCostCenter] = useState('OFICINA PRINCIPAL');
  const [items, setItems] = useState<InvoiceItem[]>([
    { description: '', quantity: 1, price: 0 }
  ]);

  const handleOpenNewModal = () => {
    setIsEdit(false);
    setCustomerName('');
    setCustomerDocType('RUC');
    setCustomerDocNum('');
    setGlosa('');
    setCategory('Venta Servicios');
    setCostCenter('OFICINA PRINCIPAL');
    setCurrency('PEN');
    setExchangeRate(todayRate ? todayRate.toString() : '');
    setItems([{ description: '', quantity: 1, price: 0 }]);
    setShowNewModal(true);
  };

  const handleOpenEditModal = (inv: any) => {
    setIsEdit(true);
    setEditId(inv.id);
    setCustomerName(inv.customerName);
    setCustomerDocType(inv.customerDocType);
    setCustomerDocNum(inv.customerDocNum);
    setGlosa(inv.glosa);
    setCategory(inv.category || 'Venta Servicios');
    setCostCenter(inv.costCenter || 'OFICINA PRINCIPAL');
    setCurrency(inv.currency || 'PEN');
    setExchangeRate(inv.exchangeRate ? inv.exchangeRate.toString() : '');
    setItems(inv.itemsJson || [{ description: '', quantity: 1, price: 0 }]);
    setShowNewModal(true);
  };

  // Publish Modal
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [publishDocType, setPublishDocType] = useState('01'); // '01' Factura, '03' Boleta
  const [customSeries, setCustomSeries] = useState('');

  // Collect Modal (Single or Group)
  const [showCollectModal, setShowCollectModal] = useState(false);
  const [collectOpNum, setCollectOpNum] = useState('');
  const [collectDate, setCollectDate] = useState(new Date().toISOString().split('T')[0]);
  const [collectBankId, setCollectBankId] = useState('');

  // Preview Modal
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<any>(null);

  // Escape key listener for closing modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNewModal(false);
        setShowPublishModal(false);
        setShowCollectModal(false);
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
      setInvoices([]);
      setCollections([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [salesList, accList, compList, exRate] = await Promise.all([
        api.getSales(activeCompanyCode),
        api.getBankAccounts(),
        api.getCompanies(),
        api.getTodayExchangeRate().catch(() => null)
      ]);

      const activeComp = compList.find(c => c.code === activeCompanyCode);
      if (activeComp) {
        setCompanyName(activeComp.razon);
        setCompanyRuc(activeComp.ruc);
      }

      if (exRate) {
        setTodayRate(exRate.buyRate);
      }

      if (activeTab === 'invoices') {
        // Filter invoices: show only records that are invoices (either have invoice document number, or have item grid)
        const invoicesOnly = salesList.filter(s => (s.invoice && s.invoice.docNum) || (s.itemsJson && s.itemsJson.length > 0));
        setInvoices(invoicesOnly);
        
        // Published sales orders (Notas de Venta) to redeem
        const publishedOrders = salesList.filter(s => s.status === 'published' && (!s.itemsJson || s.itemsJson.length === 0));
        setAvailableSalesOrders(publishedOrders);
        setBankAccounts(accList.filter(a => a.companyCode === activeCompanyCode));
      } else {
        const list = await api.getCollections(activeCompanyCode);
        setCollections(list);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos de facturación');
    } finally {
      setLoading(false);
    }
  };

  const handleAddItem = () => {
    setItems(prev => [...prev, { description: '', quantity: 1, price: 0 }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length === 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof InvoiceItem, value: any) => {
    setItems(prev => prev.map((item, i) => {
      if (i === index) {
        return { ...item, [field]: value };
      }
      return item;
    }));
  };

  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
  };

  // Redeeming a draft sales order (Nota de Venta)
  const handleRedeemSalesOrder = (orderId: string) => {
    const order = availableSalesOrders.find(o => o.id === orderId);
    if (!order) return;

    setCustomerName(order.customerName);
    setCustomerDocType(order.customerDocType);
    setCustomerDocNum(order.customerDocNum);
    setCurrency(order.currency || 'PEN');
    setGlosa(order.glosa);
    setCategory(order.category || 'Venta Servicios');
    setCostCenter(order.costCenter || 'OFICINA PRINCIPAL');
    setItems([{ description: order.glosa || 'Venta', quantity: 1, price: order.amount }]);
  };

  // Submit form for creation (Save Draft or Emit Directly)
  const handleRegisterInvoiceSubmit = async (e: React.FormEvent, emitDirectly: boolean) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!customerName || !customerDocNum) {
      setError('Por favor ingresa los datos del cliente.');
      return;
    }

    const invalidItem = items.some(item => !item.description || item.price <= 0 || item.quantity <= 0);
    if (invalidItem) {
      setError('Asegúrate de ingresar descripción, cantidad y precio válido para cada ítem.');
      return;
    }

    const totalAmount = calculateTotal();

    try {
      let activeId = '';
      if (isEdit) {
        await api.updateSalesOrder(editId, {
          customerName,
          customerDocType,
          customerDocNum,
          glosa: glosa || items[0].description,
          category,
          costCenter,
          amount: totalAmount,
          currency,
          itemsJson: items,
          exchangeRate: exchangeRate ? parseFloat(exchangeRate) : undefined
        });
        activeId = editId;
      } else {
        const result = await api.addSalesOrder({
          date: new Date().toISOString().split('T')[0],
          customerName,
          customerDocType,
          customerDocNum,
          glosa: glosa || items[0].description,
          category,
          costCenter,
          amount: totalAmount,
          companyCode: activeCompanyCode,
          currency,
          itemsJson: items,
          exchangeRate: exchangeRate ? parseFloat(exchangeRate) : undefined
        });
        activeId = result.id;
      }

      // 2. Publish/Emit directly if selected
      if (emitDirectly) {
        const typeLabel = invoiceTypeSelect === '01' ? 'Factura' : 'Boleta de Venta';
        await api.publishSalesInvoice(activeId, {
          type: typeLabel
        });
        setSuccess('Comprobante emitido y publicado con éxito.');
      } else {
        setSuccess(isEdit ? 'Comprobante actualizado con éxito.' : 'Comprobante registrado como Borrador.');
      }

      setShowNewModal(false);
      
      // Reset form fields
      setCustomerName('');
      setCustomerDocNum('');
      setGlosa('');
      setItems([{ description: '', quantity: 1, price: 0 }]);
      setSelectedInvoiceIds([]);

      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al guardar comprobante');
    }
  };

  // Publish Modal
  const handleOpenPublish = (invoiceId: string) => {
    setSelectedInvoiceId(invoiceId);
    setPublishDocType('01');
    setCustomSeries('');
    setShowPublishModal(true);
  };

  const handlePublishInvoice = async () => {
    setError('');
    setSuccess('');
    try {
      const typeLabel = publishDocType === '01' ? 'Factura' : 'Boleta de Venta';
      await api.publishSalesInvoice(selectedInvoiceId, {
        type: typeLabel,
        docNum: customSeries ? customSeries : undefined
      });

      setSuccess('Comprobante publicado exitosamente.');
      setShowPublishModal(false);
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al publicar comprobante');
    }
  };

  // Open Collect Modal (Single or Group)
  const handleOpenCollect = () => {
    if (selectedInvoiceIds.length === 0) return;
    setCollectOpNum('');
    setCollectDate(new Date().toISOString().split('T')[0]);
    if (bankAccounts.length > 0) {
      setCollectBankId(bankAccounts[0].id);
    }
    setShowCollectModal(true);
  };

  // Process Collections for all selected invoices
  const handleProcessCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const selectedObjects = invoices.filter(inv => selectedInvoiceIds.includes(inv.id));
      
      for (const inv of selectedObjects) {
        await api.collectSalesInvoice(inv.id, {
          opNum: collectOpNum,
          receivedDate: collectDate,
          bankAccountId: collectBankId || undefined,
          amount: inv.amount,
          currency: inv.currency
        });
      }

      setSuccess(`Cobranza registrada con éxito para ${selectedInvoiceIds.length} comprobante(s).`);
      setShowCollectModal(false);
      setSelectedInvoiceIds([]);
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar cobranza');
    }
  };

  // Toggle selection checkbox
  const handleToggleSelectInvoice = (id: string) => {
    setSelectedInvoiceIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Select all published invoices pending payment
  const handleSelectAllPending = () => {
    const pendingIds = filteredInvoices
      .filter(inv => inv.status === 'invoiced')
      .map(inv => inv.id);

    if (selectedInvoiceIds.length === pendingIds.length) {
      setSelectedInvoiceIds([]);
    } else {
      setSelectedInvoiceIds(pendingIds);
    }
  };

  // Delete Invoice
  const handleDeleteInvoice = async (id: string) => {
    if (!window.confirm('¿Seguro que deseas eliminar este comprobante?')) return;
    setError('');
    setSuccess('');
    try {
      await api.deleteSalesOrder(id);
      setSuccess('Comprobante eliminado.');
      loadData();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar comprobante');
    }
  };

  // Open Preview Modal
  const handleOpenPreview = (invoice: any) => {
    setPreviewInvoice(invoice);
    setShowPreviewModal(true);
  };

  // Print Invoice Action
  const handlePrint = () => {
    window.print();
  };

  const filteredInvoices = invoices.filter(inv => {
    const matchesSearch = inv.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.customerDocNum.includes(searchQuery) ||
      inv.glosa.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inv.invoice?.docNum && inv.invoice.docNum.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Calculate sum of selected invoices
  const calculateSelectedTotal = () => {
    const selectedObjects = invoices.filter(inv => selectedInvoiceIds.includes(inv.id));
    const soles = selectedObjects.filter(x => x.currency === 'PEN').reduce((s, x) => s + x.amount, 0);
    const usd = selectedObjects.filter(x => x.currency === 'USD').reduce((s, x) => s + x.amount, 0);
    return { soles, usd };
  };

  const listTotalsByCurrency = useMemo(() => {
    const soles = filteredInvoices.filter(inv => (inv.currency || 'PEN') === 'PEN').reduce((s, inv) => s + inv.amount, 0);
    const usd = filteredInvoices.filter(inv => inv.currency === 'USD').reduce((s, inv) => s + inv.amount, 0);
    return { soles, usd };
  }, [filteredInvoices]);

  const selectedTotals = calculateSelectedTotal();

  return (
    <div className="view-container">
      {/* Hide print CSS block for window.print() */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-invoice-area, #print-invoice-area * {
            visibility: visible;
          }
          #print-invoice-area {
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
          <h1 className="view-title">Facturación y Cobros</h1>
          <p className="view-subtitle">Registra comprobantes de venta, publícalos como CPE y gestiona cobros agrupados a cuenta.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Navigation tabs */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
        <button 
          className={`btn ${activeTab === 'invoices' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('invoices')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <FileText size={16} />
          <span>Facturas y Comprobantes</span>
        </button>
        <button 
          className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('history')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <History size={16} />
          <span>Historial de Cobranza</span>
        </button>
      </div>

      {activeTab === 'invoices' ? (
        <>
          {/* Filters, Batch Action and New Button */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '0.75rem', flex: 1, minWidth: '300px', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input 
                  type="text" 
                  className="form-control" 
                  style={{ paddingLeft: '2.25rem' }} 
                  placeholder="Buscar por cliente, documento o glosa..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
              
              <select 
                className="form-control" 
                style={{ width: '180px' }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">Todos los Estados</option>
                <option value="draft">Borrador</option>
                <option value="invoiced">Publicado (Pendiente)</option>
                <option value="paid">Cancelado (Cobrado)</option>
              </select>

              {/* Group Action Button */}
              {selectedInvoiceIds.length > 0 && (
                <button 
                  className="btn btn-success" 
                  onClick={handleOpenCollect}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}
                >
                  <Check size={16} />
                  <span>Cobrar Seleccionados ({selectedInvoiceIds.length})</span>
                </button>
              )}
            </div>

            <button className="btn btn-primary" onClick={handleOpenNewModal}>
              <Plus size={16} />
              <span>Emitir Factura / CPE</span>
            </button>
          </div>

          {/* Invoices List */}
          <div className="card">
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
                <div className="spinner"></div>
              </div>
            ) : filteredInvoices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
                No se encontraron comprobantes o facturas registradas en este periodo.
              </div>
            ) : (
              <>
                <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: '40px' }}>
                        <input 
                          type="checkbox"
                          onChange={handleSelectAllPending}
                          checked={selectedInvoiceIds.length > 0 && selectedInvoiceIds.length === filteredInvoices.filter(inv => inv.status === 'invoiced').length}
                        />
                      </th>
                      <th style={{ width: '40px' }}></th>
                      <th>Fecha</th>
                      <th>Cliente</th>
                      <th>Documento CPE</th>
                      <th>Glosa / Categoría</th>
                      <th>Monto</th>
                      <th>Moneda</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInvoices.map(inv => {
                      const isExpanded = expandedInvoiceId === inv.id;
                      const isSelected = selectedInvoiceIds.includes(inv.id);
                      const canBeCollected = inv.status === 'invoiced';

                      return (
                        <React.Fragment key={inv.id}>
                          <tr className={isSelected ? 'table-row-selected' : ''} style={{ backgroundColor: isSelected ? 'rgba(16, 185, 129, 0.05)' : '' }}>
                            <td>
                              <input 
                                type="checkbox"
                                disabled={!canBeCollected}
                                checked={isSelected}
                                onChange={() => handleToggleSelectInvoice(inv.id)}
                              />
                            </td>
                            <td>
                              <button 
                                className="btn btn-sm" 
                                style={{ padding: '0.25rem', display: 'flex', alignItems: 'center' }}
                                onClick={() => setExpandedInvoiceId(isExpanded ? null : inv.id)}
                              >
                                {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                              </button>
                            </td>
                            <td>{inv.date}</td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{inv.customerName}</div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{inv.customerDocType}: {inv.customerDocNum}</div>
                            </td>
                            <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                              {inv.invoice?.docNum || '— (Borrador)'}
                            </td>
                            <td>
                              <div>{inv.glosa}</div>
                              <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>{inv.category}</span>
                            </td>
                            <td style={{ fontWeight: 700 }}>
                              {inv.amount.toFixed(2)}
                            </td>
                             <td>
                               <div>{inv.currency || 'PEN'}</div>
                               {inv.currency === 'USD' && inv.exchangeRate && (
                                 <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                   TC: {inv.exchangeRate.toFixed(3)}
                                 </div>
                               )}
                             </td>
                            <td>
                              {inv.status === 'draft' && <span className="badge" style={{ backgroundColor: 'var(--border-color)', color: 'var(--text-primary)' }}>Borrador</span>}
                              {inv.status === 'invoiced' && <span className="badge badge-warning">Publicado</span>}
                              {inv.status === 'paid' && <span className="badge badge-success">Cancelado</span>}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '0.25rem' }}>
                                <button 
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleOpenPreview(inv)}
                                  title="Vista Previa / Imprimir"
                                  style={{ padding: '0.35rem' }}
                                >
                                  <Eye size={14} />
                                </button>
                                
                                {inv.status === 'draft' && (
                                  <>
                                    <button 
                                      className="btn btn-secondary btn-sm" 
                                      style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem', marginRight: '0.25rem' }}
                                      onClick={() => handleOpenEditModal(inv)}
                                      title="Editar Borrador"
                                    >
                                      <Edit2 size={14} />
                                    </button>
                                    <button 
                                      className="btn btn-primary btn-sm" 
                                      style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem' }}
                                      onClick={() => handleOpenPublish(inv.id)}
                                    >
                                      <Send size={12} />
                                      <span>Publicar</span>
                                    </button>
                                    <button 
                                      className="btn btn-sm"
                                      style={{ padding: '0.25rem', color: 'var(--color-danger)' }}
                                      onClick={() => handleDeleteInvoice(inv.id)}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </>
                                )}
                                
                                {inv.status === 'invoiced' && (
                                  <button 
                                    className="btn btn-success btn-sm" 
                                    style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem' }}
                                    onClick={() => {
                                      setSelectedInvoiceIds([inv.id]);
                                      handleOpenCollect();
                                    }}
                                  >
                                    <Check size={12} />
                                    <span>Cobrar</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                          
                          {/* Expanded items view */}
                          {isExpanded && (
                            <tr>
                              <td colSpan={10} style={{ backgroundColor: 'rgba(255,255,255,0.01)', padding: '1rem 1.5rem' }}>
                                <div style={{ fontSize: '0.85rem' }}>
                                  <h4 style={{ margin: '0 0 0.5rem 0', fontWeight: 600, color: 'var(--color-primary)' }}>Detalle de Comprobante / Ítems</h4>
                                  
                                  {inv.itemsJson && inv.itemsJson.length > 0 ? (
                                    <table className="table" style={{ width: '100%', fontSize: '0.8rem', marginTop: '0.5rem' }}>
                                      <thead>
                                        <tr style={{ backgroundColor: 'rgba(0,0,0,0.1)' }}>
                                          <th>Descripción del Ítem</th>
                                          <th style={{ textAlign: 'right', width: '100px' }}>Cantidad</th>
                                          <th style={{ textAlign: 'right', width: '150px' }}>Precio Unit. ({inv.currency})</th>
                                          <th style={{ textAlign: 'right', width: '150px' }}>Total ({inv.currency})</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {inv.itemsJson.map((item: any, i: number) => (
                                          <tr key={i}>
                                            <td>{item.description}</td>
                                            <td style={{ textAlign: 'right' }}>{item.quantity}</td>
                                            <td style={{ textAlign: 'right' }}>{item.price.toFixed(2)}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{(item.quantity * item.price).toFixed(2)}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                      <tfoot>
                                        <tr style={{ fontWeight: 700, borderTop: '1px solid var(--border-color)' }}>
                                          <td colSpan={3} style={{ textAlign: 'right' }}>Total Comprobante:</td>
                                          <td style={{ textAlign: 'right', color: 'var(--color-primary)' }}>{inv.amount.toFixed(2)} {inv.currency}</td>
                                        </tr>
                                      </tfoot>
                                    </table>
                                  ) : (
                                    <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                                      Este comprobante no tiene desglose de ítems. Glosa general: {inv.glosa}
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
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
                {listTotalsByCurrency.soles > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total Soles (PEN):</span>
                    <span style={{ fontWeight: 700, color: 'var(--color-success)', fontSize: '1rem' }}>S/. {listTotalsByCurrency.soles.toFixed(2)}</span>
                  </div>
                )}
                {listTotalsByCurrency.usd > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Total Dólares (USD):</span>
                    <span style={{ fontWeight: 700, color: 'var(--color-success)', fontSize: '1rem' }}>$ {listTotalsByCurrency.usd.toFixed(2)}</span>
                  </div>
                )}
              </div>
              </>
            )}
          </div>
        </>
      ) : (
        /* Historial de Cobros Recibidos */
        <div className="card">
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
              <div className="spinner"></div>
            </div>
          ) : collections.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>
              No se han registrado cobros o abonos en el sistema.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Fecha Cobrado</th>
                    <th>Cliente</th>
                    <th>Comprobante</th>
                    <th>Op. Bancaria</th>
                    <th>Importe Cobrado</th>
                    <th>Moneda</th>
                    <th>Registrado En</th>
                  </tr>
                </thead>
                <tbody>
                  {collections.map(c => (
                    <tr key={c.id}>
                      <td>{c.receivedDate}</td>
                      <td>{c.customerName}</td>
                      <td>{c.salesOrderId}</td>
                      <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{c.operationNumber}</td>
                      <td style={{ fontWeight: 700, color: 'var(--color-success)' }}>{c.amount.toFixed(2)}</td>
                      <td>{c.currency}</td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{new Date(c.reconciledAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL: Nueva Factura / CPE (Friendly & Premium Dual Column Layout) */}
      {showNewModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '1000px', maxWidth: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header">
              <h3>{isEdit ? 'Editar Comprobante / CPE' : 'Registrar Comprobante / CPE'}</h3>
              <button className="modal-close" onClick={() => setShowNewModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={(e) => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div style={{ overflowY: 'auto', flex: 1, padding: '1.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.1fr', gap: '2.5rem' }}>
                  
                  {/* Left Column: Metadata & Client */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Canjear Cotización / Orden de Venta (Nota de Venta)</label>
                      <select 
                        className="form-control"
                        onChange={(e) => handleRedeemSalesOrder(e.target.value)}
                        defaultValue=""
                      >
                        <option value="" disabled>Selecciona una nota de venta para importar datos (Opcional)</option>
                        {availableSalesOrders.map(o => (
                          <option key={o.id} value={o.id}>
                            {o.salesOrderCorrelative || 'Borrador'} - {o.date} - {o.customerName} ({o.amount.toFixed(2)} {o.currency || 'PEN'}) - {o.glosa}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Tipo Comprobante</label>
                        <select className="form-control" value={invoiceTypeSelect} onChange={(e) => setInvoiceTypeSelect(e.target.value)}>
                          <option value="01">Factura Electrónica (F001)</option>
                          <option value="03">Boleta de Venta (B001)</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Moneda</label>
                        <select className="form-control" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                          <option value="PEN">Soles (PEN)</option>
                          <option value="USD">Dólares (USD)</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Tipo Cambio (TC)</label>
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

                    <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Doc. Cliente</label>
                        <select className="form-control" value={customerDocType} onChange={(e) => setCustomerDocType(e.target.value)}>
                          <option value="RUC">RUC</option>
                          <option value="DNI">DNI</option>
                          <option value="EXT">EXT</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Número Documento *</label>
                        <input 
                          type="text" 
                          className="form-control"
                          placeholder="Ej. 20601234567"
                          value={customerDocNum}
                          onChange={(e) => setCustomerDocNum(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Razón Social / Nombre Cliente *</label>
                      <input 
                        type="text" 
                        className="form-control"
                        placeholder="Ej. Constructora Peruana S.A.C."
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        required
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Categoría</label>
                        <select className="form-control" value={category} onChange={(e) => setCategory(e.target.value)}>
                          <option value="Venta Servicios">Venta de Servicios</option>
                          <option value="Venta Mercaderia">Venta de Mercadería</option>
                          <option value="Otros Ingresos">Otros Ingresos</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Centro Costos</label>
                        <select className="form-control" value={costCenter} onChange={(e) => setCostCenter(e.target.value)}>
                          <option value="OFICINA PRINCIPAL">Oficina Principal</option>
                          <option value="PROYECTO NORTE">Proyecto Norte</option>
                          <option value="TALLER CENTRAL">Taller Central</option>
                        </select>
                      </div>
                    </div>

                    <div className="form-group">
                      <label>Glosa General del Comprobante</label>
                      <input 
                        type="text" 
                        className="form-control"
                        placeholder="Ej. Por servicios de asesoría de software del mes..."
                        value={glosa}
                        onChange={(e) => setGlosa(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Right Column: Dynamic Items Grid */}
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 600, letterSpacing: '0.05em', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Detalle de Productos/Servicios</span>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddItem} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Plus size={12} />
                          <span>Añadir Ítem</span>
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '280px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                        {items.map((item, idx) => (
                          <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 120px 40px', gap: '0.5rem', alignItems: 'center' }}>
                            <input 
                              type="text" 
                              className="form-control" 
                              placeholder="Descripción del ítem"
                              value={item.description}
                              onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                              required
                            />
                            <input 
                              type="number" 
                              className="form-control" 
                              placeholder="Cant."
                              min="1"
                              value={item.quantity}
                              onChange={(e) => handleItemChange(idx, 'quantity', parseInt(e.target.value) || 1)}
                              required
                            />
                            <input 
                              type="number" 
                              className="form-control" 
                              placeholder="P. Unit."
                              step="0.01"
                              min="0.01"
                              value={item.price || ''}
                              onChange={(e) => handleItemChange(idx, 'price', parseFloat(e.target.value) || 0)}
                              required
                            />
                            <button 
                              type="button" 
                              className="btn btn-secondary" 
                              style={{ padding: '0.45rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                              disabled={items.length === 1}
                              onClick={() => handleRemoveItem(idx)}
                              title="Eliminar ítem"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Summary Card */}
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.015)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '1.25rem', marginTop: '1.5rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
                        <span>Subtotal (Sin Impuestos):</span>
                        <span style={{ fontWeight: 600 }}>{(calculateTotal() / 1.18).toFixed(2)} {currency}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.6rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.6rem' }}>
                        <span>I.G.V. (18%):</span>
                        <span style={{ fontWeight: 600 }}>{(calculateTotal() - (calculateTotal() / 1.18)).toFixed(2)} {currency}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', fontWeight: 800 }}>
                        <span>Total Comprobante:</span>
                        <span style={{ color: 'var(--color-primary)' }}>{calculateTotal().toFixed(2)} {currency}</span>
                      </div>
                    </div>
                  </div>

                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowNewModal(false)}>Cancelar</button>
                <button type="button" className="btn btn-secondary" onClick={(e) => handleRegisterInvoiceSubmit(e, false)}>
                  {isEdit ? 'Actualizar Borrador' : 'Guardar Borrador'}
                </button>
                <button type="button" className="btn btn-primary" onClick={(e) => handleRegisterInvoiceSubmit(e, true)}>
                  {isEdit ? 'Actualizar y Emitir' : 'Emitir CPE Directo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Publicar CPE */}
      {showPublishModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '450px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Publicar Comprobante Oficial</h2>
              <button className="modal-close" onClick={() => setShowPublishModal(false)}>
                <X size={18} />
              </button>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', margin: '0.5rem 0 1.25rem 0' }}>
              <div className="form-group">
                <label>Tipo de Documento Oficial</label>
                <select className="form-control" value={publishDocType} onChange={(e) => setPublishDocType(e.target.value)}>
                  <option value="01">Factura Electrónica (F001)</option>
                  <option value="03">Boleta de Venta Electrónica (B001)</option>
                </select>
              </div>

              <div className="form-group">
                <label>Serie y Correlativo Personalizado (Opcional)</label>
                <input 
                  type="text" 
                  className="form-control" 
                  placeholder="Ej. F001-000102 (Dejar vacío para correlativo automático)"
                  value={customSeries}
                  onChange={(e) => setCustomSeries(e.target.value)}
                />
              </div>

              <div style={{ backgroundColor: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.2)', padding: '0.75rem', borderRadius: '4px', display: 'flex', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                <AlertCircle size={16} style={{ color: 'var(--color-info)', flexShrink: 0 }} />
                <span>Al publicar, el comprobante se enviará a Sunat y se le asignará el correlativo incremental configurado en maestros.</span>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowPublishModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={handlePublishInvoice}>Publicar y Enviar</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Registrar Cobro (Group Collection for N Invoices) */}
      {showCollectModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '480px' }}>
            <div className="modal-header">
              <h2 className="modal-title">Registrar Cobranza Agrupada</h2>
              <button className="modal-close" onClick={() => setShowCollectModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleProcessCollection}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ padding: '0.75rem', backgroundColor: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', fontWeight: 600 }}>Comprobantes seleccionados: {selectedInvoiceIds.length}</div>
                  
                  {selectedTotals.soles > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Total en Soles:</span>
                      <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>{selectedTotals.soles.toFixed(2)} PEN</span>
                    </div>
                  )}
                  {selectedTotals.usd > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Total en Dólares:</span>
                      <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>{selectedTotals.usd.toFixed(2)} USD</span>
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label>Número de Operación Bancaria</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="Ej. OP-7612348"
                    value={collectOpNum}
                    onChange={(e) => setCollectOpNum(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Fecha de Depósito / Abono</label>
                  <input 
                    type="date" 
                    className="form-control"
                    value={collectDate}
                    onChange={(e) => setCollectDate(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Cuenta Corriente Receptora</label>
                  <select 
                    className="form-control"
                    value={collectBankId}
                    onChange={(e) => setCollectBankId(e.target.value)}
                    required
                  >
                    <option value="" disabled>Selecciona la cuenta corriente</option>
                    {bankAccounts.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.bankName} - {b.accountNumber} ({b.currency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="modal-footer" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCollectModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-success">Registrar Cobranza ({selectedInvoiceIds.length})</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Vista Previa de Factura (Print/PDF Ready) */}
      {showPreviewModal && previewInvoice && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '800px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
            <div className="modal-header" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <h2 className="modal-title">Vista Previa Comprobante</h2>
              <button className="modal-close" onClick={() => setShowPreviewModal(false)}>
                <X size={18} />
              </button>
            </div>
            
            {/* Printable Area */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem 0' }}>
              <div id="print-invoice-area" style={{ backgroundColor: 'var(--card-bg)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '2rem', color: '#fff', fontSize: '0.85rem' }}>
                
                {/* Invoice Header */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '2rem', marginBottom: '2rem' }}>
                  <div>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: 'var(--color-primary)' }}>{companyName}</h2>
                    <p style={{ margin: '0 0 0.25rem 0', color: 'var(--text-secondary)' }}>Actividad: Consultoría y Software</p>
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.75rem' }}>Dirección: San Isidro, Lima - Perú</p>
                  </div>
                  
                  <div style={{ border: '2px solid var(--color-primary)', borderRadius: '6px', padding: '1rem', textAlign: 'center', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>R.U.C. {companyRuc}</div>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem', margin: '0.25rem 0', textTransform: 'uppercase', color: 'var(--color-primary)' }}>
                      {previewInvoice.invoice?.docNum ? previewInvoice.invoice.type : 'Borrador'}
                    </div>
                    <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '1rem' }}>
                      {previewInvoice.invoice?.docNum || '—'}
                    </div>
                  </div>
                </div>

                <hr style={{ border: '0', borderTop: '1px solid var(--border-color)', margin: '1.5rem 0' }} />

                {/* Customer Details */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)', marginBottom: '0.5rem' }}>DATOS DEL ADQUIRIENTE:</div>
                    <p style={{ margin: '0 0 0.25rem 0' }}><strong>Cliente:</strong> {previewInvoice.customerName}</p>
                    <p style={{ margin: 0 }}><strong>{previewInvoice.customerDocType}:</strong> {previewInvoice.customerDocNum}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)', marginBottom: '0.5rem' }}>DETALLES COMERCIALES:</div>
                    <p style={{ margin: '0 0 0.25rem 0' }}><strong>Fecha Emisión:</strong> {previewInvoice.date}</p>
                    <p style={{ margin: 0 }}><strong>Moneda:</strong> {previewInvoice.currency}</p>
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
                    {previewInvoice.itemsJson && previewInvoice.itemsJson.length > 0 ? (
                      previewInvoice.itemsJson.map((item: any, idx: number) => (
                        <tr key={idx}>
                          <td>{item.description}</td>
                          <td style={{ textAlign: 'right' }}>{item.quantity}</td>
                          <td style={{ textAlign: 'right' }}>{item.price.toFixed(2)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{(item.quantity * item.price).toFixed(2)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td>{previewInvoice.glosa}</td>
                        <td style={{ textAlign: 'right' }}>1</td>
                        <td style={{ textAlign: 'right' }}>{previewInvoice.amount.toFixed(2)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{previewInvoice.amount.toFixed(2)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Printable totals summary */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Operación Gravada:</span>
                      <span>{(previewInvoice.amount / 1.18).toFixed(2)} {previewInvoice.currency}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>I.G.V. (18%):</span>
                      <span>{(previewInvoice.amount - (previewInvoice.amount / 1.18)).toFixed(2)} {previewInvoice.currency}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--color-primary)', paddingTop: '0.5rem', fontWeight: 800, fontSize: '1rem' }}>
                      <span>Monto Total:</span>
                      <span style={{ color: 'var(--color-primary)' }}>{previewInvoice.amount.toFixed(2)} {previewInvoice.currency}</span>
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '3rem', borderTop: '1px dashed var(--border-color)', paddingTop: '1rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Representación impresa de {previewInvoice.invoice?.docNum ? previewInvoice.invoice.type : 'un Comprobante Borrador'} emitido en cumplimiento de las normas tributarias.
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowPreviewModal(false)}>Cerrar</button>
              <button className="btn btn-primary" onClick={handlePrint} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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

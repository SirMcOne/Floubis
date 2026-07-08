import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Check,
  X,
  FileImage,
  Building2,
  Plus,
  Trash2,
  FileText
} from 'lucide-react';
import { api } from '../api';
import type { SubscriptionRequest } from '../types';

interface AdminPanelProps {
  refreshTrigger: number;
  onRefresh: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  refreshTrigger,
  onRefresh
}) => {
  const [activeTab, setActiveTab] = useState<'requests' | 'banks' | 'document_types'>('requests');
  const [requests, setRequests] = useState<SubscriptionRequest[]>([]);
  const [banks, setBanks] = useState<Array<{ id: string; name: string; code: string }>>([]);

  // Bank Form
  const [bankName, setBankName] = useState('');
  const [bankCode, setBankCode] = useState('');

  // Document Type Form & State
  const [docTypes, setDocTypes] = useState<Array<{ code: string; description: string }>>([]);
  const [docTypeCode, setDocTypeCode] = useState('');
  const [docTypeDesc, setDocTypeDesc] = useState('');

  const [loading, setLoading] = useState(true);
  const [banksLoading, setBanksLoading] = useState(false);
  const [docTypesLoading, setDocTypesLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [selectedScreenshot, setSelectedScreenshot] = useState<string | null>(null);

  // Load Upgrade Requests
  useEffect(() => {
    async function loadRequests() {
      setLoading(true);
      setError('');
      try {
        const list = await api.getUpgradeRequests();
        setRequests(list);
      } catch (err: any) {
        setError(err.message || 'Error al cargar las solicitudes de suscripción');
      } finally {
        setLoading(false);
      }
    }
    if (activeTab === 'requests') {
      loadRequests();
    }
  }, [activeTab, refreshTrigger]);

  // Load Banks
  const loadBanks = async () => {
    setBanksLoading(true);
    setError('');
    try {
      const list = await api.getBanks();
      setBanks(list);
    } catch (err: any) {
      setError(err.message || 'Error al cargar los bancos soportados');
    } finally {
      setBanksLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'banks') {
      loadBanks();
    }
  }, [activeTab]);

  // Load Document Types
  const loadDocTypes = async () => {
    setDocTypesLoading(true);
    setError('');
    try {
      const list = await api.getDocumentTypes();
      setDocTypes(list);
    } catch (err: any) {
      setError(err.message || 'Error al cargar los tipos de comprobante');
    } finally {
      setDocTypesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'document_types') {
      loadDocTypes();
    }
  }, [activeTab]);

  const handleAddDocType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTypeCode || !docTypeDesc) {
      alert('Por favor complete todos los campos');
      return;
    }
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.addDocumentType({ code: docTypeCode, description: docTypeDesc });
      setSuccess('Tipo de comprobante registrado con éxito');
      setDocTypeCode('');
      setDocTypeDesc('');
      loadDocTypes();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar el tipo de comprobante');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteDocType = async (code: string) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar el tipo de comprobante '${code}'?`)) return;
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.deleteDocumentType(code);
      setSuccess(res.message);
      loadDocTypes();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar el tipo de comprobante');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string) => {
    if (!window.confirm('¿Estás seguro de que deseas APROBAR esta suscripción? El plan del cliente será actualizado.')) return;

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.approveUpgrade(id);
      setSuccess(res.message);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al aprobar la suscripción');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (id: string) => {
    if (!window.confirm('¿Estás seguro de que deseas RECHAZAR esta solicitud?')) return;

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.rejectUpgrade(id);
      setSuccess(res.message);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al rechazar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  const handleAddBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !bankCode.trim()) return;

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      await api.addBank(bankName.toUpperCase().trim(), bankCode.trim());
      setSuccess(`Banco '${bankName.toUpperCase().trim()}' agregado exitosamente`);
      setBankName('');
      setBankCode('');
      loadBanks();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al agregar el banco');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBank = async (id: string) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar este banco? Se deshabilitará para nuevos registros de proveedores.')) return;

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const res = await api.deleteBank(id);
      setSuccess(res.message);
      loadBanks();
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar el banco');
    } finally {
      setLoading(false);
    }
  };

  if (loading && activeTab === 'requests' && requests.length === 0) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-desc">
          <h1>Panel de Control del Administrador</h1>
          <p>Verifica comprobantes de pago de clientes y gestiona los bancos soportados por Floubis</p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
        <button
          onClick={() => setActiveTab('requests')}
          className={`btn ${activeTab === 'requests' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '0.6rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <ShieldCheck size={16} />
          <span>Solicitudes de Suscripción</span>
        </button>
        <button
          onClick={() => setActiveTab('banks')}
          className={`btn ${activeTab === 'banks' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '0.6rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <Building2 size={16} />
          <span>Bancos Admitidos</span>
        </button>
        <button
          onClick={() => setActiveTab('document_types')}
          className={`btn ${activeTab === 'document_types' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '0.6rem 1.2rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <FileText size={16} />
          <span>Tipos de Comprobante</span>
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* REQUESTS TAB */}
      {activeTab === 'requests' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={20} style={{ color: 'var(--color-primary)' }} />
            <span>Solicitudes de Planes</span>
          </h2>

          <div className="table-container">
            {requests.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                No hay solicitudes de suscripción registradas.
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Fecha de Solicitud</th>
                    <th>Usuario</th>
                    <th>Plan Anterior</th>
                    <th>Plan Solicitado</th>
                    <th>Comprobante</th>
                    <th>Estado</th>
                    <th style={{ textAlign: 'right' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((req) => {
                    let badgeClass = 'badge-secondary';
                    if (req.status === 'pending') badgeClass = 'badge-warning';
                    else if (req.status === 'approved') badgeClass = 'badge-success';
                    else if (req.status === 'rejected') badgeClass = 'badge-danger';

                    return (
                      <tr key={req.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {new Date(req.createdAt).toLocaleString('es-PE')}
                        </td>
                        <td style={{ fontWeight: 650, color: 'var(--text-primary)' }}>{req.email}</td>
                        <td>{req.currentPlan}</td>
                        <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{req.requestedPlan}</td>
                        <td>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSelectedScreenshot(req.screenshot)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              fontSize: '0.75rem',
                              padding: '0.35rem 0.65rem'
                            }}
                          >
                            <FileImage size={14} />
                            <span>Ver Voucher</span>
                          </button>
                        </td>
                        <td>
                          <span className={`badge ${badgeClass}`}>{req.status}</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {req.status === 'pending' ? (
                            <div style={{ display: 'inline-flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => handleApprove(req.id)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  backgroundColor: 'var(--color-success)',
                                  borderColor: 'rgba(16, 185, 129, 0.2)'
                                }}
                                title="Aprobar Solicitud"
                              >
                                <Check size={14} />
                                <span>Aprobar</span>
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => handleReject(req.id)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem'
                                }}
                                title="Rechazar Solicitud"
                              >
                                <X size={14} />
                                <span>Rechazar</span>
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              Procesada
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* BANKS TAB */}
      {activeTab === 'banks' && (
        <div style={{ display: 'flex', gap: '1.5rem', flexDirection: 'row', flexWrap: 'wrap' }}>
          {/* List panel */}
          <div className="glass-panel" style={{ padding: '1.5rem', flex: 2, minWidth: '320px' }}>
            <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={20} style={{ color: 'var(--color-primary)' }} />
              <span>Directorio de Bancos Admitidos</span>
            </h2>

            {banksLoading && banks.length === 0 ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
                <div className="spinner"></div>
              </div>
            ) : (
              <div className="table-container">
                {banks.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    No hay bancos registrados en la plataforma.
                  </div>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Código Bancario</th>
                        <th>Nombre del Banco</th>
                        <th style={{ textAlign: 'right' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {banks.map((b) => (
                        <tr key={b.id}>
                          <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{b.code}</td>
                          <td style={{ fontWeight: 500 }}>{b.name}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteBank(b.id)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                padding: '0.35rem 0.6rem'
                              }}
                              title="Eliminar Banco"
                            >
                              <Trash2 size={12} />
                              <span>Eliminar</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>

          {/* Form panel */}
          <div className="glass-panel" style={{ padding: '1.5rem', flex: 1, minWidth: '280px', height: 'fit-content' }}>
            <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Plus size={20} style={{ color: 'var(--color-primary)' }} />
              <span>Registrar Banco</span>
            </h2>

            <form onSubmit={handleAddBank} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label>Nombre del Banco</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ej. BCP, BBVA, BANBIF"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Código del Banco (3 dígitos)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ej. 002, 780"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                  maxLength={3}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                Registrar Banco
              </button>
            </form>
          </div>
        </div>
      )}

      {/* DOCUMENT TYPES TAB */}
      {activeTab === 'document_types' && (
        <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap-reverse' }}>
          {/* List panel */}
          <div className="glass-panel" style={{ padding: '1.5rem', flex: 2, minWidth: '320px' }}>
            <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileText size={20} style={{ color: 'var(--color-primary)' }} />
              <span>Tipos de Comprobante Registrados</span>
            </h2>

            <div className="table-container">
              {docTypesLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                  <div className="spinner"></div>
                </div>
              ) : docTypes.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                  No hay tipos de comprobante registrados.
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Código (SUNAT)</th>
                      <th>Descripción / Nombre</th>
                      <th style={{ textAlign: 'right' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docTypes.map((dt) => (
                      <tr key={dt.code}>
                        <td style={{ fontWeight: 700 }}>{dt.code}</td>
                        <td>{dt.description}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteDocType(dt.code)}
                            title="Eliminar Tipo"
                            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0.35rem' }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Form panel */}
          <div className="glass-panel" style={{ padding: '1.5rem', flex: 1, minWidth: '280px', height: 'fit-content' }}>
            <h2 style={{ fontSize: '1.25rem', color: 'var(--text-primary)', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Plus size={20} style={{ color: 'var(--color-primary)' }} />
              <span>Registrar Tipo de Comprobante</span>
            </h2>

            <form onSubmit={handleAddDocType} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group">
                <label>Código del Comprobante (SUNAT)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ej. 01, 03, 07"
                  value={docTypeCode}
                  onChange={(e) => setDocTypeCode(e.target.value)}
                  maxLength={4}
                  required
                />
              </div>
              <div className="form-group">
                <label>Descripción / Denominación</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Ej. Factura, Boleta de Venta"
                  value={docTypeDesc}
                  onChange={(e) => setDocTypeDesc(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                Registrar Tipo
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Screenshot Modal */}
      {selectedScreenshot && (
        <div className="modal-overlay" onClick={() => setSelectedScreenshot(null)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '800px', backgroundColor: '#000', border: '1px solid rgba(255,255,255,0.1)' }}
          >
            <div className="modal-header" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
              <h3 style={{ color: '#fff' }}>Comprobante de Pago Subido</h3>
              <button className="modal-close" onClick={() => setSelectedScreenshot(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body" style={{ padding: 0, display: 'flex', justifyContent: 'center', backgroundColor: '#000' }}>
              <img
                src={selectedScreenshot}
                alt="Comprobante"
                style={{ width: '100%', maxHeight: '80vh', objectFit: 'contain' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

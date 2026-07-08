import React, { useEffect, useState } from 'react';
import { 
  FileText, 
  CheckCircle2, 
  Clock, 
  TrendingUp, 
  CreditCard,
  Building
} from 'lucide-react';
import { api } from '../api';
import type { PurchaseOrder } from '../types';

interface DashboardProps {
  activeCompanyCode: string;
  onNavigate: (view: string) => void;
  refreshTrigger: number;
}

export const Dashboard: React.FC<DashboardProps> = ({
  activeCompanyCode,
  onNavigate,
  refreshTrigger
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    pendingSupport: 0,
    readyToPayCount: 0,
    readyToPaySum: 0,
    pendingReimbCount: 0,
    pendingReimbSum: 0,
    processedCount: 0
  });
  
  const [subInfo, setSubInfo] = useState<{
    plan: string;
    usage: { companies: number; accounts: number; providers: number };
    limits: { companies: number; accounts: number; providers: number };
  } | null>(null);

  const [recentPayments, setRecentPayments] = useState<PurchaseOrder[]>([]);

  useEffect(() => {
    async function loadDashboardData() {
      setLoading(true);
      setError('');
      try {
        // Fetch subscription info
        const sub = await api.getSubscription();
        setSubInfo(sub);

        // Fetch payments for active company
        if (activeCompanyCode) {
          const payments = await api.getPayments(activeCompanyCode);
          
          // Calculate stats
          let pendingSupport = 0;
          let readyToPayCount = 0;
          let readyToPaySum = 0;
          let pendingReimbCount = 0;
          let pendingReimbSum = 0;
          let processedCount = 0;

          payments.forEach(p => {
            if (p.status === 'draft' || p.status === 'pending_support') {
              pendingSupport++;
            } else if (p.status === 'approved_supported') {
              readyToPayCount++;
              readyToPaySum += p.amount;
            } else if (p.status === 'reimbursement_pending') {
              pendingReimbCount++;
              pendingReimbSum += p.amount;
            } else if (p.status === 'paid') {
              processedCount++;
            }
          });

          setStats({
            pendingSupport,
            readyToPayCount,
            readyToPaySum,
            pendingReimbCount,
            pendingReimbSum,
            processedCount
          });

          // Set 5 most recent payments
          setRecentPayments(payments.slice(0, 5));
        } else {
          // If no companies, set empty stats
          setStats({
            pendingSupport: 0,
            readyToPayCount: 0,
            readyToPaySum: 0,
            pendingReimbCount: 0,
            pendingReimbSum: 0,
            processedCount: 0
          });
          setRecentPayments([]);
        }
      } catch (err: any) {
        setError(err.message || 'Error al cargar los datos del dashboard');
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [activeCompanyCode, refreshTrigger]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  // Format currency
  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(amount);
  };

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-desc">
          <h1>Resumen Financiero</h1>
          <p>Control de facturas, sustentos de compras y exportación de archivos de tesorería</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          <span>{error}</span>
        </div>
      )}

      {!activeCompanyCode ? (
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center' }}>
          <Building size={48} style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }} />
          <h2>No tienes ninguna empresa seleccionada</h2>
          <p style={{ marginBottom: '1.5rem' }}>
            Para comenzar a gestionar tus compras y tesorería, debes registrar una empresa en el catálogo de maestros.
          </p>
          <button className="btn btn-primary" onClick={() => onNavigate('masters')}>
            Ir a Maestros
          </button>
        </div>
      ) : (
        <>
          {/* Stats Grid */}
          <div className="stats-grid">
            {/* Pending Evidences */}
            <div className="glass-panel stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('process2')}>
              <div className="stat-info">
                <span className="stat-label">Pendiente de Sustento (Proc. 2)</span>
                <span className="stat-value">{stats.pendingSupport}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-warning)', marginTop: '0.25rem' }}>
                  Requiere subir XML/PDF
                </span>
              </div>
              <div className="stat-icon">
                <Clock size={20} style={{ color: 'var(--color-warning)' }} />
              </div>
            </div>

            {/* Ready to Settle */}
            <div className="glass-panel stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('process3')}>
              <div className="stat-info">
                <span className="stat-label">Listos para Pagar (Proc. 3)</span>
                <span className="stat-value">{formatMoney(stats.readyToPaySum)}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-primary)', marginTop: '0.25rem' }}>
                  {stats.readyToPayCount} abonos aprobados
                </span>
              </div>
              <div className="stat-icon">
                <TrendingUp size={20} style={{ color: 'var(--color-primary)' }} />
              </div>
            </div>

            {/* Ready to Reimburse */}
            <div className="glass-panel stat-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('process3')}>
              <div className="stat-info">
                <span className="stat-label">Reembolsos Pendientes (Proc. 3)</span>
                <span className="stat-value">{formatMoney(stats.pendingReimbSum)}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-accent)', marginTop: '0.25rem' }}>
                  {stats.pendingReimbCount} devoluciones aprobadas
                </span>
              </div>
              <div className="stat-icon">
                <FileText size={20} style={{ color: 'var(--color-accent)' }} />
              </div>
            </div>

            {/* Paid count */}
            <div className="glass-panel stat-card">
              <div className="stat-info">
                <span className="stat-label">Pagos Completados</span>
                <span className="stat-value">{stats.processedCount}</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-success)', marginTop: '0.25rem' }}>
                  Historial de abonos
                </span>
              </div>
              <div className="stat-icon">
                <CheckCircle2 size={20} style={{ color: 'var(--color-success)' }} />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 350px', gap: '1.5rem', alignItems: 'start' }}>
            {/* Recent Payments Table */}
            <div className="glass-panel" style={{ padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1.1rem', color: '#fff' }}>Últimas Compras y Gastos</h3>
                <button 
                  onClick={() => onNavigate('process1')} 
                  style={{
                    background: 'none', border: 'none', color: 'var(--color-primary)', 
                    fontSize: '0.8rem', cursor: 'pointer', fontWeight: 600
                  }}
                >
                  Ver todas
                </button>
              </div>

              <div className="table-container">
                {recentPayments.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    No hay registros de compras recientes para esta empresa.
                  </div>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Proveedor</th>
                        <th>Glosa / Documento</th>
                        <th>Categoría</th>
                        <th>Monto</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentPayments.map((p) => {
                        let badgeClass = 'badge-secondary';
                        let badgeText: string = p.status;
                        
                        if (p.status === 'draft') {
                          badgeClass = 'badge-secondary';
                          badgeText = 'Borrador';
                        } else if (p.status === 'pending_support') {
                          badgeClass = 'badge-warning';
                          badgeText = 'Sustento Pend.';
                        } else if (p.status === 'approved_supported') {
                          badgeClass = 'badge-info';
                          badgeText = 'Aprobado';
                        } else if (p.status === 'reimbursement_pending') {
                          badgeClass = 'badge-warning';
                          badgeText = 'Reembolso Pend.';
                        } else if (p.status === 'paid') {
                          badgeClass = 'badge-success';
                          badgeText = 'Pagado';
                        }

                        return (
                          <tr key={p.id}>
                            <td style={{ whiteSpace: 'nowrap' }}>{p.date}</td>
                            <td style={{ fontWeight: 500, color: '#fff' }}>{p.providerName}</td>
                            <td>
                              <div style={{ display: 'flex', flexDirection: 'column' }}>
                                <span>{p.glosa}</span>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  {p.providerDocType}: {p.providerDocNum}
                                </span>
                              </div>
                            </td>
                            <td>{p.category}</td>
                            <td style={{ fontWeight: 600, color: '#fff' }}>{formatMoney(p.amount)}</td>
                            <td>
                              <span className={`badge ${badgeClass}`}>{badgeText}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Plan Info Card */}
            {subInfo && (
              <div className="glass-panel glowing" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <CreditCard style={{ color: 'var(--color-primary)' }} />
                  <h3 style={{ fontSize: '1.1rem', color: '#fff' }}>Suscripción Activa</h3>
                </div>

                <div style={{
                  padding: '1rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--color-primary-glow)',
                  border: '1px solid rgba(59, 130, 246, 0.2)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Plan</span>
                  <span style={{
                    fontSize: '1.1rem',
                    fontWeight: 800,
                    color: '#fff',
                    fontFamily: 'var(--font-title)',
                    letterSpacing: '0.05em'
                  }}>{subInfo.plan}</span>
                </div>

                {/* Limits Usage */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
                  {/* Companies Limit */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Empresas</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>
                        {subInfo.usage.companies} / {subInfo.limits.companies === 99999 ? '∞' : subInfo.limits.companies}
                      </span>
                    </div>
                    <div style={{ height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        backgroundColor: 'var(--color-primary)',
                        width: `${Math.min(100, (subInfo.usage.companies / subInfo.limits.companies) * 100)}%`,
                        borderRadius: '3px'
                      }}></div>
                    </div>
                  </div>

                  {/* Bank Accounts Limit */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Cuentas de Banco</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>
                        {subInfo.usage.accounts} / {subInfo.limits.accounts === 99999 ? '∞' : subInfo.limits.accounts}
                      </span>
                    </div>
                    <div style={{ height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        backgroundColor: 'var(--color-accent)',
                        width: `${Math.min(100, (subInfo.usage.accounts / subInfo.limits.accounts) * 100)}%`,
                        borderRadius: '3px'
                      }}></div>
                    </div>
                  </div>

                  {/* Providers Limit */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Proveedores</span>
                      <span style={{ fontWeight: 600, color: '#fff' }}>
                        {subInfo.usage.providers} / {subInfo.limits.providers === 99999 ? '∞' : subInfo.limits.providers}
                      </span>
                    </div>
                    <div style={{ height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        backgroundColor: 'var(--color-success)',
                        width: `${Math.min(100, (subInfo.usage.providers / subInfo.limits.providers) * 100)}%`,
                        borderRadius: '3px'
                      }}></div>
                    </div>
                  </div>
                </div>

                <button 
                  className="btn btn-secondary btn-sm" 
                  style={{ width: '100%', marginTop: '0.5rem' }}
                  onClick={() => onNavigate('subscription')}
                >
                  Gestionar Plan
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

import React from 'react';
import {
  LayoutDashboard,
  Settings,
  CreditCard,
  ShieldCheck,
  LogOut,
  Building2,
  Wallet,
  ShoppingBag,
  Briefcase,
  DollarSign,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  FileText
} from 'lucide-react';
import type { User } from '../types';

interface SidebarProps {
  currentView: string;
  onViewChange: (view: string) => void;
  user: User | null;
  onLogout: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  user,
  onLogout,
  collapsed,
  onToggleCollapse
}) => {
  if (!user) return null;

  const isClient = user.role === 'client';
  const isAdmin = user.role === 'admin';

  return (
    <aside style={{
      width: collapsed ? '76px' : '260px',
      transition: 'width 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
      backgroundColor: 'var(--bg-secondary)',
      borderRight: '1px solid var(--border-color)',
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      flexShrink: 0,
      overflowX: 'hidden'
    }} className="sidebar-aside">
      {/* Brand Header */}
      <div style={{
        padding: '1.5rem 1rem',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'space-between',
        gap: '0.25rem',
        height: '70px',
        boxSizing: 'border-box'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
          <Building2 style={{ color: 'var(--color-primary)', width: '28px', height: '28px', flexShrink: 0 }} />
          {!collapsed && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{
                fontFamily: 'var(--font-title)',
                fontWeight: 800,
                fontSize: '1.2rem',
                color: '#fff',
                letterSpacing: '-0.02em',
                lineHeight: 1.1
              }}>FLOUBIS</span>
              <span style={{
                fontSize: '0.6rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.05em'
              }}>Logistics & Cash</span>
            </div>
          )}
        </div>
        
        {/* Toggle Button */}
        <button 
          onClick={onToggleCollapse}
          style={{
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            padding: '0.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '4px',
            transition: 'all 0.2s',
            marginLeft: collapsed ? '0' : '0.5rem'
          }}
          className="sidebar-toggle-btn"
          title={collapsed ? "Expandir Menú" : "Contraer Menú"}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Navigation List */}
      <nav style={{
        padding: '1rem 0.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        flex: 1,
        overflowY: 'auto'
      }}>
        {isClient && (
          <>
            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'dashboard' ? 'active' : ''}`}
              onClick={() => onViewChange('dashboard')}
              title="Resumen"
            >
              <LayoutDashboard size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Resumen</span>}
            </button>

            {/* Compras section */}
            {!collapsed ? (
              <div className="sidebar-section-header">Módulo Compras</div>
            ) : (
              <div className="sidebar-section-divider" />
            )}

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'purchases_orders' ? 'active' : ''}`}
              onClick={() => onViewChange('purchases_orders')}
              title="Órdenes de Compra"
            >
              <ShoppingBag size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Órdenes de Compra</span>}
            </button>

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'purchases_payments' ? 'active' : ''}`}
              onClick={() => onViewChange('purchases_payments')}
              title="Planillas y Pagos"
            >
              <DollarSign size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Planillas y Pagos</span>}
            </button>

            {/* Ventas section */}
            {!collapsed ? (
              <div className="sidebar-section-header">Módulo Ventas</div>
            ) : (
              <div className="sidebar-section-divider" />
            )}

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'sales_orders' ? 'active' : ''}`}
              onClick={() => onViewChange('sales_orders')}
              title="Órdenes de Venta"
            >
              <Briefcase size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Órdenes de Venta</span>}
            </button>

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'sales_collections' ? 'active' : ''}`}
              onClick={() => onViewChange('sales_collections')}
              title="Facturación y Cobros"
            >
              <FileText size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Facturación y Cobros</span>}
            </button>

            {/* Tesorería section */}
            {!collapsed ? (
              <div className="sidebar-section-header">Módulo Tesorería</div>
            ) : (
              <div className="sidebar-section-divider" />
            )}

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'treasury_console' ? 'active' : ''}`}
              onClick={() => onViewChange('treasury_console')}
              title="Consola de Tesorería"
            >
              <Wallet size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Consola de Tesorería</span>}
            </button>

            {/* Configuración section */}
            {!collapsed ? (
              <div className="sidebar-section-header">Configuración</div>
            ) : (
              <div className="sidebar-section-divider" />
            )}

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'masters' ? 'active' : ''}`}
              onClick={() => onViewChange('masters')}
              title="Maestros (Catálogos)"
            >
              <Settings size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Maestros (Catálogos)</span>}
            </button>

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'subscription' ? 'active' : ''}`}
              onClick={() => onViewChange('subscription')}
              title="Suscripción"
            >
              <CreditCard size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Suscripción</span>}
            </button>

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'api_docs' ? 'active' : ''}`}
              onClick={() => onViewChange('api_docs')}
              title="Documentación API"
            >
              <BookOpen size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Documentación API</span>}
            </button>
          </>
        )}

        {isAdmin && (
          <>
            {!collapsed ? (
              <div className="sidebar-section-header">Administrador</div>
            ) : (
              <div className="sidebar-section-divider" />
            )}

            <button
              className={`sidebar-link ${collapsed ? 'sidebar-collapsed-link' : ''} ${currentView === 'admin_panel' ? 'active' : ''}`}
              onClick={() => onViewChange('admin_panel')}
              title="Aprobar Suscripciones"
            >
              <ShieldCheck size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>Aprobar Suscripciones</span>}
            </button>
          </>
        )}
      </nav>

      {/* Footer Info with Switch Role & Logout */}
      <div style={{
        padding: collapsed ? '0.75rem 0.5rem' : '1rem',
        borderTop: '1px solid var(--border-color)',
        backgroundColor: 'rgba(0, 0, 0, 0.15)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem'
      }}>
        {/* User Card */}
        <div style={{ overflow: 'hidden' }}>
          {!collapsed ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
              <span style={{
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#fff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }} title={user.email}>{user.email}</span>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.15rem' }}>
                <span className={`badge ${isAdmin ? 'badge-danger' : 'badge-success'}`} style={{ fontSize: '0.6rem', padding: '0.1rem 0.4rem' }}>
                  {user.role}
                </span>
                {isClient && (
                  <span className="badge badge-info" style={{ fontSize: '0.6rem', padding: '0.1rem 0.4rem' }}>
                    {user.subscription}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'var(--color-primary)',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.9rem',
              margin: '0 auto'
            }} title={user.email}>
              {user.email.substring(0, 1).toUpperCase()}
            </div>
          )}
        </div>

        {/* Logout Button */}
        <button
          onClick={onLogout}
          className="btn btn-danger btn-sm"
          style={{
            width: '100%',
            fontSize: '0.75rem',
            padding: '0.4rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: collapsed ? '0' : '0.25rem'
          }}
          title="Cerrar Sesión"
        >
          <LogOut size={12} style={{ flexShrink: 0 }} />
          {!collapsed && <span>Cerrar Sesión</span>}
        </button>
      </div>

      {/* Embedded Sidebar CSS */}
      <style>{`
        .sidebar-link {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.7rem 0.75rem;
          border-radius: var(--radius-sm);
          border: none;
          background: none;
          color: var(--text-secondary);
          font-family: var(--font-sans);
          font-weight: 500;
          font-size: 0.9rem;
          cursor: pointer;
          width: 100%;
          text-align: left;
          transition: all var(--transition-fast);
        }

        .sidebar-link:hover {
          color: #ffffff;
          background-color: rgba(255, 255, 255, 0.03);
        }

        .sidebar-link.active {
          color: #ffffff;
          background-color: var(--color-primary-glow);
          border-left: 3px solid var(--color-primary);
          padding-left: calc(0.75rem - 3px);
        }

        .sidebar-link.active svg {
          color: var(--color-primary);
        }

        .sidebar-collapsed-link {
          justify-content: center;
          padding-left: 0.75rem;
          padding-right: 0.75rem;
        }

        .sidebar-section-header {
          font-size: 0.65rem;
          color: var(--text-muted);
          fontWeight: 700;
          padding: 0.75rem 0.5rem 0.25rem 0.5rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .sidebar-section-divider {
          border-bottom: 1px solid rgba(255,255,255,0.05);
          margin: 0.5rem 0;
        }
      `}</style>
    </aside>
  );
};

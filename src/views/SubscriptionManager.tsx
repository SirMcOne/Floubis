import React, { useEffect, useState } from 'react';
import { 
  CreditCard, 
  Upload, 
  Check, 
  Lock, 
  Copy, 
  Eye, 
  EyeOff, 
  Clock, 
  AlertCircle,
  Code,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import { api } from '../api';

interface SubscriptionManagerProps {
  refreshTrigger: number;
  onRefresh: () => void;
}

export const SubscriptionManager: React.FC<SubscriptionManagerProps> = ({
  refreshTrigger,
  onRefresh
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [data, setData] = useState<{
    plan: string;
    apiToken: string | null;
    usage: { companies: number; accounts: number; providers: number };
    limits: { companies: number; accounts: number; providers: number };
    pendingUpgrade: { id: string; requested: string } | null;
  } | null>(null);

  const [clearPurchases, setClearPurchases] = useState(true);
  const [clearSales, setClearSales] = useState(false);
  const [clearTreasury, setClearTreasury] = useState(false);

  const handleClearData = async () => {
    if (!clearPurchases && !clearSales && !clearTreasury) {
      alert('Debes seleccionar al menos un módulo para limpiar.');
      return;
    }

    const selectedModulesText = [];
    if (clearPurchases) selectedModulesText.push('COMPRAS Y PLANILLAS');
    if (clearSales) selectedModulesText.push('VENTAS Y COBRANZAS');
    if (clearTreasury) selectedModulesText.push('CONCILIACIÓN Y TESORERÍA');

    const confirmation1 = window.confirm(
      `¿ESTÁS SEGURO? Esta acción es irreversible y eliminará de forma permanente todos los datos seleccionados (${selectedModulesText.join(', ')}) de todas tus empresas registradas.`
    );
    if (!confirmation1) return;

    const confirmation2 = window.prompt(
      'Por seguridad, escribe "ELIMINAR TODO" en mayúsculas para proceder:'
    );
    if (confirmation2 !== 'ELIMINAR TODO') {
      alert('Confirmación incorrecta. Acción cancelada.');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const modules = [];
      if (clearPurchases) modules.push('purchases');
      if (clearSales) modules.push('sales');
      if (clearTreasury) modules.push('treasury');

      const res = await api.clearData({ modules });
      setSuccess(res.message);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar los datos seleccionados');
      setLoading(false);
    }
  };

  const [requestedPlan, setRequestedPlan] = useState<'PREMIUM' | 'ENTERPRISE'>('PREMIUM');
  const [screenshot, setScreenshot] = useState<string>('');
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function loadSubscription() {
      setLoading(true);
      setError('');
      try {
        const sub = await api.getSubscription();
        setData(sub);
      } catch (err: any) {
        setError(err.message || 'Error al obtener datos de suscripción');
      } finally {
        setLoading(false);
      }
    }
    loadSubscription();
  }, [refreshTrigger]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setScreenshot(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRequestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!screenshot) {
      setError('Por favor, sube una captura de pantalla del comprobante de pago');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const res = await api.requestUpgrade(requestedPlan, screenshot);
      setSuccess(res.message);
      setScreenshot('');
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al enviar solicitud de actualización');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (data?.apiToken) {
      navigator.clipboard.writeText(data.apiToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (loading && !data) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <div className="spinner"></div>
      </div>
    );
  }

  const isFree = data?.plan === 'FREE';
  const isPremium = data?.plan === 'PREMIUM';
  const isEnterprise = data?.plan === 'ENTERPRISE';

  // Sample integration command
  const curlSample = `curl -X POST "http://localhost:5000/api/v1/orders" \\
  -H "Authorization: Bearer ${data?.apiToken || 'TU_API_TOKEN'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "providerDocNum": "20100302269",
    "amount": 250.75,
    "currency": "PEN",
    "glosa": "OC-4890",
    "category": "Alquileres",
    "costCenter": "CASA HACIENDA"
  }'`;

  return (
    <div className="view-container">
      <div className="view-header">
        <div className="view-title-desc">
          <h1>Gestión de Suscripción</h1>
          <p>Revisa tus límites de uso, solicita mejoras y administra tu token de integración API</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem', alignItems: 'start' }}>
        {/* Left: Plan details & API integration */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Active Plan Detail Card */}
          <div className="glass-panel glowing" style={{ padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <div>
                <span className="stat-label">Plan Actual</span>
                <h2 style={{ fontSize: '2rem', marginTop: '0.25rem', marginBottom: 0 }}>{data?.plan}</h2>
              </div>
              <div className="stat-icon" style={{ width: '60px', height: '60px', backgroundColor: 'var(--color-primary-glow)' }}>
                <CreditCard size={28} style={{ color: 'var(--color-primary)' }} />
              </div>
            </div>

            <p style={{ fontSize: '0.9rem', marginBottom: '1.5rem' }}>
              {isFree && 'Tu cuenta Free te permite probar el aplicativo con límites reducidos. Ideal para pequeñas sucursales.'}
              {isPremium && 'Tu plan Premium te permite gestionar múltiples empresas y cuentas corrientes con límites ampliados e integración API.'}
              {isEnterprise && 'Posees un plan Enterprise con acceso totalmente ilimitado y soporte para API de integración.'}
            </p>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
              <h3 style={{ fontSize: '1rem', color: '#fff', marginBottom: '1rem' }}>Límites de Uso de la Cuenta</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Companies limit */}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Empresas Registradas</span>
                  <span style={{ fontWeight: 600, color: '#fff' }}>
                    {data?.usage.companies} de {data?.limits.companies === 99999 ? 'Ilimitado' : data?.limits.companies}
                  </span>
                </div>

                {/* Bank Accounts limit */}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Cuentas de Banco por Empresa</span>
                  <span style={{ fontWeight: 600, color: '#fff' }}>
                    {data?.usage.accounts} de {data?.limits.accounts === 99999 ? 'Ilimitado' : data?.limits.accounts}
                  </span>
                </div>

                {/* Providers limit */}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Proveedores y Colaboradores</span>
                  <span style={{ fontWeight: 600, color: '#fff' }}>
                    {data?.usage.providers} de {data?.limits.providers === 99999 ? 'Ilimitado' : data?.limits.providers}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* API Token Card */}
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
              <Code size={20} style={{ color: 'var(--color-accent)' }} />
              <h3 style={{ fontSize: '1.1rem', color: '#fff' }}>Integración API (Sistemas Externos)</h3>
            </div>

            {isFree ? (
              <div style={{
                padding: '1.25rem',
                backgroundColor: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-sm)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem'
              }}>
                <Lock size={20} style={{ color: 'var(--color-warning)', flexShrink: 0, marginTop: '0.1rem' }} />
                <div>
                  <h4 style={{ fontSize: '0.9rem', color: '#fff', marginBottom: '0.25rem' }}>API Bloqueada</h4>
                  <p style={{ fontSize: '0.8rem' }}>
                    La integración vía API con tokens de seguridad está reservada para los planes <strong>PREMIUM</strong> y <strong>ENTERPRISE</strong>. 
                    Mejora tu plan para habilitar la sincronización con tus ERPs locales.
                  </p>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <p style={{ fontSize: '0.85rem' }}>
                  Utiliza este token en la cabecera HTTP <code>Authorization: Bearer &lt;TOKEN&gt;</code> para registrar órdenes de compra automáticamente desde tus propios sistemas.
                </p>

                {/* Token Box */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  backgroundColor: 'rgba(0, 0, 0, 0.3)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.75rem 1rem'
                }}>
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={data?.apiToken || ''}
                    readOnly
                    style={{
                      flex: 1,
                      background: 'none',
                      border: 'none',
                      color: 'var(--color-success)',
                      fontFamily: 'monospace',
                      fontSize: '0.95rem',
                      outline: 'none'
                    }}
                  />
                  <button 
                    onClick={() => setShowToken(!showToken)}
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                    title={showToken ? 'Ocultar Token' : 'Mostrar Token'}
                  >
                    {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <button 
                    onClick={copyToClipboard}
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}
                    title="Copiar al portapapeles"
                  >
                    {copied ? <Check size={16} style={{ color: 'var(--color-success)' }} /> : <Copy size={16} />}
                  </button>
                </div>

                {/* Sample block */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 650 }}>EJEMPLO DE INTEGRACIÓN (cURL):</span>
                  <pre style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.4)',
                    padding: '1rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.75rem',
                    overflowX: 'auto',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-secondary)',
                    fontFamily: 'monospace',
                    lineHeight: 1.5
                  }}>
                    {curlSample}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Upgrade subscription form */}
        <div className="glass-panel" style={{ padding: '2rem' }}>
          <h2>Mejorar de Plan</h2>
          
          {data?.pendingUpgrade ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '3rem 1.5rem',
              textAlign: 'center',
              gap: '1.25rem',
              backgroundColor: 'rgba(0, 0, 0, 0.1)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)'
            }}>
              <Clock size={40} style={{ color: 'var(--color-warning)' }} />
              <div>
                <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '0.5rem' }}>Solicitud Pendiente</h3>
                <p style={{ fontSize: '0.85rem' }}>
                  Tu solicitud para ascender al plan <strong>{data.pendingUpgrade.requested}</strong> está siendo revisada por el Administrador. 
                  En breve se completará la verificación de tu comprobante de pago.
                </p>
              </div>
            </div>
          ) : isEnterprise ? (
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '3rem 1.5rem',
              textAlign: 'center',
              gap: '1.25rem',
              backgroundColor: 'rgba(16, 185, 129, 0.05)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid rgba(16, 185, 129, 0.1)'
            }}>
              <Check size={40} style={{ color: 'var(--color-success)' }} />
              <div>
                <h3 style={{ fontSize: '1.1rem', color: '#fff', marginBottom: '0.5rem' }}>Plan Máximo</h3>
                <p style={{ fontSize: '0.85rem' }}>
                  Actualmente posees el plan <strong>ENTERPRISE</strong>. Tienes acceso completo e ilimitado a todas las características y registros de la plataforma.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleRequestUpgrade} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <p style={{ fontSize: '0.9rem' }}>
                Para solicitar una mejora de plan, selecciona el plan de tu interés, realiza el depósito en la cuenta corriente indicada y adjunta una captura de pantalla del voucher o transferencia.
              </p>

              <div className="form-group">
                <label>Seleccionar Plan</label>
                <div style={{ display: 'flex', gap: '1rem', marginTop: '0.25rem' }}>
                  {isFree && (
                    <label style={{
                      flex: 1,
                      border: '1px solid ' + (requestedPlan === 'PREMIUM' ? 'var(--color-primary)' : 'var(--border-color)'),
                      backgroundColor: requestedPlan === 'PREMIUM' ? 'var(--color-primary-glow)' : 'transparent',
                      padding: '1rem',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem'
                    }}>
                      <input 
                        type="radio" 
                        name="plan" 
                        checked={requestedPlan === 'PREMIUM'} 
                        onChange={() => setRequestedPlan('PREMIUM')}
                        style={{ display: 'none' }}
                      />
                      <span style={{ color: '#fff', fontWeight: 650, fontSize: '0.95rem' }}>PREMIUM</span>
                      <span style={{ fontSize: '0.75rem', textTransform: 'none' }}>2 Empresas, 2 Cuentas, 20 Prov. + API</span>
                    </label>
                  )}
                  <label style={{
                    flex: 1,
                    border: '1px solid ' + (requestedPlan === 'ENTERPRISE' ? 'var(--color-primary)' : 'var(--border-color)'),
                    backgroundColor: requestedPlan === 'ENTERPRISE' ? 'var(--color-primary-glow)' : 'transparent',
                    padding: '1rem',
                    borderRadius: 'var(--radius-sm)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem'
                  }}>
                    <input 
                      type="radio" 
                      name="plan" 
                      checked={requestedPlan === 'ENTERPRISE'} 
                      onChange={() => setRequestedPlan('ENTERPRISE')}
                      style={{ display: 'none' }}
                    />
                    <span style={{ color: '#fff', fontWeight: 650, fontSize: '0.95rem' }}>ENTERPRISE</span>
                    <span style={{ fontSize: '0.75rem', textTransform: 'none' }}>Registros Ilimitados + API + Soporte</span>
                  </label>
                </div>
              </div>

              {/* Bank Transfer Instructions */}
              <div style={{
                padding: '1rem',
                backgroundColor: 'rgba(0,0,0,0.2)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.85rem'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#fff', fontWeight: 600, marginBottom: '0.5rem' }}>
                  <AlertCircle size={14} style={{ color: 'var(--color-primary)' }} />
                  <span>Depósito para Suscripción mensual:</span>
                </div>
                <div>Banco: <strong>BBVA</strong></div>
                <div>Cuenta Corriente: <strong>0011-0211-000200451675</strong></div>
                <div>CCI: <strong>00110211000200451675</strong></div>
                <div style={{ marginTop: '0.5rem', color: 'var(--color-primary)', fontWeight: 600 }}>
                  Costo: {requestedPlan === 'PREMIUM' ? 'S/. 50.00 / mes' : 'S/. 150.00 / mes'}
                </div>
              </div>

              {/* Upload screenshot */}
              <div className="form-group">
                <label>Captura del Comprobante de Pago</label>
                {screenshot ? (
                  <div style={{
                    position: 'relative',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-sm)',
                    overflow: 'hidden',
                    height: '180px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0, 0, 0, 0.4)'
                  }}>
                    <img 
                      src={screenshot} 
                      alt="Voucher" 
                      style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                    />
                    <button 
                      type="button"
                      onClick={() => setScreenshot('')}
                      className="btn btn-danger btn-sm"
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        padding: '0.25rem 0.5rem',
                        fontSize: '0.7rem'
                      }}
                    >
                      Remover
                    </button>
                  </div>
                ) : (
                  <label className="file-dropzone">
                    <Upload size={32} />
                    <div>
                      <p style={{ fontWeight: 600, color: '#fff', marginBottom: '0.25rem' }}>Haz clic para subir imagen</p>
                      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Formatos aceptados: PNG, JPG, JPEG (Máx. 5MB)</p>
                    </div>
                    <input 
                      type="file" 
                      accept="image/*" 
                      onChange={handleFileChange}
                      style={{ display: 'none' }}
                    />
                  </label>
                )}
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Solicitar Upgrade
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Danger Zone */}
      <div className="glass-panel" style={{
        marginTop: '2rem',
        padding: '2rem',
        border: '1px solid rgba(239, 68, 68, 0.2)',
        backgroundColor: 'rgba(239, 68, 68, 0.02)',
        borderRadius: 'var(--radius-md)'
      }}>
        <h2 style={{
          fontSize: '1.25rem',
          color: 'var(--color-danger)',
          marginBottom: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem'
        }}>
          <AlertTriangle size={20} />
          <span>Zona de Peligro (Danger Zone)</span>
        </h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
          Las acciones de esta sección son irreversibles y afectan permanentemente a tus datos. 
          Selecciona qué módulos de transacciones deseas limpiar para todas tus empresas registradas (tus maestros de empresas, cuentas bancarias y directorio de proveedores no serán modificados).
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', textTransform: 'none', fontWeight: 'normal', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
            <input 
              type="checkbox" 
              checked={clearPurchases} 
              onChange={(e) => setClearPurchases(e.target.checked)} 
              style={{ width: '16px', height: '16px', cursor: 'pointer' }}
            />
            <span>
              <strong>Módulo de Compras y Pagos:</strong> Eliminar órdenes de compra, comprobantes e historial de planillas de pago generadas.
            </span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', textTransform: 'none', fontWeight: 'normal', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
            <input 
              type="checkbox" 
              checked={clearSales} 
              onChange={(e) => setClearSales(e.target.checked)} 
              style={{ width: '16px', height: '16px', cursor: 'pointer' }}
            />
            <span>
              <strong>Módulo de Ventas y Facturación:</strong> Eliminar cotizaciones, comprobantes emitidos e historial de cobranza.
            </span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', textTransform: 'none', fontWeight: 'normal', color: 'var(--text-primary)', fontSize: '0.85rem' }}>
            <input 
              type="checkbox" 
              checked={clearTreasury} 
              onChange={(e) => setClearTreasury(e.target.checked)} 
              style={{ width: '16px', height: '16px', cursor: 'pointer' }}
            />
            <span>
              <strong>Módulo de Conciliación y Tesorería:</strong> Vaciar el historial de conciliaciones bancarias (abonos/cargos) y restaurar estados previos.
            </span>
          </label>
        </div>

        <button
          className="btn btn-danger"
          onClick={handleClearData}
          style={{
            backgroundColor: 'var(--color-danger)',
            borderColor: 'rgba(239, 68, 68, 0.2)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.5rem',
            fontWeight: 600
          }}
        >
          <Trash2 size={16} />
          <span>Limpiar Módulos Seleccionados</span>
        </button>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { 
  BookOpen, 
  Terminal, 
  Key, 
  Copy, 
  Check, 
  Eye, 
  EyeOff, 
  AlertTriangle 
} from 'lucide-react';
import { api } from '../api';

interface ApiDocsProps {
  refreshTrigger: number;
}

export const ApiDocs: React.FC<ApiDocsProps> = ({ refreshTrigger }) => {
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [showToken, setShowToken] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  useEffect(() => {
    loadSubscription();
  }, [refreshTrigger]);

  const loadSubscription = async () => {
    try {
      setLoading(true);
      const data = await api.getSubscription();
      setSubscription(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyToken = () => {
    if (subscription?.apiToken) {
      navigator.clipboard.writeText(subscription.apiToken);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  const isApiAllowed = subscription?.plan?.toUpperCase() === 'PREMIUM' || subscription?.plan?.toUpperCase() === 'ENTERPRISE';
  const apiToken = subscription?.apiToken || 'TU_API_TOKEN';

  const curlSample = `curl -X POST "http://localhost:5000/api/v1/orders" \\
  -H "Authorization: Bearer ${apiToken}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "providerDocNum": "20100302269",
    "amount": 1450.00,
    "currency": "PEN",
    "glosa": "Adquisición de licencias de software",
    "category": "Tecnología",
    "costCenter": "TI",
    "paymentMethod": "transfer"
  }'`;

  const pythonSample = `import requests

url = "http://localhost:5000/api/v1/orders"
headers = {
    "Authorization": "Bearer ${apiToken}",
    "Content-Type": "application/json"
}
payload = {
    "providerDocNum": "20100302269",
    "amount": 1450.00,
    "currency": "PEN",
    "glosa": "Adquisición de licencias de software",
    "category": "Tecnología",
    "costCenter": "TI",
    "paymentMethod": "transfer"
}

response = requests.post(url, headers=headers, json=payload)
print(response.json())`;

  const nodeSample = `const url = "http://localhost:5000/api/v1/orders";
const token = "${apiToken}";

fetch(url, {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${token}\`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    providerDocNum: "20100302269",
    amount: 1450.00,
    currency: "PEN",
    glosa: "Adquisición de licencias de software",
    category: "Tecnología",
    costCenter: "TI",
    paymentMethod: "transfer"
  })
})
.then(res => res.json())
.then(data => console.log(data))
.catch(err => console.error(err));`;

  return (
    <div className="view-container">
      <div className="view-header">
        <div>
          <h1 className="view-title">Documentación e Integración de API</h1>
          <p className="view-subtitle">Guía técnica para automatizar el registro de facturas y órdenes de compra desde tus ERPs u otros sistemas.</p>
        </div>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', margin: '3rem 0' }}>
          <div className="spinner"></div>
        </div>
      ) : (
        <div className="grid grid-3" style={{ alignItems: 'flex-start', gap: '2rem' }}>
          {/* Main API Info */}
          <div className="grid-full" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Token Section */}
            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Key size={18} style={{ color: 'var(--color-primary)' }} />
                Token de Autenticación
              </h3>
              
              {!isApiAllowed ? (
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', backgroundColor: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '1rem', borderRadius: '4px', marginTop: '1rem' }}>
                  <AlertTriangle size={24} style={{ color: '#ef4444', flexShrink: 0 }} />
                  <p style={{ fontSize: '0.85rem', margin: 0 }}>
                    La integración vía API está deshabilitada en tu plan actual (<strong>{subscription?.plan?.toUpperCase()}</strong>). 
                    Por favor solicita una mejora al plan <strong>PREMIUM</strong> o <strong>ENTERPRISE</strong> en la sección de <strong style={{ textDecoration: 'underline', cursor: 'pointer' }}>Suscripción</strong> para activar tu token.
                  </p>
                </div>
              ) : (
                <div style={{ marginTop: '1rem' }}>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                    Utiliza este token en la cabecera HTTP <code>Authorization: Bearer &lt;TOKEN&gt;</code> para autenticar tus peticiones.
                  </p>
                  
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
                      <input 
                        type={showToken ? 'text' : 'password'}
                        value={subscription?.apiToken || ''}
                        readOnly
                        className="form-control"
                        style={{ fontFamily: 'monospace', letterSpacing: showToken ? '0' : '0.2em', paddingRight: '3rem' }}
                      />
                      <button 
                        onClick={() => setShowToken(!showToken)}
                        style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                      >
                        {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <button className="btn btn-primary" onClick={handleCopyToken} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {copiedToken ? <Check size={16} /> : <Copy size={16} />}
                      <span>{copiedToken ? 'Copiado' : 'Copiar Token'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Endpoints Table */}
            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <BookOpen size={18} style={{ color: 'var(--color-primary)' }} />
                Endpoints Disponibles
              </h3>
              
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px' }}>Método</th>
                      <th>Ruta</th>
                      <th>Descripción</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><span className="badge badge-success" style={{ fontSize: '0.65rem' }}>GET</span></td>
                      <td><code>/api/v1/providers</code></td>
                      <td>Obtiene el catálogo de proveedores y sus cuentas CCI.</td>
                    </tr>
                    <tr>
                      <td><span className="badge badge-info" style={{ fontSize: '0.65rem' }}>POST</span></td>
                      <td><code>/api/v1/orders</code></td>
                      <td>Registra una orden de compra para validación o pago.</td>
                    </tr>
                    <tr>
                      <td><span className="badge badge-success" style={{ fontSize: '0.65rem' }}>GET</span></td>
                      <td><code>/api/v1/orders/:id</code></td>
                      <td>Verifica el estado de sustento o pago de una orden.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Parameters description */}
            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Terminal size={18} style={{ color: 'var(--color-primary)' }} />
                Parámetros para registrar Orden (`POST /api/v1/orders`)
              </h3>
              
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Campo</th>
                      <th>Tipo</th>
                      <th>Requerido</th>
                      <th>Descripción</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><code>providerDocNum</code></td>
                      <td>String</td>
                      <td><span style={{ color: 'var(--color-danger)' }}>Sí</span></td>
                      <td>RUC del proveedor (debe estar pre-registrado en el directorio).</td>
                    </tr>
                    <tr>
                      <td><code>amount</code></td>
                      <td>Number</td>
                      <td><span style={{ color: 'var(--color-danger)' }}>Sí</span></td>
                      <td>Monto total del comprobante.</td>
                    </tr>
                    <tr>
                      <td><code>currency</code></td>
                      <td>String</td>
                      <td><span style={{ color: 'var(--color-danger)' }}>Sí</span></td>
                      <td>Moneda (<code>PEN</code> o <code>USD</code>).</td>
                    </tr>
                    <tr>
                      <td><code>glosa</code></td>
                      <td>String</td>
                      <td>No</td>
                      <td>Descripción o concepto de la compra.</td>
                    </tr>
                    <tr>
                      <td><code>category</code></td>
                      <td>String</td>
                      <td>No</td>
                      <td>Categoría de costo (por defecto "Servicios Terceros").</td>
                    </tr>
                    <tr>
                      <td><code>costCenter</code></td>
                      <td>String</td>
                      <td>No</td>
                      <td>Centro de costos (por defecto "ADMINISTRACION").</td>
                    </tr>
                    <tr>
                      <td><code>paymentMethod</code></td>
                      <td>String</td>
                      <td>No</td>
                      <td>Método de pago (<code>transfer</code> o <code>reimbursement</code>).</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right sidebar: Code Samples */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Terminal size={18} style={{ color: 'var(--color-primary)' }} />
                Ejemplo: CURL
              </h3>
              <pre style={{ backgroundColor: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '4px', fontSize: '0.75rem', overflowX: 'auto', border: '1px solid var(--border-color)', color: '#a855f7' }}>
                {curlSample}
              </pre>
            </div>

            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Terminal size={18} style={{ color: 'var(--color-primary)' }} />
                Ejemplo: Python
              </h3>
              <pre style={{ backgroundColor: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '4px', fontSize: '0.75rem', overflowX: 'auto', border: '1px solid var(--border-color)', color: '#38bdf8' }}>
                {pythonSample}
              </pre>
            </div>

            <div className="card">
              <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                <Terminal size={18} style={{ color: 'var(--color-primary)' }} />
                Ejemplo: Node.js
              </h3>
              <pre style={{ backgroundColor: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '4px', fontSize: '0.75rem', overflowX: 'auto', border: '1px solid var(--border-color)', color: '#22c55e' }}>
                {nodeSample}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

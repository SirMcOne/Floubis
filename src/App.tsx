import { useEffect, useState } from 'react';
import './App.css';
import { api } from './api';
import type { User, Company } from './types';
import { Sidebar } from './components/Sidebar';
import { CompanySelector } from './components/CompanySelector';
import { Dashboard } from './views/Dashboard';
import { MastersManager } from './views/MastersManager';
import { SubscriptionManager } from './views/SubscriptionManager';
import { AdminPanel } from './views/AdminPanel';
import { PurchasesOrders } from './views/PurchasesOrders';
import { PurchasesPayments } from './views/PurchasesPayments';
import { SalesOrders } from './views/SalesOrders';
import { SalesInvoices } from './views/SalesInvoices';
import { TreasuryConsole } from './views/TreasuryConsole';
import { ApiDocs } from './views/ApiDocs';
import { Mail, Lock, User as UserIcon, ArrowRight, Sun, Moon, Menu } from 'lucide-react';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompanyCode, setActiveCompanyCode] = useState('');
  
  const [currentView, setCurrentView] = useState<string>('dashboard');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Bi-currency PEN/USD states
  const [exchangeRate, setExchangeRate] = useState({ buyRate: 3.745, sellRate: 3.778 });

  // Load today's exchange rate from API or manual overrides
  useEffect(() => {
    if (user && user.role === 'client') {
      api.getTodayExchangeRate()
        .then(rate => {
          setExchangeRate({ buyRate: rate.buyRate, sellRate: rate.sellRate });
        })
        .catch(err => console.error('Error fetching today rate', err));
    }
  }, [user, refreshTrigger]);

  // Form states for login
  const [isLoginView, setIsLoginView] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Check session on load
  useEffect(() => {
    const active = api.getCurrentUser();
    if (active) {
      setUser(active);
      if (active.role === 'admin') {
        setCurrentView('admin_panel');
      } else {
        setCurrentView('dashboard');
      }
    } else {
      setUser(null);
    }
  }, []);

  // Fetch companies when user changes or global refresh occurs
  useEffect(() => {
    if (user && user.role === 'client') {
      api.getCompanies()
        .then((list) => {
          setCompanies(list);
          if (list.length > 0) {
            // Set active company to first if not set or invalid
            const exists = list.some((c) => c.code === activeCompanyCode);
            if (!exists) {
              setActiveCompanyCode(list[0].code);
            }
          } else {
            setActiveCompanyCode('');
          }
        })
        .catch(() => {
          // silent error
        });
    } else {
      setCompanies([]);
      setActiveCompanyCode('');
    }
  }, [user, refreshTrigger]);

  const triggerGlobalRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const logged = await api.login(email, password);
      setUser(logged);
      if (logged.role === 'admin') {
        setCurrentView('admin_panel');
      } else {
        setCurrentView('dashboard');
      }
      setEmail('');
      setPassword('');
      triggerGlobalRefresh();
    } catch (err: any) {
      setAuthError(err.message || 'Error al iniciar sesión');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setAuthError('Las contraseñas no coinciden');
      return;
    }
    setAuthError('');
    setAuthLoading(true);
    try {
      const logged = await api.register(email, password);
      setUser(logged);
      setCurrentView('dashboard');
      setEmail('');
      setPassword('');
      setFullName('');
      setConfirmPassword('');
      triggerGlobalRefresh();
    } catch (err: any) {
      setAuthError(err.message || 'Error al registrarse');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    api.logout();
    setUser(null);
    setCompanies([]);
    setActiveCompanyCode('');
    setCurrentView('dashboard');
  };

  if (!user) {
    // RENDER LANDING PAGE WITH AUTH CARDS
    return (
      <div className="landing-wrapper">
        <header className="landing-header">
          <div className="landing-logo">Floubis</div>
          <nav className="landing-nav">
            <button className={`landing-nav-btn ${!isLoginView ? 'active' : ''}`} onClick={() => { setIsLoginView(false); setAuthError(''); }}>Inicio</button>
            <button className="landing-nav-btn" onClick={() => window.open('https://github.com', '_blank')}>Doc</button>
            <button className={`landing-nav-btn primary ${isLoginView ? 'active' : ''}`} onClick={() => { setIsLoginView(true); setAuthError(''); }}>Acceder</button>
            
            <button 
              className="theme-toggle-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </nav>
        </header>

        <main className="landing-body">
          <div className="landing-left">
            <span className="landing-tag">Plataforma SAAS</span>
            <h1 className="landing-title">Gestiona tus compras a tiempo real</h1>
            <p className="landing-subtitle">
              Controla todas tus compras, rinde tus gastos mediante evidencias digitales y exporta tus archivos de abonos masivos al banco.
            </p>
          </div>

          <div className="landing-right">
            <div className="landing-card animate-fadeIn">
              <h3 className="landing-card-title">
                {isLoginView ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </h3>
              <p className="landing-card-subtitle">
                {isLoginView ? 'Ingresa tus credenciales para continuar' : 'Regístrate para gestionar tus compras'}
              </p>

              {authError && <div className="alert alert-danger" style={{ fontSize: '0.85rem', margin: '0 0 0.5rem 0' }}>{authError}</div>}

              <form onSubmit={isLoginView ? handleLogin : handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {!isLoginView && (
                  <div className="landing-input-wrapper">
                    <UserIcon className="landing-input-icon" size={18} />
                    <input 
                      type="text" 
                      className="landing-input"
                      placeholder="Nombre Completo"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required={!isLoginView}
                    />
                  </div>
                )}

                <div className="landing-input-wrapper">
                  <Mail className="landing-input-icon" size={18} />
                  <input 
                    type="email" 
                    className="landing-input"
                    placeholder="Correo Electrónico"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="landing-input-wrapper">
                  <Lock className="landing-input-icon" size={18} />
                  <input 
                    type="password" 
                    className="landing-input"
                    placeholder="Contraseña"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                {!isLoginView && (
                  <div className="landing-input-wrapper">
                    <Lock className="landing-input-icon" size={18} />
                    <input 
                      type="password" 
                      className="landing-input"
                      placeholder="Confirmar Contraseña"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required={!isLoginView}
                    />
                  </div>
                )}

                <button 
                  type="submit" 
                  className="btn btn-primary" 
                  style={{ 
                    width: '100%', 
                    marginTop: '0.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.8rem'
                  }} 
                  disabled={authLoading}
                >
                  <span>{authLoading ? 'Procesando...' : (isLoginView ? 'Iniciar Sesión' : 'Crear Cuenta')}</span>
                  {!authLoading && <ArrowRight size={16} />}
                </button>
              </form>

              <div style={{ textAlign: 'center', fontSize: '0.85rem', marginTop: '0.5rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {isLoginView ? '¿No tienes cuenta?' : '¿Ya tienes una cuenta?'}
                </span>{' '}
                <button 
                  onClick={() => {
                    setIsLoginView(!isLoginView);
                    setAuthError('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    textDecoration: 'underline'
                  }}
                >
                  {isLoginView ? 'Regístrate aquí' : 'Inicia sesión aquí'}
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // RENDER APP MAIN FRAME
  return (
    <div className="app-container">
      {/* Sidebar Navigation */}
      <Sidebar 
        currentView={currentView}
        onViewChange={setCurrentView}
        user={user}
        onLogout={handleLogout}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Container */}
      <main className="main-content">
        
        {/* Top Navbar Header */}
        <header style={{
          height: '70px',
          borderBottom: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-secondary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 2rem',
          flexShrink: 0
        }}>
          {/* Active Company context switcher (only for client) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {user.role === 'client' && (
              <button 
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="mobile-hamburger-btn"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.25rem'
                }}
                title="Menú"
              >
                <Menu size={20} />
              </button>
            )}
            {user.role === 'client' && (
              <CompanySelector 
                companies={companies}
                activeCompanyCode={activeCompanyCode}
                onCompanyChange={setActiveCompanyCode}
                onAddCompanyClick={() => setCurrentView('masters')}
              />
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {user.role === 'client' && (
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                T.C. Compra: {exchangeRate.buyRate.toFixed(3)} | Venta: {exchangeRate.sellRate.toFixed(3)}
              </span>
            )}
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Sesión iniciada como: <strong style={{ color: 'var(--text-primary)' }}>{user.email}</strong>
            </span>
            <button 
              className="theme-toggle-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              style={{
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-primary)'
              }}
              title={theme === 'dark' ? 'Activar modo claro' : 'Activar modo oscuro'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        {/* View Router */}
        <div style={{ flex: 1, overflowY: 'auto', position: 'relative' }}>
          {authLoading && (
            <div className="loading-overlay">
              <div className="spinner"></div>
            </div>
          )}
          
          {currentView === 'dashboard' && user.role === 'client' && (
            <Dashboard 
              activeCompanyCode={activeCompanyCode}
              onNavigate={setCurrentView}
              refreshTrigger={refreshTrigger}
            />
          )}

          {currentView === 'purchases_orders' && user.role === 'client' && (
            <PurchasesOrders 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'purchases_payments' && user.role === 'client' && (
            <PurchasesPayments 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'sales_orders' && user.role === 'client' && (
            <SalesOrders 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'sales_collections' && user.role === 'client' && (
            <SalesInvoices 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'treasury_console' && user.role === 'client' && (
            <TreasuryConsole 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'masters' && user.role === 'client' && (
            <MastersManager 
              activeCompanyCode={activeCompanyCode}
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'subscription' && user.role === 'client' && (
            <SubscriptionManager 
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}

          {currentView === 'api_docs' && user.role === 'client' && (
            <ApiDocs 
              refreshTrigger={refreshTrigger}
            />
          )}

          {currentView === 'admin_panel' && user.role === 'admin' && (
            <AdminPanel 
              refreshTrigger={refreshTrigger}
              onRefresh={triggerGlobalRefresh}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;

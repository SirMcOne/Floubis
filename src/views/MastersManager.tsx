import React, { useEffect, useState } from 'react';
import { 
  Building2, 
  CreditCard, 
  Users, 
  Plus, 
  Search, 
  AlertTriangle,
  Check,
  Upload,
  Download,
  Trash2,
  Edit2,
  Coins,
  FileText
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { api } from '../api';
import type { Company, BankAccount, Provider } from '../types';

interface MastersManagerProps {
  activeCompanyCode: string;
  refreshTrigger: number;
  onRefresh: () => void;
}

export const MastersManager: React.FC<MastersManagerProps> = ({
  activeCompanyCode,
  refreshTrigger,
  onRefresh
}) => {
  const [activeTab, setActiveTab] = useState<string>('companies');
  
  // Exchange Rate States
  const [todayRate, setTodayRate] = useState<any>(null);
  const [manualBuyRate, setManualBuyRate] = useState('');
  const [manualSellRate, setManualSellRate] = useState('');

  // Correlatives States
  const [correlativesList, setCorrelativesList] = useState<any[]>([]);
  const [documentTypesList, setDocumentTypesList] = useState<any[]>([]);
  const [selectedDocType, setSelectedDocType] = useState('01');
  const [configSeries, setConfigSeries] = useState('');
  const [configCorr, setConfigCorr] = useState('');

  // Load Exchange rates / correlatives
  useEffect(() => {
    if (activeTab === 'exchange_rates') {
      loadExchangeRates();
    } else if (activeTab === 'correlatives') {
      loadCorrelatives();
    }
  }, [activeTab, activeCompanyCode, refreshTrigger]);

  const loadExchangeRates = async () => {
    try {
      const rate = await api.getTodayExchangeRate();
      setTodayRate(rate);
      setManualBuyRate(rate.buyRate.toString());
      setManualSellRate(rate.sellRate.toString());
    } catch (e) {
      console.error(e);
    }
  };

  const loadCorrelatives = async () => {
    if (!activeCompanyCode) return;
    try {
      const list = await api.getCorrelatives(activeCompanyCode);
      setCorrelativesList(list);
      const docs = await api.getDocumentTypes();
      setDocumentTypesList(docs);
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await api.updateExchangeRate(parseFloat(manualBuyRate), parseFloat(manualSellRate));
      setSuccess('Tipo de cambio actualizado manualmente');
      loadExchangeRates();
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Error al guardar tipo de cambio');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCorrelative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configSeries || !configCorr) {
      alert('Complete todos los campos');
      return;
    }
    try {
      setLoading(true);
      await api.updateCorrelative({
        companyCode: activeCompanyCode,
        documentTypeCode: selectedDocType,
        series: configSeries.toUpperCase().trim(),
        correlative: parseInt(configCorr)
      });
      setSuccess('Correlativo configurado correctamente');
      loadCorrelatives();
      setConfigSeries('');
      setConfigCorr('');
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Error al guardar correlativo');
    } finally {
      setLoading(false);
    }
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Data lists
  const [companies, setCompanies] = useState<Company[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [banksList, setBanksList] = useState<Array<{ id: string; name: string; code: string }>>([]);

  // Subscription limit info
  const [limits, setLimits] = useState<{
    plan: string;
    usage: { companies: number; accounts: number; providers: number };
    limits: { companies: number; accounts: number; providers: number };
  } | null>(null);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Modals state
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showProviderModal, setShowProviderModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);

  // Form states - Company
  const [compCode, setCompCode] = useState('');
  const [compRuc, setCompRuc] = useState('');
  const [compRazon, setCompRazon] = useState('');

  // Form states - Account
  const [accCompany, setAccCompany] = useState('');
  const [accBank, setAccBank] = useState('BBVA');
  const [accBankCode, setAccBankCode] = useState('');
  const [accNro, setAccNro] = useState(1);
  const [accCurrency, setAccCurrency] = useState<'PEN' | 'USD'>('PEN');
  const [accNumber, setAccNumber] = useState('');

  // Form states - Provider
  const [provDocType, setProvDocType] = useState('DNI');
  const [provDocNum, setProvDocNum] = useState('');
  const [provName, setProvName] = useState('');
  const [provAccount, setProvAccount] = useState('');
  const [provCci, setProvCci] = useState('');
  const [provBank, setProvBank] = useState('BBVA');
  const [provLabor, setProvLabor] = useState<'RH' | 'PLANILLA'>('RH');
  const [cciAutoCalculated, setCciAutoCalculated] = useState(false);

  // Form states - Client
  const [clientIsEdit, setClientIsEdit] = useState(false);
  const [clientEditId, setClientEditId] = useState('');
  const [clientDocType, setClientDocType] = useState('RUC');
  const [clientDocNum, setClientDocNum] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');

  // Escape key modal close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCompanyModal(false);
        setShowAccountModal(false);
        setShowProviderModal(false);
        setShowClientModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Load all lists
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError('');
      try {
        const comps = await api.getCompanies();
        setCompanies(comps);

        const accs = await api.getBankAccounts();
        setAccounts(accs);

        const provs = await api.getProviders();
        setProviders(provs);

        const cls = await api.getClients();
        setClients(cls);

        const sub = await api.getSubscription();
        setLimits(sub);

        const banksData = await api.getBanks();
        setBanksList(banksData);

        if (comps.length > 0 && !accCompany) {
          const defaultComp = comps.find(c => c.code === activeCompanyCode)?.code || comps[0].code;
          setAccCompany(defaultComp);
        }

        // Set default banks in forms if list loaded
        if (banksData.length > 0) {
          setProvBank(prev => prev && banksData.some(b => b.name === prev) ? prev : banksData[0].name);
          setAccBank(prev => prev && banksData.some(b => b.name === prev) ? prev : banksData[0].name);
          setAccBankCode(prev => prev && banksData.some(b => b.code === prev) ? prev : banksData[0].code);
        }
      } catch (err: any) {
        setError(err.message || 'Error al cargar catálogos maestros');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [refreshTrigger, activeTab]);

  const downloadProviderTemplate = () => {
    const csvContent = "\uFEFF" // UTF-8 BOM
      + "Tipo Documento (DNI/RUC),Numero Documento,Razon Social o Nombre,Numero de Cuenta,CCI,Banco,Situacion Laboral (RH/PLANILLA)\n"
      + "RUC,20507893148,PROVEEDOR MOCK S.A.,001102110002004567,00110211000200456711,BBVA,RH\n"
      + "DNI,46285428,GUTIERREZ QUIN GINA PAOLA,001102110002004516,00110211000200451675,BBVA,RH\n";
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "plantilla_proveedores.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleProviderBulkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (rawData.length < 2) {
          alert('El archivo está vacío o no contiene suficientes filas.');
          return;
        }

        const providersToImport = [];
        for (let i = 1; i < rawData.length; i++) {
          const row = rawData[i];
          if (!row || row.length === 0 || !row[1] || !row[2]) continue;

          providersToImport.push({
            docType: String(row[0] || 'DNI').trim(),
            docNum: String(row[1] || '').trim(),
            name: String(row[2] || '').trim(),
            accountNumber: String(row[3] || '').trim(),
            cci: String(row[4] || '').trim(),
            bank: String(row[5] || '').trim().toUpperCase(),
            laborStatus: String(row[6] || 'RH').trim()
          });
        }

        setLoading(true);
        const res = await api.uploadProvidersBulk(providersToImport);
        setLoading(false);

        let msg = `Carga masiva de proveedores completada.\n- Importados con éxito: ${res.imported} proveedores.\n- Omitidos: ${res.skipped.length} registros.`;
        if (res.skipped.length > 0) {
          msg += '\n\nDetalle de omisiones (primeras 10):';
          res.skipped.slice(0, 10).forEach(s => {
            msg += `\nFila ${s.row} (Doc: ${s.docNum}): ${s.reason}`;
          });
          if (res.skipped.length > 10) {
            msg += `\n... y ${res.skipped.length - 10} más`;
          }
        }
        alert(msg);
        onRefresh();
      } catch (err: any) {
        setLoading(false);
        alert(`Error al procesar el archivo: ${err.message}`);
      }
    };
    reader.readAsBinaryString(file);
  };

  const downloadClientTemplate = () => {
    const csvContent = "\uFEFF" // UTF-8 BOM
      + "Tipo Documento (DNI/RUC),Numero Documento,Razon Social o Nombre,Email,Telefono\n"
      + "RUC,20507893148,CLIENTE ALFA S.A.,contacto@alfa.com,999888777\n"
      + "DNI,46285428,GOMEZ PEREZ JUAN CARLOS,juan.gomez@mail.com,945321852\n";
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "plantilla_clientes.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleClientBulkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (rawData.length < 2) {
          alert('El archivo está vacío o no contiene suficientes filas.');
          return;
        }

        const clientsToImport = [];
        for (let i = 1; i < rawData.length; i++) {
          const row = rawData[i];
          if (!row || row.length === 0 || !row[1] || !row[2]) continue;

          clientsToImport.push({
            docType: String(row[0] || 'RUC').trim(),
            docNum: String(row[1] || '').trim(),
            name: String(row[2] || '').trim(),
            email: String(row[3] || '').trim(),
            phone: String(row[4] || '').trim()
          });
        }

        setLoading(true);
        const res = await api.bulkAddClients(clientsToImport);
        setLoading(false);

        let msg = `Carga masiva de clientes completada.\n- Importados con éxito: ${res.imported} clientes.\n- Omitidos: ${res.skipped.length} registros.`;
        if (res.skipped.length > 0) {
          msg += '\n\nDetalle de omisiones (primeras 10):';
          res.skipped.slice(0, 10).forEach((s: any) => {
            msg += `\nFila ${s.row} (Doc: ${s.docNum}): ${s.reason}`;
          });
        }
        alert(msg);
        onRefresh();
      } catch (err: any) {
        setLoading(false);
        alert(`Error al procesar el archivo: ${err.message}`);
      }
    };
    reader.readAsBinaryString(file);
  };

  // BBVA CCI Auto-Calculation trigger
  useEffect(() => {
    if (provBank === 'BBVA' && provAccount.length === 18) {
      const part1 = provAccount.substring(0, 8);
      const part2 = provAccount.substring(8);
      const calculatedCci = `${part1}00${part2}`;
      setProvCci(calculatedCci);
      setCciAutoCalculated(true);
    } else {
      setCciAutoCalculated(false);
    }
  }, [provBank, provAccount]);

  // Handlers - Company Create
  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.createCompany(compCode, compRuc, compRazon);
      setSuccess('Empresa registrada exitosamente');
      setShowCompanyModal(false);
      
      setCompCode('');
      setCompRuc('');
      setCompRazon('');
      
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar empresa');
    }
  };

  // Handlers - Account Create
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.createBankAccount({
        companyCode: accCompany,
        bank: accBank,
        bankCode: accBankCode,
        nro: Number(accNro),
        currency: accCurrency,
        accountNumber: accNumber
      });
      setSuccess('Cuenta corriente vinculada exitosamente');
      setShowAccountModal(false);
      setAccNumber('');
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al vincular cuenta corriente');
    }
  };

  const handleBankChange = (bankName: string) => {
    setAccBank(bankName);
    const code = banksList.find(b => b.name === bankName)?.code || '';
    setAccBankCode(code);
  };

  // Handlers - Provider Create
  const handleCreateProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.createProvider({
        docType: provDocType,
        docNum: provDocNum,
        name: provName,
        accountNumber: provAccount,
        cci: provCci,
        bank: provBank,
        laborStatus: provLabor
      });
      setSuccess('Proveedor registrado exitosamente');
      setShowProviderModal(false);
      
      setProvDocNum('');
      setProvName('');
      setProvAccount('');
      setProvCci('');
      
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar proveedor');
    }
  };

  // Handlers - Client CRUD
  const handleOpenClientModal = () => {
    setClientIsEdit(false);
    setClientDocType('RUC');
    setClientDocNum('');
    setClientName('');
    setClientEmail('');
    setClientPhone('');
    setShowClientModal(true);
  };

  const handleOpenEditClientModal = (c: any) => {
    setClientIsEdit(true);
    setClientEditId(c.id);
    setClientDocType(c.docType);
    setClientDocNum(c.docNum);
    setClientName(c.name);
    setClientEmail(c.email);
    setClientPhone(c.phone);
    setShowClientModal(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      if (clientIsEdit) {
        await api.updateClient(clientEditId, {
          docType: clientDocType,
          docNum: clientDocNum,
          name: clientName,
          email: clientEmail,
          phone: clientPhone
        });
        setSuccess('Cliente actualizado en el directorio');
      } else {
        await api.addClient({
          docType: clientDocType,
          docNum: clientDocNum,
          name: clientName,
          email: clientEmail,
          phone: clientPhone
        });
        setSuccess('Cliente agregado al directorio');
      }
      setShowClientModal(false);
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al registrar cliente');
    }
  };

  const handleDeleteClient = async (id: string) => {
    if (!window.confirm('¿Estás seguro de eliminar a este cliente?')) return;
    try {
      await api.deleteClient(id);
      setSuccess('Cliente eliminado del catálogo');
      onRefresh();
    } catch (err: any) {
      setError(err.message || 'Error al eliminar cliente');
    }
  };

  // Filter lists based on search bar query
  const filteredCompanies = companies.filter(c => 
    !searchQuery || 
    c.code.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.ruc.includes(searchQuery) || 
    c.razon.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredAccounts = accounts.filter(a => 
    !searchQuery || 
    a.companyCode.toLowerCase().includes(searchQuery.toLowerCase()) || 
    a.accountNumber.includes(searchQuery) ||
    a.bank.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredProviders = providers.filter(p => 
    !searchQuery || 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.docNum.includes(searchQuery) || 
    p.bank.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredClients = clients.filter(c => 
    !searchQuery || 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.docNum.includes(searchQuery) || 
    (c.email && c.email.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  if (loading && companies.length === 0) {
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
          <h1>Catálogos Maestros</h1>
          <p>Registra y administra tus Empresas, Cuentas Corrientes, Proveedores y Clientes para una gestión unificada</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Tabs Menu */}
      <div className="tabs-header">
        <button 
          className={`tab-btn ${activeTab === 'companies' ? 'active' : ''}`}
          onClick={() => setActiveTab('companies')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={16} />
            <span>Empresas ({companies.length})</span>
          </div>
        </button>
        <button 
          className={`tab-btn ${activeTab === 'accounts' ? 'active' : ''}`}
          onClick={() => setActiveTab('accounts')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CreditCard size={16} />
            <span>Cuentas Corrientes ({accounts.length})</span>
          </div>
        </button>
        <button 
          className={`tab-btn ${activeTab === 'providers' ? 'active' : ''}`}
          onClick={() => setActiveTab('providers')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={16} />
            <span>Proveedores ({providers.length})</span>
          </div>
        </button>
        <button 
          className={`tab-btn ${activeTab === 'clients' ? 'active' : ''}`}
          onClick={() => setActiveTab('clients')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={16} />
            <span>Clientes ({clients.length})</span>
          </div>
        </button>
        <button 
          className={`tab-btn ${activeTab === 'exchange_rates' ? 'active' : ''}`}
          onClick={() => setActiveTab('exchange_rates')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Coins size={16} />
            <span>Tipo de Cambio</span>
          </div>
        </button>
        <button 
          className={`tab-btn ${activeTab === 'correlatives' ? 'active' : ''}`}
          onClick={() => setActiveTab('correlatives')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={16} />
            <span>Series y Correlativos</span>
          </div>
        </button>
      </div>

      {/* ---------------------------------------------------- */}
      {/* COMPANIES TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'companies' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>Empresas Registradas</h2>
              {limits && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Límite de plan: {limits.usage.companies} de {limits.limits.companies === 99999 ? 'Ilimitado' : limits.limits.companies} empresas
                </p>
              )}
            </div>
            <button className="btn btn-primary" onClick={() => setShowCompanyModal(true)}>
              <Plus size={16} />
              <span>Registrar Empresa</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem' }}>
            <Search size={16} style={{ color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="form-control" 
              placeholder="Buscar empresas por código, RUC o razón social..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ border: 'none', backgroundColor: 'transparent', outline: 'none' }}
            />
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Código Interno</th>
                  <th>RUC</th>
                  <th>Razón Social</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.map(c => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 650, color: 'var(--color-primary)' }}>{c.code}</td>
                    <td style={{ fontWeight: 600 }}>{c.ruc}</td>
                    <td style={{ color: '#fff' }}>{c.razon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* ACCOUNTS TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'accounts' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>Cuentas Corrientes por Empresa</h2>
              {limits && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Límite de plan: {limits.usage.accounts} de {limits.limits.accounts === 99999 ? 'Ilimitado' : limits.limits.accounts} cuentas por empresa
                </p>
              )}
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Las cuentas corrientes se administran y registran en la <strong>Consola de Tesorería</strong>.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem' }}>
            <Search size={16} style={{ color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="form-control" 
              placeholder="Buscar cuentas bancarias por empresa, número o banco..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ border: 'none', backgroundColor: 'transparent', outline: 'none' }}
            />
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Empresa</th>
                  <th>Banco</th>
                  <th>Moneda</th>
                  <th>Nro. Cuenta de Cargo</th>
                  <th>Correlativo Envío</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map(a => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: 600 }}>{a.companyCode}</td>
                    <td style={{ color: '#fff', fontWeight: 600 }}>{a.bank}</td>
                    <td style={{ fontWeight: 650, color: a.currency === 'PEN' ? 'var(--color-primary)' : 'var(--color-info)' }}>{a.currency}</td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{a.accountNumber}</td>
                    <td style={{ color: 'var(--color-warning)', fontWeight: 650 }}>#{String(a.correlative).padStart(6, '0')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* PROVIDERS TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'providers' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>Directorio de Proveedores y Colaboradores</h2>
              {limits && (
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Límite de plan: {limits.usage.providers} de {limits.limits.providers === 99999 ? 'Ilimitado' : limits.limits.providers} proveedores
                </p>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button className="btn btn-secondary btn-sm" onClick={downloadProviderTemplate} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <Download size={12} />
                <span>Plantilla Excel</span>
              </button>

              <label className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer', margin: 0 }}>
                <Upload size={12} />
                <span>Carga Masiva</span>
                <input 
                  type="file" 
                  accept=".xlsx,.xls,.csv" 
                  onChange={handleProviderBulkUpload} 
                  style={{ display: 'none' }}
                />
              </label>

              <button className="btn btn-primary" onClick={() => setShowProviderModal(true)}>
                <Plus size={16} />
                <span>Registrar Proveedor</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem' }}>
            <Search size={16} style={{ color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="form-control" 
              placeholder="Buscar proveedores por RUC, nombre o banco..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ border: 'none', backgroundColor: 'transparent', outline: 'none' }}
            />
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Proveedor / Colaborador</th>
                  <th>Banco</th>
                  <th>Nro. Cuenta</th>
                  <th>Código Interbancario (CCI)</th>
                  <th>Situación Laboral</th>
                </tr>
              </thead>
              <tbody>
                {filteredProviders.map(p => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 650, color: '#fff' }}>{p.name}</div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{p.docType}: {p.docNum}</span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{p.bank}</td>
                    <td style={{ fontFamily: 'monospace' }}>{p.accountNumber}</td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-info)' }}>{p.cci}</td>
                    <td>
                      <span className={`badge ${p.laborStatus === 'RH' ? 'badge-info' : 'badge-secondary'}`}>
                        {p.laborStatus === 'RH' ? 'Recibo Honorarios (RH)' : 'Común (PLANILLA)'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* CLIENTS TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'clients' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.1rem', marginBottom: '0.25rem' }}>Directorio de Clientes</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Registra la cartera de clientes de tu negocio para emitir facturas y canjear órdenes de venta.
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <button className="btn btn-secondary btn-sm" onClick={downloadClientTemplate} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <Download size={12} />
                <span>Plantilla Excel</span>
              </button>

              <label className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', cursor: 'pointer', margin: 0 }}>
                <Upload size={12} />
                <span>Carga Masiva</span>
                <input 
                  type="file" 
                  accept=".xlsx,.xls,.csv" 
                  onChange={handleClientBulkUpload} 
                  style={{ display: 'none' }}
                />
              </label>

              <button className="btn btn-primary" onClick={handleOpenClientModal}>
                <Plus size={16} />
                <span>Registrar Cliente</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', backgroundColor: 'rgba(0,0,0,0.15)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '0.25rem 0.75rem' }}>
            <Search size={16} style={{ color: 'var(--text-muted)' }} />
            <input 
              type="text" 
              className="form-control" 
              placeholder="Buscar clientes por RUC, razón social o correo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ border: 'none', backgroundColor: 'transparent', outline: 'none' }}
            />
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Cliente / Razón Social</th>
                  <th>Contacto Email</th>
                  <th>Teléfono</th>
                  <th style={{ width: '90px' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map(c => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 650, color: '#fff' }}>{c.name}</div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{c.docType}: {c.docNum}</span>
                    </td>
                    <td>{c.email || 'Sin correo'}</td>
                    <td>{c.phone || 'Sin teléfono'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        <button className="btn btn-secondary btn-sm" style={{ padding: '0.25rem' }} onClick={() => handleOpenEditClientModal(c)}>
                          <Edit2 size={13} />
                        </button>
                        <button className="btn btn-danger btn-sm" style={{ padding: '0.25rem' }} onClick={() => handleDeleteClient(c.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* COMPANY REGISTRATION MODAL */}
      {/* ---------------------------------------------------- */}
      {showCompanyModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Registrar Nueva Empresa</h3>
              <button className="modal-close" onClick={() => setShowCompanyModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateCompany}>
              <div className="modal-body">
                {limits && limits.usage.companies >= limits.limits.companies && (
                  <div className="alert alert-warning" style={{ fontSize: '0.8rem' }}>
                    <AlertTriangle size={16} />
                    <span>Límite de empresas de tu plan alcanzado. Solicita un Upgrade en Ajustes.</span>
                  </div>
                )}
                
                <div className="form-group">
                  <label>Código Interno (3-10 letras, ej. PACARAN)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    value={compCode}
                    onChange={(e) => setCompCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="PACARAN"
                  />
                </div>
                <div className="form-group">
                  <label>Número de RUC (11 dígitos)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    maxLength={11}
                    value={compRuc}
                    onChange={(e) => setCompRuc(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="20601234567"
                  />
                </div>
                <div className="form-group">
                  <label>Razón Social (Oficial SUNAT)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    value={compRazon}
                    onChange={(e) => setCompRazon(e.target.value)}
                    placeholder="PACARAN INVERSIONES S.A.C."
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCompanyModal(false)}>
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={limits ? limits.usage.companies >= limits.limits.companies : false}
                >
                  Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* ACCOUNT REGISTRATION MODAL */}
      {/* ---------------------------------------------------- */}
      {showAccountModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Vincular Cuenta Corriente</h3>
              <button className="modal-close" onClick={() => setShowAccountModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateAccount}>
              <div className="modal-body">
                {limits && limits.usage.accounts >= limits.limits.accounts && (
                  <div className="alert alert-warning" style={{ fontSize: '0.8rem' }}>
                    <AlertTriangle size={16} />
                    <span>Límite de cuentas corrientes alcanzado. Solicita un Upgrade.</span>
                  </div>
                )}

                <div className="form-group">
                  <label>Empresa Propietaria</label>
                  <select 
                    className="form-control"
                    value={accCompany}
                    onChange={(e) => setAccCompany(e.target.value)}
                  >
                    {companies.map(c => (
                      <option key={c.id} value={c.code}>{c.razon} ({c.code})</option>
                    ))}
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Banco</label>
                    <select 
                      className="form-control"
                      value={accBank}
                      onChange={(e) => handleBankChange(e.target.value)}
                    >
                      {banksList.map(b => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Código Banco</label>
                    <input 
                      type="text" 
                      className="form-control"
                      disabled
                      value={accBankCode}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Número Correlativo Inicial</label>
                    <input 
                      type="number" 
                      className="form-control"
                      required
                      min={1}
                      value={accNro}
                      onChange={(e) => setAccNro(Number(e.target.value))}
                    />
                  </div>
                  <div className="form-group">
                    <label>Moneda de la Cuenta</label>
                    <select 
                      className="form-control"
                      value={accCurrency}
                      onChange={(e) => setAccCurrency(e.target.value as 'PEN' | 'USD')}
                    >
                      <option value="PEN">Soles (PEN)</option>
                      <option value="USD">Dólares (USD)</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Número de Cuenta (Formatos oficiales del banco)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    value={accNumber}
                    onChange={(e) => setAccNumber(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Para BBVA: 18 dígitos, BCP: 20 dígitos (incluir CCI completo)"
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAccountModal(false)}>
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={limits ? limits.usage.accounts >= limits.limits.accounts : false}
                >
                  Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* PROVIDER REGISTRATION MODAL */}
      {/* ---------------------------------------------------- */}
      {showProviderModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>Registrar Proveedor o Colaborador</h3>
              <button className="modal-close" onClick={() => setShowProviderModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreateProvider}>
              <div className="modal-body">
                {limits && limits.usage.providers >= limits.limits.providers && (
                  <div className="alert alert-warning" style={{ fontSize: '0.8rem' }}>
                    <AlertTriangle size={16} />
                    <span>Límite de proveedores alcanzado. Debes actualizar tu plan para registrar más.</span>
                  </div>
                )}

                <div className="form-row">
                  <div className="form-group">
                    <label>Tipo Documento</label>
                    <select 
                      className="form-control"
                      value={provDocType}
                      onChange={(e) => setProvDocType(e.target.value)}
                    >
                      <option value="DNI">DNI</option>
                      <option value="RUC">RUC</option>
                      <option value="C.EX">Carnet Extranjería</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Número Documento</label>
                    <input 
                      type="text" 
                      className="form-control"
                      required
                      value={provDocNum}
                      onChange={(e) => setProvDocNum(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="Ej. 15418533 o 20100302269"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Apellidos y Nombres / Razón Social</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    placeholder="Ej. Rodriguez Rojas Juan"
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Banco del Proveedor</label>
                    <select 
                      className="form-control"
                      value={provBank}
                      onChange={(e) => setProvBank(e.target.value)}
                    >
                      {banksList.map(b => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Situación Laboral / Tipo Gasto</label>
                    <select 
                      className="form-control"
                      value={provLabor}
                      onChange={(e) => setProvLabor(e.target.value as 'RH' | 'PLANILLA')}
                    >
                      <option value="RH">Recibos por Honorarios (RH)</option>
                      <option value="PLANILLA">En Planilla / Factura Común (PLANILLA)</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Número Cuenta Bancaria</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    value={provAccount}
                    onChange={(e) => setProvAccount(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="Para BBVA: 18 dígitos, Otros: 20 dígitos"
                  />
                </div>

                <div className="form-group" style={{ position: 'relative' }}>
                  <label>Código de Cuenta Interbancario (CCI) (Obligatorio)</label>
                  <input 
                    type="text" 
                    className="form-control"
                    required
                    maxLength={20}
                    minLength={20}
                    value={provCci}
                    onChange={(e) => setProvCci(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="20 dígitos"
                    disabled={cciAutoCalculated}
                    style={{
                      borderColor: cciAutoCalculated ? 'var(--color-success)' : 'var(--border-color)',
                      backgroundColor: cciAutoCalculated ? 'rgba(16, 185, 129, 0.05)' : 'rgba(17, 24, 39, 0.8)'
                    }}
                  />
                  {cciAutoCalculated && (
                    <span style={{
                      position: 'absolute',
                      right: '10px',
                      bottom: '10px',
                      fontSize: '0.7rem',
                      color: 'var(--color-success)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.2rem',
                      fontWeight: 600
                    }}>
                      <Check size={12} />
                      Autocalculado BBVA
                    </span>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowProviderModal(false)}>
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={limits ? limits.usage.providers >= limits.limits.providers : false}
                >
                  Registrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CLIENT MODAL */}
      {showClientModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '500px' }}>
            <div className="modal-header">
              <h3>{clientIsEdit ? 'Editar Cliente' : 'Registrar Cliente'}</h3>
              <button className="modal-close" onClick={() => setShowClientModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveClient}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label>Tipo Doc.</label>
                    <select className="form-control" value={clientDocType} onChange={(e) => setClientDocType(e.target.value)}>
                      <option value="RUC">RUC</option>
                      <option value="DNI">DNI</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Número Documento *</label>
                    <input 
                      type="text" 
                      className="form-control" 
                      placeholder="Ingrese RUC/DNI"
                      value={clientDocNum} 
                      onChange={(e) => setClientDocNum(e.target.value.replace(/[^0-9]/g, ''))} 
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Razón Social / Nombre Completo *</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="Razón Social o Apellidos y Nombres"
                    value={clientName} 
                    onChange={(e) => setClientName(e.target.value)} 
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email de Contacto</label>
                  <input 
                    type="email" 
                    className="form-control" 
                    placeholder="correo@cliente.com"
                    value={clientEmail} 
                    onChange={(e) => setClientEmail(e.target.value)} 
                  />
                </div>

                <div className="form-group">
                  <label>Teléfono</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    placeholder="999888777"
                    value={clientPhone} 
                    onChange={(e) => setClientPhone(e.target.value.replace(/[^0-9]/g, ''))} 
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowClientModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Registrar</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ---------------------------------------------------- */}
      {/* EXCHANGE RATE TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'exchange_rates' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.1rem', marginBottom: '1rem' }}>Configuración del Tipo de Cambio Diario (PEN/USD)</h2>
          
          <div className="card" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', padding: '1rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.95rem', color: '#fff' }}>Moneda de Trabajo de la Empresa</h3>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Define la moneda base de contabilidad para esta empresa.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <label style={{ margin: 0, fontSize: '0.85rem' }}>Moneda por Defecto:</label>
              <select 
                className="form-control" 
                style={{ width: '150px' }} 
                value={companies.find(c => c.code === activeCompanyCode)?.defaultCurrency || 'PEN'}
                onChange={async (e) => {
                  const val = e.target.value as 'PEN' | 'USD';
                  setError('');
                  setSuccess('');
                  try {
                    await api.updateCompanyDefaultCurrency(activeCompanyCode, val);
                    const comps = await api.getCompanies();
                    setCompanies(comps);
                    onRefresh();
                    setSuccess(`Moneda por defecto actualizada a ${val} con éxito.`);
                  } catch (err: any) {
                    setError(err.message || 'Error al actualizar moneda por defecto');
                  }
                }}
              >
                <option value="PEN">Soles (PEN)</option>
                <option value="USD">Dólares (USD)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-2" style={{ gap: '2rem' }}>
            <div>
              <h4 style={{ margin: '0 0 1rem 0', color: 'var(--color-primary)' }}>Tipo de Cambio Activo Hoy</h4>
              {todayRate ? (
                <div style={{ padding: '1rem', backgroundColor: 'rgba(0,0,0,0.15)', borderRadius: '4px' }}>
                  <p style={{ margin: '0 0 0.5rem 0' }}>Fecha: <strong>{todayRate.date}</strong></p>
                  <p style={{ margin: '0 0 0.5rem 0' }}>TC Compra (Ventas): <strong style={{ color: '#22c55e' }}>S/. {todayRate.buyRate.toFixed(3)}</strong></p>
                  <p style={{ margin: '0 0 0.5rem 0' }}>TC Venta (Compras): <strong style={{ color: '#ef4444' }}>S/. {todayRate.sellRate.toFixed(3)}</strong></p>
                  <span className={`badge ${todayRate.isManual ? 'badge-warning' : 'badge-success'}`} style={{ fontSize: '0.65rem' }}>
                    {todayRate.isManual ? 'Ingresado Manualmente' : 'Sincronizado Automático (API)'}
                  </span>
                </div>
              ) : (
                <p style={{ fontStyle: 'italic', color: 'var(--text-secondary)' }}>Obteniendo tipo de cambio...</p>
              )}
            </div>

            <form onSubmit={handleSaveExchangeRate} className="card">
              <h4 style={{ margin: '0 0 1rem 0' }}>Sobrescribir Tipo de Cambio</h4>
              <div className="form-group">
                <label>Tasa de Compra (Soles por Dólar) *</label>
                <input 
                  type="number" 
                  step="0.001" 
                  className="form-control" 
                  value={manualBuyRate} 
                  onChange={(e) => setManualBuyRate(e.target.value)} 
                  required 
                />
              </div>
              <div className="form-group">
                <label>Tasa de Venta (Soles por Dólar) *</label>
                <input 
                  type="number" 
                  step="0.001" 
                  className="form-control" 
                  value={manualSellRate} 
                  onChange={(e) => setManualSellRate(e.target.value)} 
                  required 
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem' }} disabled={loading}>
                Guardar Tasa Manual
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* CORRELATIVES TAB */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'correlatives' && (
        <div className="glass-panel" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontSize: '1.1rem', marginBottom: '1.5rem' }}>Numeración de Comprobantes (Series y Correlativos)</h2>
          
          <div className="grid grid-2" style={{ gap: '2rem' }}>
            <div>
              <h4 style={{ margin: '0 0 1rem 0', color: 'var(--color-primary)' }}>Configuraciones Activas</h4>
              {correlativesList.length === 0 ? (
                <p style={{ fontStyle: 'italic', color: 'var(--text-secondary)' }}>No hay series configuradas para esta empresa. Se usarán valores predeterminados.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Documento</th>
                      <th>Serie</th>
                      <th>Siguiente Correlativo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correlativesList.map(c => {
                      const desc = documentTypesList.find(dt => dt.code === c.documentTypeCode)?.description || c.documentTypeCode;
                      const padLen = c.documentTypeCode === 'OV' ? 8 : 6;
                      return (
                        <tr key={c.documentTypeCode}>
                          <td>[{c.documentTypeCode}] {desc}</td>
                          <td style={{ fontWeight: 700 }}>{c.series}</td>
                          <td>{String(c.correlative).padStart(padLen, '0')}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <form onSubmit={handleSaveCorrelative} className="card">
              <h4 style={{ margin: '0 0 1rem 0' }}>Configurar Serie / Correlativo</h4>
              <div className="form-group">
                <label>Tipo de Comprobante (SUNAT)</label>
                <select 
                  className="form-control" 
                  value={selectedDocType} 
                  onChange={(e) => setSelectedDocType(e.target.value)}
                >
                  {documentTypesList.map(dt => (
                    <option key={dt.code} value={dt.code}>
                      [{dt.code}] {dt.description}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Serie (Ej. F001, B001, R001) *</label>
                <input 
                  type="text" 
                  maxLength={4} 
                  className="form-control" 
                  placeholder="Ej. F001" 
                  value={configSeries} 
                  onChange={(e) => setConfigSeries(e.target.value)} 
                  required 
                />
              </div>
              <div className="form-group">
                <label>Siguiente Correlativo Secuencial *</label>
                <input 
                  type="number" 
                  className="form-control" 
                  placeholder="Ej. 1" 
                  value={configCorr} 
                  onChange={(e) => setConfigCorr(e.target.value)} 
                  required 
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ marginTop: '1rem' }} disabled={loading}>
                Guardar Configuración
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

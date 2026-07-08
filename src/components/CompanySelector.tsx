import React from 'react';
import { Building2 } from 'lucide-react';
import type { Company } from '../types';

interface CompanySelectorProps {
  companies: Company[];
  activeCompanyCode: string;
  onCompanyChange: (code: string) => void;
  onAddCompanyClick?: () => void;
}

export const CompanySelector: React.FC<CompanySelectorProps> = ({
  companies,
  activeCompanyCode,
  onCompanyChange,
  onAddCompanyClick
}) => {
  if (companies.length === 0) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.5rem 1rem',
        borderRadius: 'var(--radius-sm)',
        backgroundColor: 'var(--color-warning-bg)',
        border: '1px solid rgba(245, 158, 11, 0.2)',
        color: 'var(--color-warning)',
        fontSize: '0.85rem'
      }}>
        <span>No tienes empresas registradas.</span>
        {onAddCompanyClick && (
          <button 
            onClick={onAddCompanyClick}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-warning)',
              textDecoration: 'underline',
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            Registrar ahora
          </button>
        )}
      </div>
    );
  }

  const activeCompany = companies.find(c => c.code === activeCompanyCode);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      backgroundColor: 'var(--bg-secondary)',
      border: '1px solid var(--border-color)',
      padding: '0.5rem 1rem',
      borderRadius: 'var(--radius-sm)',
      position: 'relative'
    }}>
      <Building2 size={16} style={{ color: 'var(--color-primary)' }} />
      <span style={{
        fontSize: '0.8rem',
        color: 'var(--text-secondary)',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.05em'
      }}>Empresa Activa:</span>
      
      <select 
        value={activeCompanyCode}
        onChange={(e) => onCompanyChange(e.target.value)}
        style={{
          backgroundColor: 'transparent',
          border: 'none',
          color: '#fff',
          fontFamily: 'var(--font-sans)',
          fontSize: '0.9rem',
          fontWeight: 600,
          cursor: 'pointer',
          outline: 'none',
          paddingRight: '1.5rem',
          WebkitAppearance: 'none',
          MozAppearance: 'none',
          appearance: 'none',
          background: 'url(\'data:image/svg+xml;utf8,<svg fill="white" height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg"><path d="M7 10l5 5 5-5z"/></svg>\') no-repeat right center',
          backgroundSize: '16px'
        }}
        title={activeCompany ? activeCompany.razon : 'Selecciona una empresa'}
      >
        {companies.map((c) => (
          <option 
            key={c.id} 
            value={c.code}
            style={{
              backgroundColor: 'var(--bg-secondary)',
              color: '#fff'
            }}
          >
            {c.code} - {c.razon.substring(0, 20)}{c.razon.length > 20 ? '...' : ''}
          </option>
        ))}
      </select>
    </div>
  );
};

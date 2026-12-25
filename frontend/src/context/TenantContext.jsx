import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const TenantContext = createContext(null);
const STORAGE_KEY = 'campusdrive_tenant';

export function TenantProvider({ children }) {
  const { user } = useAuth();
  const [tenants, setTenants] = useState([]);
  const [selectedId, setSelectedId] = useState(localStorage.getItem(STORAGE_KEY) || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshTenants = useCallback(async () => {
    if (!user) {
      setTenants([]);
      setLoading(false);
      return;
    }
    try {
      setError('');
      const data = await api('/tenants');
      setTenants(data.tenants);
      const saved = localStorage.getItem(STORAGE_KEY);
      const valid = data.tenants.some((tenant) => tenant.id === saved);
      if (!valid && data.tenants.length) {
        setSelectedId(data.tenants[0].id);
        localStorage.setItem(STORAGE_KEY, data.tenants[0].id);
      }
      if (!data.tenants.length) {
        setSelectedId('');
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { refreshTenants(); }, [refreshTenants]);

  const selectTenant = (id) => {
    setSelectedId(id);
    localStorage.setItem(STORAGE_KEY, id);
  };

  const createTenant = async (name) => {
    const data = await api('/tenants', { method: 'POST', body: { name } });
    await refreshTenants();
    selectTenant(data.tenant.id);
    return data.tenant;
  };

  const acceptInvitation = async (code) => {
    const data = await api('/tenants/accept-invitation', { method: 'POST', body: { code } });
    await refreshTenants();
    selectTenant(data.tenant.id);
    return data.tenant;
  };

  const selectedTenant = tenants.find((tenant) => tenant.id === selectedId) || null;

  return (
    <TenantContext.Provider value={{
      tenants,
      selectedTenant,
      selectedId,
      loading,
      error,
      selectTenant,
      createTenant,
      acceptInvitation,
      refreshTenants,
    }}>
      {children}
    </TenantContext.Provider>
  );
}

export const useTenant = () => {
  const context = useContext(TenantContext);
  if (!context) throw new Error('useTenant must be used inside TenantProvider');
  return context;
};

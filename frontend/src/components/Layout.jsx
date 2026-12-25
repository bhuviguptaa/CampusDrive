import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  ChevronDown,
  Files,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  Plus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTenant } from '../context/TenantContext.jsx';
import { initials } from '../utils/format.js';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/files', label: 'Files', icon: Files },
  { to: '/activity', label: 'Activity', icon: Activity },
  { to: '/workspace', label: 'Workspace', icon: Building2 },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { tenants, selectedTenant, selectTenant } = useTenant();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      {open && <button type="button" className="mobile-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark">CD</div>
          <div>
            <strong>CampusDrive</strong>
            <span>Cloud workspace</span>
          </div>
          <button type="button" className="icon-btn mobile-only" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={19} />
          </button>
        </div>

        <div className="tenant-switcher">
          <label htmlFor="tenant-select">Current workspace</label>
          <div className="select-wrap">
            <Building2 size={16} />
            <select
              id="tenant-select"
              value={selectedTenant?.id || ''}
              onChange={(event) => {
                selectTenant(event.target.value);
                navigate('/');
                setOpen(false);
              }}
            >
              {!tenants.length && <option value="">No workspace yet</option>}
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>
          {!tenants.length && (
            <button type="button" className="text-link" onClick={() => { navigate('/workspace'); setOpen(false); }}>
              <Plus size={14} /> Create your first workspace
            </button>
          )}
        </div>

        <nav className="nav-list">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user-card">
            <div className="avatar">{initials(user?.name)}</div>
            <div className="user-meta">
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </div>
          </div>
          <button type="button" className="logout-btn" onClick={handleLogout}>
            <LogOut size={17} /> Log out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="icon-btn mobile-only" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <div>
            <p className="eyebrow">CampusDrive Cloud</p>
            <h1>{selectedTenant?.name || 'Your workspace'}</h1>
          </div>
          <div className="topbar-role">
            <span className={`role-pill role-${selectedTenant?.role || 'member'}`}>
              {selectedTenant?.role || 'member'}
            </span>
          </div>
        </header>
        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

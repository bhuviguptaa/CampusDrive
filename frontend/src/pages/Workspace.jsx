import { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Loader2,
  Plus,
  UserPlus,
  Users,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatBytes, formatDate, initials } from '../utils/format.js';

export default function Workspace() {
  const { user } = useAuth();
  const { tenants, selectedTenant, createTenant, acceptInvitation } = useTenant();
  const toast = useToast();
  const [newName, setNewName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteSettings, setInviteSettings] = useState({ maxUses: 10, expiresInHours: 168 });
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [storage, setStorage] = useState(null);
  const [busy, setBusy] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [error, setError] = useState('');

  const isOwner = selectedTenant?.role === 'owner';

  const loadWorkspaceData = async () => {
    if (!selectedTenant) return;
    setLoadingData(true);
    setError('');
    try {
      const requests = [
        api(`/tenants/${selectedTenant.id}/members`),
        api(`/tenants/${selectedTenant.id}/storage`),
      ];
      if (isOwner) requests.push(api(`/tenants/${selectedTenant.id}/invitations`));
      const [memberData, storageData, inviteData] = await Promise.all(requests);
      setMembers(memberData.members);
      setStorage(storageData);
      setInvitations(inviteData?.invitations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => { loadWorkspaceData(); }, [selectedTenant?.id, isOwner]);

  const handleCreate = async (event) => {
    event.preventDefault();
    if (!newName.trim()) return;
    setBusy('create');
    try {
      await createTenant(newName.trim());
      setNewName('');
      toast('Workspace created');
      setTimeout(loadWorkspaceData, 150);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const handleJoin = async (event) => {
    event.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy('join');
    try {
      const tenant = await acceptInvitation(inviteCode.trim());
      setInviteCode('');
      toast(`Joined ${tenant.name}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const handleInvite = async (event) => {
    event.preventDefault();
    setBusy('invite');
    try {
      const data = await api(`/tenants/${selectedTenant.id}/invitations`, {
        method: 'POST',
        body: inviteSettings,
      });
      setInvitations((items) => [data.invitation, ...items]);
      toast('Invitation code created');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast('Invitation code copied');
    } catch {
      toast('Select and copy the code manually', 'error');
    }
  };

  return (
    <div className="page-stack">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">Workspace settings</span>
          <h2>Manage your team and access.</h2>
          <p>Owners can create invitation codes. Members can work with files in the same workspace.</p>
        </div>
        {selectedTenant && <span className={`role-pill role-${selectedTenant.role}`}>{selectedTenant.role}</span>}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="workspace-grid">
        <section className="card">
          <div className="card-head">
            <div>
              <h3>{selectedTenant ? 'Current workspace' : 'Start a workspace'}</h3>
              <p>{selectedTenant ? 'Workspace details and quota.' : 'Create a home for your project files.'}</p>
            </div>
            <div className="stat-icon indigo"><Building2 size={20} /></div>
          </div>

          {selectedTenant ? (
            <div className="workspace-summary">
              <div>
                <span>Name</span>
                <strong>{selectedTenant.name}</strong>
              </div>
              <div>
                <span>Role</span>
                <strong className="capitalize">{selectedTenant.role}</strong>
              </div>
              <div>
                <span>Storage</span>
                <strong>{formatBytes(storage?.usedBytes)} / {formatBytes(storage?.quotaBytes || 15 * 1024 * 1024)}</strong>
              </div>
              <div>
                <span>Files</span>
                <strong>{storage?.fileCount ?? '—'}</strong>
              </div>
              <div className="workspace-progress">
                <div className="progress-track"><div className="progress-fill" style={{ width: `${storage?.percentUsed || 0}%` }} /></div>
                <small>{storage?.percentUsed || 0}% of the 15 MB quota used</small>
              </div>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="form-stack">
              <label className="field">
                <span>Workspace name</span>
                <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. CSE Final Year Project" required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy === 'create'}>
                {busy === 'create' ? <Loader2 size={17} className="spin" /> : <Plus size={17} />}
                Create workspace
              </button>
            </form>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3>Join with a code</h3>
              <p>Use the invitation code shared by a workspace owner.</p>
            </div>
            <div className="stat-icon green"><UserPlus size={20} /></div>
          </div>
          <form onSubmit={handleJoin} className="form-stack">
            <label className="field">
              <span>Invitation code</span>
              <input
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value.toUpperCase())}
                placeholder="CD-XXXXXXXX"
                required
              />
            </label>
            <button type="submit" className="btn btn-secondary" disabled={busy === 'join'}>
              {busy === 'join' ? <Loader2 size={17} className="spin" /> : <UserPlus size={17} />}
              Join workspace
            </button>
          </form>
          <p className="hint">You are signed in as {user?.email}.</p>
        </section>
      </div>

      {selectedTenant && (
        <div className="workspace-grid">
          <section className="card">
            <div className="card-head">
              <div>
                <h3>Team members</h3>
                <p>{members.length} {members.length === 1 ? 'person' : 'people'} in this workspace.</p>
              </div>
              <Users size={20} className="muted-icon" />
            </div>
            {loadingData ? (
              <div className="modal-loader"><Loader2 className="spin" /> Loading members...</div>
            ) : (
              <div className="member-list">
                {members.map((member) => (
                  <div key={member.id} className="member-row">
                    <div className="avatar small">{initials(member.name)}</div>
                    <div>
                      <strong>{member.name}{member.id === user?.id ? ' (you)' : ''}</strong>
                      <span>{member.email}</span>
                    </div>
                    <span className={`role-pill role-${member.role}`}>{member.role}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h3>Invitation codes</h3>
                <p>{isOwner ? 'Create a code for a teammate.' : 'Only the owner can create invitation codes.'}</p>
              </div>
              <div className="stat-icon amber"><UserPlus size={20} /></div>
            </div>

            {isOwner && (
              <form onSubmit={handleInvite} className="invite-form">
                <label className="field">
                  <span>Maximum uses</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={inviteSettings.maxUses}
                    onChange={(event) => setInviteSettings({ ...inviteSettings, maxUses: Number(event.target.value) })}
                  />
                </label>
                <label className="field">
                  <span>Valid for (days)</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={Math.round(inviteSettings.expiresInHours / 24)}
                    onChange={(event) => setInviteSettings({ ...inviteSettings, expiresInHours: Number(event.target.value) * 24 })}
                  />
                </label>
                <button type="submit" className="btn btn-primary" disabled={busy === 'invite'}>
                  {busy === 'invite' ? <Loader2 size={16} className="spin" /> : <Plus size={16} />}
                  Create code
                </button>
              </form>
            )}

            <div className="invite-list">
              {!isOwner && <p className="muted">Ask the workspace owner for an invitation code.</p>}
              {isOwner && !invitations.length && <p className="muted">No active invitation codes yet.</p>}
              {isOwner && invitations.map((invite) => (
                <div key={invite.id} className="invite-row">
                  <div>
                    <strong>{invite.code}</strong>
                    <span>{invite.uses} of {invite.max_uses} uses · expires {formatDate(invite.expires_at)}</span>
                  </div>
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => copyCode(invite.code)}>
                    <Copy size={14} /> Copy
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {!!tenants.length && (
        <section className="card">
          <div className="card-head">
            <div>
              <h3>Your workspaces</h3>
              <p>Switch workspace from the sidebar or create another one for a different project.</p>
            </div>
          </div>
          <div className="tenant-chips">
            {tenants.map((tenant) => (
              <div key={tenant.id} className={`tenant-chip ${tenant.id === selectedTenant?.id ? 'active' : ''}`}>
                <Building2 size={16} />
                <span>{tenant.name}</span>
                {tenant.id === selectedTenant?.id && <Check size={15} />}
              </div>
            ))}
          </div>
          <form onSubmit={handleCreate} className="inline-create">
            <input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="New workspace name" required />
            <button type="submit" className="btn btn-secondary" disabled={busy === 'create'}>
              <Plus size={16} /> Create another
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

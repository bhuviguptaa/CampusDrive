import { useEffect, useMemo, useState } from 'react';
import {
  Activity as ActivityIcon,
  Download,
  FilePlus2,
  History,
  Loader2,
  RotateCcw,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { api } from '../api/client.js';
import { useTenant } from '../context/TenantContext.jsx';
import { formatDate, timeAgo } from '../utils/format.js';
import NoTenant from '../components/NoTenant.jsx';

const actionMeta = {
  upload: { label: 'File uploaded', icon: FilePlus2, tone: 'indigo' },
  version_upload: { label: 'New version uploaded', icon: History, tone: 'blue' },
  download: { label: 'File downloaded', icon: Download, tone: 'green' },
  share: { label: 'Share link created', icon: Share2, tone: 'amber' },
  share_download: { label: 'Shared file downloaded', icon: Download, tone: 'green' },
  restore: { label: 'Version restored', icon: RotateCcw, tone: 'violet' },
  delete: { label: 'File deleted', icon: Trash2, tone: 'red' },
  invite: { label: 'Invitation created', icon: UserPlus, tone: 'amber' },
  join: { label: 'Member joined', icon: UserPlus, tone: 'green' },
};

export default function Activity() {
  const { selectedTenant } = useTenant();
  const [activity, setActivity] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedTenant) {
      setLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await api(`/tenants/${selectedTenant.id}/activity?limit=100`);
        if (active) setActivity(data.activity);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [selectedTenant]);

  const filtered = useMemo(() => activity.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'files') return ['upload', 'version_upload', 'download', 'delete', 'restore'].includes(item.action);
    if (filter === 'sharing') return ['share', 'share_download'].includes(item.action);
    if (filter === 'team') return ['invite', 'join'].includes(item.action);
    return true;
  }), [activity, filter]);

  if (!selectedTenant) return <NoTenant />;

  return (
    <div className="page-stack">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">Audit trail</span>
          <h2>See exactly what happened in this workspace.</h2>
          <p>Uploads, downloads, share links, restores and deletions are recorded automatically.</p>
        </div>
        <span className="soft-pill"><ActivityIcon size={15} /> {activity.length} events</span>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="card">
        <div className="table-toolbar">
          <div>
            <h3>Activity log</h3>
            <p>Newest events appear first.</p>
          </div>
          <div className="segmented">
            {[['all', 'All'], ['files', 'Files'], ['sharing', 'Sharing'], ['team', 'Team']].map(([value, label]) => (
              <button key={value} type="button" className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="table-loader"><Loader2 className="spin" size={24} /> Loading activity...</div>
        ) : !filtered.length ? (
          <div className="empty-row tall">
            <div className="empty-illustration small"><ActivityIcon size={28} /></div>
            <h4>No activity in this view</h4>
            <p>Upload or share a file and it will appear here.</p>
          </div>
        ) : (
          <div className="timeline">
            {filtered.map((item) => {
              const meta = actionMeta[item.action] || actionMeta.upload;
              const Icon = meta.icon;
              return (
                <div key={item.id} className="timeline-row">
                  <div className={`timeline-icon ${meta.tone}`}><Icon size={17} /></div>
                  <div className="timeline-body">
                    <div className="timeline-title">
                      <strong>{meta.label}</strong>
                      {item.file_name && <span className="file-chip">{item.file_name}</span>}
                    </div>
                    <p>
                      {item.user?.name || 'A visitor'}
                      {item.action === 'restore' && item.metadata?.newVersion ? ` · restored as v${item.metadata.newVersion}` : ''}
                      {item.action === 'share' ? ' · link valid for 10 minutes' : ''}
                      {item.action === 'upload' && item.metadata?.deduplicated ? ' · deduplicated instantly' : ''}
                    </p>
                  </div>
                  <div className="timeline-time">
                    <span>{timeAgo(item.created_at)}</span>
                    <small>{formatDate(item.created_at)}</small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

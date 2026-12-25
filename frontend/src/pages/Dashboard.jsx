import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Files,
  HardDrive,
  ShieldCheck,
  Upload,
  TrendingUp,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client.js';
import { useTenant } from '../context/TenantContext.jsx';
import { formatBytes, timeAgo } from '../utils/format.js';
import FileIcon from '../components/FileIcon.jsx';
import NoTenant from '../components/NoTenant.jsx';

export default function Dashboard() {
  const { selectedTenant } = useTenant();
  const [summary, setSummary] = useState(null);
  const [files, setFiles] = useState([]);
  const [activity, setActivity] = useState([]);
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
      setError('');
      try {
        const [storageData, filesData, activityData] = await Promise.all([
          api(`/tenants/${selectedTenant.id}/storage`),
          api(`/tenants/${selectedTenant.id}/files`),
          api(`/tenants/${selectedTenant.id}/activity?limit=6`),
        ]);
        if (!active) return;
        setSummary(storageData);
        setFiles(filesData.files);
        setActivity(activityData.activity);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [selectedTenant]);

  if (!selectedTenant) return <NoTenant />;

  const chartData = summary ? [
    { name: 'PDF', bytes: summary.byType.pdf },
    { name: 'Images', bytes: summary.byType.image },
    { name: 'Word', bytes: summary.byType.docx },
  ] : [];

  return (
    <div className="page-stack">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">Workspace overview</span>
          <h2>Everything your team has stored, in one glance.</h2>
          <p>Upload, preview, version and share files without leaving this workspace.</p>
        </div>
        <Link className="btn btn-primary" to="/files"><Upload size={17} /> Upload a file</Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-icon indigo"><HardDrive size={20} /></div>
          <div>
            <span>Storage used</span>
            <strong>{loading ? '—' : formatBytes(summary?.usedBytes)}</strong>
            <small>of {formatBytes(summary?.quotaBytes || 15 * 1024 * 1024)}</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon green"><TrendingUp size={20} /></div>
          <div>
            <span>Still available</span>
            <strong>{loading ? '—' : formatBytes(summary?.remainingBytes)}</strong>
            <small>{summary?.percentUsed || 0}% of quota used</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon amber"><Files size={20} /></div>
          <div>
            <span>Files stored</span>
            <strong>{loading ? '—' : summary?.fileCount || 0}</strong>
            <small>Latest 3 versions kept</small>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon blue"><ShieldCheck size={20} /></div>
          <div>
            <span>Workspace access</span>
            <strong className="capitalize">{selectedTenant.role}</strong>
            <small>Isolated tenant data</small>
          </div>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="card chart-card">
          <div className="card-head">
            <div>
              <h3>Storage by file type</h3>
              <p>Current files grouped by category.</p>
            </div>
            <span className="soft-pill">{formatBytes(summary?.usedBytes)} used</span>
          </div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={245}>
              <BarChart data={chartData} barSize={48}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eaf1" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: '#f5f6fb' }}
                  formatter={(value) => [formatBytes(value), 'Size']}
                  contentStyle={{ borderRadius: 12, border: '1px solid #e5e7f0', boxShadow: '0 8px 30px rgba(30,41,59,.08)' }}
                />
                <Bar dataKey="bytes" fill="#4f46e5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="quota-strip">
            <div className="quota-labels">
              <span>Quota usage</span>
              <strong>{summary?.percentUsed || 0}%</strong>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${summary?.percentUsed || 0}%` }} />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h3>Recent activity</h3>
              <p>Team actions across this workspace.</p>
            </div>
            <Link className="text-link" to="/activity">View all <ArrowRight size={14} /></Link>
          </div>
          <div className="mini-activity">
            {!loading && !activity.length && <p className="muted">No activity yet. Upload a file to get started.</p>}
            {activity.map((item) => (
              <div key={item.id} className="mini-activity-row">
                <div className={`activity-dot ${item.action}`} />
                <div>
                  <strong>{labelForAction(item.action)}</strong>
                  <span>{item.file_name || item.user?.name || 'Workspace'}</span>
                </div>
                <small>{timeAgo(item.created_at)}</small>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>Recent files</h3>
            <p>Your three most recently updated files.</p>
          </div>
          <Link className="text-link" to="/files">Open files <ArrowRight size={14} /></Link>
        </div>
        {!loading && !files.length ? (
          <div className="empty-row">
            <p>No files yet. Upload your first PDF, image or DOCX file.</p>
            <Link className="btn btn-secondary" to="/files">Upload now</Link>
          </div>
        ) : (
          <div className="recent-file-grid">
            {files.slice(0, 3).map((file) => (
              <Link key={file.id} to="/files" className="recent-file-card">
                <div className="file-icon-box"><FileIcon mime={file.mime_type} size={22} /></div>
                <div>
                  <strong>{file.name}</strong>
                  <span>{formatBytes(file.size_bytes)} · v{file.current_version}</span>
                </div>
                <small>{timeAgo(file.updated_at)}</small>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function labelForAction(action) {
  const labels = {
    upload: 'Uploaded a file',
    version_upload: 'Uploaded a new version',
    download: 'Downloaded a file',
    share: 'Created a share link',
    share_download: 'Share link downloaded',
    restore: 'Restored a version',
    delete: 'Deleted a file',
    invite: 'Created an invitation',
    join: 'Joined the workspace',
  };
  return labels[action] || action;
}

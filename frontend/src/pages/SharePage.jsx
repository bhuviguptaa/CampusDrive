import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertCircle, Clock, Download, Loader2, ShieldCheck } from 'lucide-react';
import { API_BASE } from '../api/client.js';
import FileIcon from '../components/FileIcon.jsx';
import { formatBytes, formatDate } from '../utils/format.js';

export default function SharePage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch(`${API_BASE}/share/${token}`);
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Unable to open this link');
        if (active) setData(body);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [token]);

  return (
    <div className="share-page">
      <header className="share-header">
        <Link to="/" className="brand-row">
          <div className="brand-mark">CD</div>
          <div>
            <strong>CampusDrive</strong>
            <span>Secure file sharing</span>
          </div>
        </Link>
        <span className="soft-pill"><ShieldCheck size={15} /> Expiring link</span>
      </header>

      <main className="share-main">
        {loading ? (
          <div className="card share-card centered-card">
            <Loader2 className="spin" size={30} />
            <p>Checking this secure link...</p>
          </div>
        ) : error ? (
          <div className="card share-card centered-card">
            <div className="empty-illustration error"><AlertCircle size={32} /></div>
            <h1>Link unavailable</h1>
            <p>{error}</p>
            <p className="hint">Share links expire after 10 minutes. Ask the sender for a fresh link.</p>
            <Link to="/login" className="btn btn-secondary">Go to CampusDrive</Link>
          </div>
        ) : (
          <div className="card share-card">
            <div className="share-file-icon"><FileIcon mime={data.file.mimeType} size={34} /></div>
            <span className="eyebrow">Shared with you</span>
            <h1>{data.file.name}</h1>
            <p className="share-file-meta">{formatBytes(data.file.sizeBytes)} · Version {data.file.version}</p>

            <div className="share-expiry-card">
              <Clock size={18} />
              <div>
                <strong>Available until</strong>
                <span>{formatDate(data.expiresAt)}</span>
              </div>
            </div>

            <a className="btn btn-primary btn-block" href={`${API_BASE}${data.downloadUrl.replace('/api', '')}`}>
              <Download size={18} /> Download file
            </a>
            <p className="hint centered">This download is logged in the workspace activity feed.</p>
          </div>
        )}
      </main>
      <footer className="share-footer">CampusDrive Cloud · Private by design</footer>
    </div>
  );
}

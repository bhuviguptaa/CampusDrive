import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  History,
  Loader2,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { api, downloadFile, previewFile } from '../api/client.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fileKind, formatBytes, formatDate, timeAgo } from '../utils/format.js';
import FileIcon, { FileBadge } from '../components/FileIcon.jsx';
import Modal from '../components/Modal.jsx';
import NoTenant from '../components/NoTenant.jsx';

const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.docx';

export default function Files() {
  const { selectedTenant } = useTenant();
  const toast = useToast();
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [versionState, setVersionState] = useState({ open: false, file: null, versions: [], loading: false });
  const [shareState, setShareState] = useState({ open: false, file: null, share: null, loading: false });
  const [previewState, setPreviewState] = useState({ open: false, file: null, url: '', loading: false });
  const [busyId, setBusyId] = useState('');

  const loadFiles = async () => {
    if (!selectedTenant) return;
    setLoading(true);
    setError('');
    try {
      const data = await api(`/tenants/${selectedTenant.id}/files`);
      setFiles(data.files);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadFiles(); }, [selectedTenant?.id]);

  useEffect(() => () => {
    if (previewState.url) URL.revokeObjectURL(previewState.url);
  }, [previewState.url]);

  const filtered = useMemo(() => files.filter((file) => {
    const matchesQuery = file.name.toLowerCase().includes(query.toLowerCase());
    const matchesKind = kindFilter === 'all' || fileKind(file.mime_type) === kindFilter;
    return matchesQuery && matchesKind;
  }), [files, query, kindFilter]);

  if (!selectedTenant) return <NoTenant />;

  const validateForUpload = (file) => {
    if (!file) return false;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'png', 'jpg', 'jpeg', 'docx'].includes(ext)) {
      toast('Only PDF, PNG, JPG and DOCX files are allowed', 'error');
      return false;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast('File is larger than the 15 MB per-file limit', 'error');
      return false;
    }
    return true;
  };

  const handleUpload = async (file) => {
    if (!validateForUpload(file)) return;
    const body = new FormData();
    body.append('file', file);
    setUploading(true);
    try {
      const data = await api(`/tenants/${selectedTenant.id}/files`, { method: 'POST', body });
      toast(data.deduplicated ? 'File added instantly using deduplication' : 'File uploaded successfully');
      await loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
      setDragActive(false);
    }
  };

  const handleDrop = (event) => {
    event.preventDefault();
    handleUpload(event.dataTransfer.files?.[0]);
  };

  const handleVersionUpload = async (file, versionFile) => {
    if (!validateForUpload(versionFile)) return;
    const body = new FormData();
    body.append('file', versionFile);
    setBusyId(file.id);
    try {
      const data = await api(`/tenants/${selectedTenant.id}/files/${file.id}/versions`, { method: 'POST', body });
      toast(`Version ${data.version.version_number} uploaded`);
      await loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDownload = async (file) => {
    try {
      await downloadFile(selectedTenant.id, file.id, file.name);
      toast('Download started');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleDelete = async (file) => {
    if (!window.confirm(`Delete "${file.name}" and all its versions? This cannot be undone.`)) return;
    setBusyId(file.id);
    try {
      await api(`/tenants/${selectedTenant.id}/files/${file.id}`, { method: 'DELETE' });
      toast('File deleted');
      await loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusyId('');
    }
  };

  const openVersions = async (file) => {
    setVersionState({ open: true, file, versions: [], loading: true });
    try {
      const data = await api(`/tenants/${selectedTenant.id}/files/${file.id}/versions`);
      setVersionState({ open: true, file, versions: data.versions, loading: false });
    } catch (err) {
      toast(err.message, 'error');
      setVersionState((state) => ({ ...state, loading: false }));
    }
  };

  const restoreVersion = async (version) => {
    if (!window.confirm(`Restore version ${version.version_number} as the newest version?`)) return;
    try {
      const data = await api(
        `/tenants/${selectedTenant.id}/files/${versionState.file.id}/versions/${version.id}/restore`,
        { method: 'POST' },
      );
      toast(`Restored as version ${data.version.version_number}`);
      setVersionState((state) => ({ ...state, open: false }));
      await loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const openShare = async (file) => {
    setShareState({ open: true, file, share: null, loading: true });
    try {
      const data = await api(`/tenants/${selectedTenant.id}/files/${file.id}/share`, { method: 'POST' });
      setShareState({ open: true, file, share: data, loading: false });
    } catch (err) {
      toast(err.message, 'error');
      setShareState((state) => ({ ...state, loading: false }));
    }
  };

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareState.share.shareUrl);
      toast('Share link copied');
    } catch {
      toast('Could not copy automatically. Select the link manually.', 'error');
    }
  };

  const openPreview = async (file) => {
    if (!['pdf', 'image'].includes(fileKind(file.mime_type))) {
      toast('Preview is available for PDF and image files only', 'error');
      return;
    }
    setPreviewState({ open: true, file, url: '', loading: true });
    try {
      const url = await previewFile(selectedTenant.id, file.id);
      setPreviewState({ open: true, file, url, loading: false });
    } catch (err) {
      toast(err.message, 'error');
      setPreviewState((state) => ({ ...state, open: false, loading: false }));
    }
  };

  const closePreview = () => {
    if (previewState.url) URL.revokeObjectURL(previewState.url);
    setPreviewState({ open: false, file: null, url: '', loading: false });
  };

  return (
    <div className="page-stack">
      <div className="welcome-row">
        <div>
          <span className="eyebrow">File library</span>
          <h2>Keep every draft, report and poster together.</h2>
          <p>Files are private to this workspace. Versions and share links are managed automatically.</p>
        </div>
        <div className="header-actions">
          <span className="soft-pill">15 MB quota · {files.length} files</span>
          <button type="button" className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 size={17} className="spin" /> : <Upload size={17} />}
            {uploading ? 'Uploading...' : 'Upload file'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div
        className={`upload-zone ${dragActive ? 'drag-active' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED}
          hidden
          onChange={(event) => handleUpload(event.target.files?.[0])}
        />
        <div className="upload-icon"><UploadCloud size={28} /></div>
        <div>
          <strong>{uploading ? 'Uploading your file...' : 'Drop a file here or choose from your device'}</strong>
          <span>PDF, PNG, JPG or DOCX · maximum 15 MB per file</span>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => inputRef.current?.click()} disabled={uploading}>
          Browse files
        </button>
      </div>

      <section className="card table-card">
        <div className="table-toolbar">
          <div>
            <h3>All files</h3>
            <p>{filtered.length} of {files.length} files</p>
          </div>
          <div className="toolbar-fields">
            <div className="search-box">
              <Search size={17} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files..." />
            </div>
            <select className="compact-select" value={kindFilter} onChange={(event) => setKindFilter(event.target.value)}>
              <option value="all">All types</option>
              <option value="pdf">PDF</option>
              <option value="image">Images</option>
              <option value="docx">Word</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="table-loader"><Loader2 className="spin" size={24} /> Loading files...</div>
        ) : !filtered.length ? (
          <div className="empty-row tall">
            <div className="empty-illustration small"><Upload size={28} /></div>
            <h4>{files.length ? 'No files match your search' : 'Your workspace is ready for its first file'}</h4>
            <p>{files.length ? 'Try another search term or file type.' : 'Upload a class notes PDF, a design PNG or a project report DOCX.'}</p>
            {!files.length && <button type="button" className="btn btn-primary" onClick={() => inputRef.current?.click()}>Upload a file</button>}
          </div>
        ) : (
          <div className="file-table-wrap">
            <table className="file-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Size</th>
                  <th>Version</th>
                  <th>Updated</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((file) => (
                  <tr key={file.id}>
                    <td>
                      <div className="file-name-cell">
                        <div className="file-icon-box"><FileIcon mime={file.mime_type} size={20} /></div>
                        <div>
                          <strong>{file.name}</strong>
                          <span><FileBadge mime={file.mime_type} /> {formatDate(file.updated_at)}</span>
                        </div>
                      </div>
                    </td>
                    <td className="muted-cell">{formatBytes(file.size_bytes)}</td>
                    <td><span className="version-pill">v{file.current_version}</span></td>
                    <td className="muted-cell">{timeAgo(file.updated_at)}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="icon-btn" title="Preview" onClick={() => openPreview(file)}><Eye size={17} /></button>
                        <button type="button" className="icon-btn" title="Download" onClick={() => handleDownload(file)}><Download size={17} /></button>
                        <label className={`icon-btn ${busyId === file.id ? 'disabled' : ''}`} title="Upload new version">
                          {busyId === file.id ? <Loader2 size={17} className="spin" /> : <Upload size={17} />}
                          <input
                            type="file"
                            accept={ACCEPTED}
                            hidden
                            onChange={(event) => handleVersionUpload(file, event.target.files?.[0])}
                          />
                        </label>
                        <button type="button" className="icon-btn" title="Versions" onClick={() => openVersions(file)}><History size={17} /></button>
                        <button type="button" className="icon-btn" title="Share for 10 minutes" onClick={() => openShare(file)}><Share2 size={17} /></button>
                        <button type="button" className="icon-btn danger" title="Delete" onClick={() => handleDelete(file)} disabled={busyId === file.id}><Trash2 size={17} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={versionState.open}
        onClose={() => setVersionState((state) => ({ ...state, open: false }))}
        title={`Version history · ${versionState.file?.name || ''}`}
        subtitle="Only the latest 3 versions are retained."
      >
        {versionState.loading ? (
          <div className="modal-loader"><Loader2 className="spin" /> Loading versions...</div>
        ) : (
          <div className="version-list">
            {versionState.versions.map((version) => (
              <div key={version.id} className={`version-row ${version.isCurrent ? 'current' : ''}`}>
                <div className="version-marker">v{version.version_number}</div>
                <div>
                  <strong>{version.isCurrent ? 'Current version' : `Version ${version.version_number}`}</strong>
                  <span>{formatBytes(version.size_bytes)} · {formatDate(version.created_at)}</span>
                </div>
                {version.isCurrent ? (
                  <span className="soft-pill">Live</span>
                ) : (
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => restoreVersion(version)}>
                    <RotateCcw size={14} /> Restore
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={shareState.open}
        onClose={() => setShareState((state) => ({ ...state, open: false }))}
        title="Share this file"
        subtitle="Anyone with the link can download it until the link expires."
      >
        {shareState.loading ? (
          <div className="modal-loader"><Loader2 className="spin" /> Creating a secure link...</div>
        ) : shareState.share ? (
          <div className="share-box">
            <div className="share-expiry">
              <Share2 size={18} />
              <div>
                <strong>Expires in 10 minutes</strong>
                <span>{formatDate(shareState.share.expiresAt)}</span>
              </div>
            </div>
            <label className="field">
              <span>Share link</span>
              <div className="copy-wrap">
                <input readOnly value={shareState.share.shareUrl} onFocus={(event) => event.target.select()} />
                <button type="button" className="btn btn-primary btn-small" onClick={copyShare}><Copy size={15} /> Copy</button>
              </div>
            </label>
            <p className="hint">The recipient does not need a CampusDrive account. The server checks expiry on every request.</p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={previewState.open}
        onClose={closePreview}
        title={previewState.file?.name || 'Preview'}
        subtitle="Preview is streamed securely through the API."
        wide
      >
        {previewState.loading ? (
          <div className="modal-loader"><Loader2 className="spin" /> Preparing preview...</div>
        ) : previewState.file && fileKind(previewState.file.mime_type) === 'image' ? (
          <div className="preview-image-wrap">
            <img src={previewState.url} alt={previewState.file.name} />
          </div>
        ) : (
          <iframe className="pdf-frame" src={previewState.url} title={previewState.file?.name || 'PDF preview'} />
        )}
      </Modal>
    </div>
  );
}

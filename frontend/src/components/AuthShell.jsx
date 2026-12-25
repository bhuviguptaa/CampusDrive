import { Cloud, ShieldCheck, History, Share2 } from 'lucide-react';

export default function AuthShell({ children, title, subtitle }) {
  return (
    <div className="auth-layout">
      <section className="auth-hero">
        <div className="brand-row auth-brand">
          <div className="brand-mark">CD</div>
          <div>
            <strong>CampusDrive</strong>
            <span>Cloud workspace</span>
          </div>
        </div>
        <div className="auth-hero-copy">
          <span className="hero-kicker">Built for campus teams</span>
          <h1>One secure drive for every project team.</h1>
          <p>Store reports, designs and documents in isolated workspaces, with version history and quick share links.</p>
          <div className="hero-features">
            <div><ShieldCheck size={19} /><span>Tenant-isolated storage</span></div>
            <div><History size={19} /><span>Restore the last 3 versions</span></div>
            <div><Share2 size={19} /><span>10-minute share links</span></div>
          </div>
        </div>
        <div className="hero-foot"><Cloud size={16} /> Powered by Supabase Storage</div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <div className="auth-card-head">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          {children}
        </div>
        <p className="auth-note">CampusDrive Cloud Hackathon 2026 · Problem 3</p>
      </section>
    </div>
  );
}

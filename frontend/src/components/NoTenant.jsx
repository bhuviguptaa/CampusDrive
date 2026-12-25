import { Link } from 'react-router-dom';
import { Building2, FolderPlus } from 'lucide-react';

export default function NoTenant() {
  return (
    <div className="empty-workspace">
      <div className="empty-illustration"><FolderPlus size={40} /></div>
      <h2>Create or join a workspace</h2>
      <p>Every file lives inside a workspace. Create one for your team, or join with an invitation code from your project lead.</p>
      <Link className="btn btn-primary" to="/workspace"><Building2 size={18} /> Go to workspace setup</Link>
    </div>
  );
}

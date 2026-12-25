import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Files from './pages/Files.jsx';
import Activity from './pages/Activity.jsx';
import Workspace from './pages/Workspace.jsx';
import SharePage from './pages/SharePage.jsx';
import NotFound from './pages/NotFound.jsx';

function FullScreenLoader() {
  return (
    <div className="screen-loader">
      <div className="spinner" />
      <p>Opening CampusDrive...</p>
    </div>
  );
}

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/signup" element={<GuestOnly><Signup /></GuestOnly>} />
      <Route path="/share/:token" element={<SharePage />} />
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="files" element={<Files />} />
        <Route path="activity" element={<Activity />} />
        <Route path="workspace" element={<Workspace />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

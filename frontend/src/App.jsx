import { NavLink, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Login from "./pages/Login.jsx";
import Datasets from "./pages/Datasets.jsx";
import Jobs from "./pages/Jobs.jsx";
import NewJob from "./pages/NewJob.jsx";
import JobDetail from "./pages/JobDetail.jsx";
import Playground from "./pages/Playground.jsx";

function Protected() {
  const { user, loading, logout } = useAuth();
  if (loading) return <div className="center muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">⚡ LoRA Studio</div>
        <nav>
          <NavLink to="/jobs">Training jobs</NavLink>
          <NavLink to="/datasets">Datasets</NavLink>
          <NavLink to="/playground">Playground</NavLink>
        </nav>
        <div className="spacer" />
        <span className="muted small">{user.name}</span>
        <button className="btn ghost" onClick={logout}>Log out</button>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route path="/" element={<Navigate to="/jobs" replace />} />
        <Route path="/jobs" element={<Jobs />} />
        <Route path="/jobs/new" element={<NewJob />} />
        <Route path="/jobs/:id" element={<JobDetail />} />
        <Route path="/datasets" element={<Datasets />} />
        <Route path="/playground" element={<Playground />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

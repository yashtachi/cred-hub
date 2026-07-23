import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="mark" />
          <span className="brand-name">CredentialHub</span>
        </div>
        <p className="brand-org">{user?.organization ?? 'H2 Health'}</p>

        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">⌂</span> Home
          </NavLink>
          <NavLink to="/payers" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">◈</span> Payers
          </NavLink>
          <NavLink to="/documents" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">⧉</span> Documents
          </NavLink>
          <NavLink to="/process" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">☰</span> General Process
          </NavLink>
          <NavLink to="/quality" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">✓</span> Quality Center
          </NavLink>
          <NavLink to="/faq" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">?</span> FAQs
          </NavLink>
          <NavLink to="/announcements" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <span className="icon">◔</span> Announcements
          </NavLink>
        </nav>

        <div className="sidebar-foot">
          <div className="who">
            <div className="avatar">{user?.initials ?? '··'}</div>
            <div>
              <div className="who-name">{user?.displayName ?? 'Loading…'}</div>
              <div className="who-role">{user?.role?.replace('_', ' ') ?? ''}</div>
            </div>
          </div>
          <button className="logout-btn" onClick={logout}>Log out</button>
        </div>
      </aside>

      <main>
        <Outlet />
      </main>
    </div>
  );
}

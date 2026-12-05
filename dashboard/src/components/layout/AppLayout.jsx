import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { LogOut, Menu, ShieldHalf, UserCircle2, X } from 'lucide-react';
import { canSee, NAV_ITEMS } from '../../config/navigation';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useHealth, useStats } from '../../hooks/queries';
import { Badge, Spinner } from '../ui';

function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const stats = useStats();
  const items = NAV_ITEMS.filter((i) => canSee(i, user));

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={onClose} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy-900 text-slate-300 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="rounded-lg bg-accent p-2 text-white"><ShieldHalf className="size-5" /></div>
          <div>
            <p className="text-sm font-bold text-white">DEC Screening</p>
            <p className="text-xs text-slate-400">Field detection system</p>
          </div>
          <button type="button" className="ml-auto lg:hidden" onClick={onClose} aria-label="Close menu"><X className="size-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {items.map((item) => {
            const count = item.badge ? stats.data?.[item.badge] : 0;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                onClick={onClose}
                // Download the page's code as soon as the pointer is over the link.
                onMouseEnter={() => item.load()}
                onFocus={() => item.load()}
                className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${isActive ? 'bg-navy-700 font-medium text-white' : 'hover:bg-navy-800 hover:text-white'}`}
              >
                <item.icon className="size-4" />
                <span className="flex-1">{item.label}</span>
                {count > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-white">{count}</span>}
              </NavLink>
            );
          })}
        </nav>
        <p className="px-5 py-4 text-xs text-slate-500">Prototype · simulated data</p>
      </aside>
    </>
  );
}

function StatusDot({ ok, label }) {
  return (
    <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex" title={label}>
      <span className={`size-2 rounded-full ${ok ? 'bg-ok' : 'bg-danger'}`} /> {label}
    </span>
  );
}

function Topbar({ onMenu }) {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const health = useHealth();
  const mlUp = health.data?.ml_service === 'ok';

  return (
    <header className="sticky top-0 z-20 flex items-center gap-4 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
      <button type="button" className="lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="size-5" /></button>
      <div className="flex items-center gap-4">
        <StatusDot ok={connected} label={connected ? 'Live' : 'Offline'} />
        <StatusDot ok={mlUp} label={mlUp ? 'ML service' : 'ML service down'} />
      </div>
      <div className="ml-auto flex items-center gap-3">
        <Link to="/account" className="flex items-center gap-2 text-sm text-slate-700 hover:text-accent">
          <UserCircle2 className="size-5" />
          <span className="hidden sm:inline">{user?.full_name}</span>
          <Badge value={user?.role} />
        </Link>
        <button type="button" onClick={logout} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Sign out" aria-label="Sign out">
          <LogOut className="size-4" />
        </button>
      </div>
    </header>
  );
}

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  return (
    <div className="min-h-full">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      <div className="lg:pl-64">
        <Topbar onMenu={() => setMenuOpen(true)} />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {/* key resets the error/loading boundary on navigation */}
          <Suspense key={location.pathname} fallback={<Spinner label="Loading page…" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

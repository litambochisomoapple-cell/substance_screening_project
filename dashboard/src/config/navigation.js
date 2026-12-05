// config/navigation.js - single source of truth for pages.
// The sidebar, the router and the role guards are all generated from this list,
// so adding a page = adding one entry (Open/Closed principle).
// `load` is a dynamic import: each page is its own JS file, downloaded only when
// first visited (or when the user hovers its link - see Sidebar).
import {
  Activity, Bell, BrainCircuit, Cpu, FileSearch, LayoutDashboard, Map, ScrollText, ShieldCheck, Users,
} from 'lucide-react';
import { ANALYSTS, MANAGERS, STAFF } from './constants';

export const NAV_ITEMS = [
  { path: '/', label: 'Overview', icon: LayoutDashboard, load: () => import('../pages/OverviewPage') },
  { path: '/live', label: 'Live Screening', icon: Activity, roles: STAFF, load: () => import('../pages/LiveScreeningPage') },
  { path: '/inspections', label: 'Inspections', icon: FileSearch, load: () => import('../pages/InspectionsPage') },
  { path: '/alerts', label: 'Alerts', icon: Bell, badge: 'open_alerts', load: () => import('../pages/AlertsPage') },
  { path: '/map', label: 'Map', icon: Map, load: () => import('../pages/MapPage') },
  { path: '/devices', label: 'Devices', icon: Cpu, roles: MANAGERS, load: () => import('../pages/DevicesPage') },
  { path: '/evidence', label: 'Evidence', icon: ShieldCheck, roles: MANAGERS, load: () => import('../pages/EvidencePage') },
  { path: '/models', label: 'Model Performance', icon: BrainCircuit, roles: ANALYSTS, load: () => import('../pages/ModelPerformancePage') },
  { path: '/users', label: 'Users', icon: Users, roles: ['admin'], load: () => import('../pages/UsersPage') },
  { path: '/audit', label: 'Audit Log', icon: ScrollText, roles: ['admin'], load: () => import('../pages/AuditPage') },
];

// Pages that exist but are not in the sidebar.
export const HIDDEN_ROUTES = [
  { path: '/inspections/:id', load: () => import('../pages/InspectionDetailPage') },
  { path: '/account', load: () => import('../pages/AccountPage') },
];

export const canSee = (item, user) => !item.roles || (user && item.roles.includes(user.role));

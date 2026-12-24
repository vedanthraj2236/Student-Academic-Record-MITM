import React, { useState } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  UserCheck,
  Users,
  X,
  ClipboardEdit,
  FileText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { Avatar } from './Avatar.tsx';
import { formatRoleLabel } from '../lib/utils.ts';
import { COLLEGE_METADATA } from '../lib/timetable.ts';

export type NavRoute =
  | 'search'
  | 'dashboard'
  | 'profile'
  | 'gradebook'
  | 'courses'
  | 'users'
  | 'docs';

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  breadcrumb: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

interface NavItem {
  id: NavRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Array<'admin' | 'faculty' | 'student'>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'search', label: 'Search Records', icon: Search, roles: ['admin', 'faculty'] },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'faculty'] },
  { id: 'profile', label: 'My Academic Record', icon: UserCheck, roles: ['student'] },
  { id: 'gradebook', label: 'Marks & Attendance', icon: ClipboardEdit, roles: ['admin', 'faculty'] },
  { id: 'courses', label: 'Departments & Courses', icon: BookOpen, roles: ['admin', 'faculty'] },
  { id: 'users', label: 'Users & Roles', icon: Users, roles: ['admin'] },
  { id: 'docs', label: 'Timetable & Docs', icon: FileText, roles: ['admin', 'faculty'] },
];

export function AppShell({
  activeRoute,
  onNavigate,
  breadcrumb,
  headerAction,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;
  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleSelect = (route: NavRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => handleSelect(user.role === 'student' ? 'profile' : 'search')}
          className="text-left min-w-0"
        >
          <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {COLLEGE_METADATA.shortName}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            Academic Registry · IOT
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const isActive =
            activeRoute === item.id || (activeRoute === 'profile' && item.id === 'search' && user.role !== 'student');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/70 dark:text-blue-200'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} photoUrl={user.photoUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {user.name}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {formatRoleLabel(user.role)}
              {user.rollNo
                ? ` · ${user.rollNo}`
                : user.role === 'faculty' && user.assignedCourseCodes && user.assignedCourseCodes.length > 0
                ? ` · ${user.assignedCourseCodes.join(', ')}`
                : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-50">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
              {breadcrumb}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerAction}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

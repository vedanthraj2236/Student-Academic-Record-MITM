import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { COLLEGE_METADATA, COHORT_METADATA } from '../lib/timetable.ts';

const CAMPUS_BANNER = '/src/assets/images/campus_login_banner_1797767482189.jpg';

const SAMPLE_ACCOUNTS = [
  {
    roleLabel: 'Administrator',
    email: 'admin@university.edu',
    password: 'Admin@123',
    summary: 'Full CRUD across all subjects, import, users & analytics',
  },
  {
    roleLabel: 'Faculty · Prof. SEEMA C K (DSA, DS LAB)',
    email: 'seemack@gmail.com',
    password: 'Faculty@123',
    summary: 'May edit M25BCS304 & M25BCSL306 only (read-only elsewhere)',
  },
  {
    roleLabel: 'Faculty · Prof. HARSHITA L S (OS)',
    email: 'harshitals@gmail.com',
    password: 'Faculty@123',
    summary: 'May edit M25BCS301 only (read-only elsewhere)',
  },
  {
    roleLabel: 'Student (VEDANTH K)',
    email: 'vedanthk@gmail.com',
    password: '4MH25IC043',
    summary: 'Own transcript & attendance only (password = USN)',
  },
] as const;

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();

  const [email, setEmail] = useState('admin@university.edu');
  const [password, setPassword] = useState('Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      notify(`Signed in as ${user.name}.`, 'success');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid email or password. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Editorial architectural visual panel */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-slate-900">
        {!bannerError ? (
          <img
            src={CAMPUS_BANNER}
            alt="Modern university library and academic courtyard"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900" />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/42 to-slate-950/28"
        />

        <div className="relative z-10 p-10 xl:p-14">
          <div className="text-sm font-bold tracking-wide text-white uppercase">
            {COLLEGE_METADATA.name}
          </div>
          <div className="mt-1 text-xs text-slate-200/90">
            {COLLEGE_METADATA.affiliation} · {COLLEGE_METADATA.accreditation}
          </div>
        </div>

        <div className="relative z-10 p-10 xl:p-14 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-wider text-blue-200 mb-2">
            {COLLEGE_METADATA.department}
          </p>
          <h1 className="text-3xl xl:text-4xl font-semibold tracking-tight text-white leading-tight">
            Student Academic Record Searching System
          </h1>
          <p className="mt-4 text-base text-slate-200 leading-relaxed">
            {COHORT_METADATA.semesterLabel} · {COHORT_METADATA.session}.
            Role-based access with subject-scoped faculty editing, BST-indexed USN search,
            cohort EDA analytics, and official weekly timetables.
          </p>
          <div className="mt-8 pt-6 border-t border-white/20 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-200 tabular-nums">
            <span>Branch: {COHORT_METADATA.branch}</span>
            <span aria-hidden="true">·</span>
            <span>9 Core Courses + Dip. Maths</span>
            <span aria-hidden="true">·</span>
            <span>{COHORT_METADATA.totalStudents} Students</span>
            <span aria-hidden="true">·</span>
            <span>Room {COHORT_METADATA.room}</span>
          </div>
        </div>
      </div>

      {/* Sign-in column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 lg:p-12">
        <div className="flex items-center justify-between gap-2">
          <div className="lg:hidden min-w-0">
            <div className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {COLLEGE_METADATA.name}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              Dept. of CSE-IoT & Cybersecurity
            </div>
          </div>
          <span className="hidden lg:inline text-xs text-slate-500 dark:text-slate-400">
            {COLLEGE_METADATA.shortName} · Role-based portal
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-8">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Sign in to your account
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Enter your academic credentials to access role-scoped student records and analytics.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-800 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@university.edu"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-blue-800"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          {/* Role quick-fill accounts */}
          <div className="mt-7 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-800 dark:text-blue-400" />
              Sample role accounts (click to autofill)
            </div>
            <div className="space-y-2">
              {SAMPLE_ACCOUNTS.map((acct) => {
                const active = email === acct.email;
                return (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword(acct.password);
                      setError(null);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'border-blue-800 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {acct.roleLabel}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {acct.email}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {acct.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 text-center lg:text-left">
          Protected with bcrypt password hashing, in-memory JWT sessions, and role-based access control.
        </p>
      </div>
    </div>
  );
}

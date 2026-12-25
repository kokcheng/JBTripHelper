import {
  CalendarCheck2,
  CheckSquare,
  Compass,
  MapPin,
  Monitor,
  Moon,
  Sun,
  Wallet,
  WifiOff,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { formatSgTimestamp } from '../lib/time';
import type { TabId, ThemePreference } from '../types/trip';

interface LayoutProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  isOffline: boolean;
  snapshotGeneratedAt: string | null;
  theme: ThemePreference;
  systemIsDark: boolean;
  onSetTheme: (theme: ThemePreference) => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: typeof Compass;
}> = [
  { id: 'today', label: 'Today', icon: Compass },
  { id: 'plan', label: 'Plan', icon: CalendarCheck2 },
  { id: 'places', label: 'Places', icon: MapPin },
  { id: 'money', label: 'Money', icon: Wallet },
  { id: 'checklist', label: 'Checklist', icon: CheckSquare },
];

export function Layout({
  activeTab,
  onSelectTab,
  isOffline,
  snapshotGeneratedAt,
  theme,
  systemIsDark,
  onSetTheme,
  children,
}: LayoutProps) {
  const nextThemeLabel =
    theme === 'system'
      ? `Theme: System (${systemIsDark ? 'dark' : 'light'})`
      : theme === 'light'
        ? 'Theme: Light'
        : 'Theme: Dark';

  return (
    <div className="min-h-dvh pb-24 md:pb-12">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 90%, transparent)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <a
            href="#/today"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('today');
            }}
            className="flex min-h-11 items-center gap-2.5 rounded-xl pr-2"
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-bold"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-ink)' }}
              aria-hidden="true"
            >
              JB
            </span>
            <div className="leading-tight">
              <span className="block text-base font-bold tracking-tight">JB Trip Helper</span>
              <span className="block text-xs" style={{ color: 'var(--muted)' }}>
                SG ↔ JB · Offline-ready
              </span>
            </div>
          </a>

          {/* Desktop top navigation */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeTab === item.id;
              return (
                <a
                  key={item.id}
                  href={`#/${item.id}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectTab(item.id);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors"
                  style={
                    isCurrent
                      ? { backgroundColor: 'var(--brand-soft)', color: 'var(--brand)' }
                      : { color: 'var(--muted)' }
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              );
            })}
          </nav>

          {/* 3-state theme control (Light / Dark / System) */}
          <div
            role="group"
            aria-label={nextThemeLabel}
            className="inline-flex items-center rounded-xl p-1"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            {(
              [
                { value: 'light', label: 'Light theme', icon: Sun },
                { value: 'dark', label: 'Dark theme', icon: Moon },
                {
                  value: 'system',
                  label: `System theme (currently ${systemIsDark ? 'dark' : 'light'})`,
                  icon: Monitor,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSetTheme(opt.value)}
                  aria-label={opt.label}
                  aria-pressed={selected}
                  title={opt.label}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2 transition-colors"
                  style={
                    selected
                      ? { backgroundColor: 'var(--surface)', color: 'var(--brand)' }
                      : { color: 'var(--muted)' }
                  }
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Offline status strip */}
        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            className="border-t px-4 py-2 text-center text-xs font-semibold"
            style={{
              backgroundColor: 'var(--warn-bg)',
              color: 'var(--warn-ink)',
              borderColor: 'var(--border)',
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Offline — showing your saved plan and snapshot data last updated{' '}
                {formatSgTimestamp(snapshotGeneratedAt)}.
              </span>
            </span>
          </div>
        )}
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-5 md:py-7">
        {children}
      </main>

      <footer
        className="mx-auto mt-6 max-w-5xl border-t px-4 pt-5 text-xs"
        style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong>Privacy first:</strong> No account, no ads, no tracking. Your trip plan,
            checklist, favourites, budget, and expenses stay only on this device.
          </p>
          <p className="shrink-0">All times shown in SGT / MYT (UTC+8).</p>
        </div>
        <p className="mt-2">
          Weather snapshot by{' '}
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Open-Meteo.com
          </a>{' '}
          (CC BY 4.0). Reference FX via{' '}
          <a
            href="https://frankfurter.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Frankfurter
          </a>{' '}
          (ECB). Rules, fares, and opening hours can change — always verify official sources before
          you travel.
        </p>
      </footer>

      {/* Mobile bottom navigation bar — one-handed checkpoint-friendly */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={`#/${item.id}`}
                aria-current={isCurrent ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTab(item.id);
                }}
                className="relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-semibold"
                style={{ color: isCurrent ? 'var(--brand)' : 'var(--muted)' }}
              >
                {isCurrent && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 top-0 h-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--brand)' }}
                  />
                )}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

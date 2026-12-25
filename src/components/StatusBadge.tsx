import { AlertTriangle, CheckCircle2, Info, WifiOff } from 'lucide-react';

export type BadgeTone = 'ok' | 'warn' | 'danger' | 'neutral';

export function StatusBadge({
  tone,
  label,
  icon = 'auto',
}: {
  tone: BadgeTone;
  label: string;
  icon?: 'auto' | 'offline' | 'none';
}) {
  const styles: Record<BadgeTone, { bg: string; color: string }> = {
    ok: { bg: 'var(--ok-bg)', color: 'var(--ok-ink)' },
    warn: { bg: 'var(--warn-bg)', color: 'var(--warn-ink)' },
    danger: { bg: 'var(--danger-bg)', color: 'var(--danger-ink)' },
    neutral: { bg: 'var(--surface-subtle)', color: 'var(--muted)' },
  };

  const Icon =
    icon === 'offline'
      ? WifiOff
      : icon === 'none'
        ? null
        : tone === 'ok'
          ? CheckCircle2
          : tone === 'warn' || tone === 'danger'
            ? AlertTriangle
            : Info;

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold leading-none"
      style={{ backgroundColor: styles[tone].bg, color: styles[tone].color }}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{label}</span>
    </span>
  );
}

import i18n from '@/i18n';

/** Display name of a plan id ("free", "pro", …). */
export function planName(plan?: string | null): string {
  const id = plan || 'free';
  if (id === 'free') return i18n.t('Free');
  return id.charAt(0).toUpperCase() + id.slice(1);
}

// date-fns wrappers that follow the interface language (day and month names, "ago", …).
import {
  format as dfFormat,
  formatDistanceToNow as dfFormatDistanceToNow,
  type FormatOptions,
  type FormatDistanceToNowOptions,
} from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import i18n from '@/i18n';

export const dateLocale = () => (i18n.language?.startsWith('fr') ? fr : enUS);

export function format(date: Date | number, pattern: string, options?: FormatOptions) {
  return dfFormat(date, pattern, { locale: dateLocale(), ...options });
}

export function formatDistanceToNow(date: Date | number, options?: FormatDistanceToNowOptions) {
  return dfFormatDistanceToNow(date, { locale: dateLocale(), ...options });
}

import { setFormatTimeZone } from "./datetime";
import { setFormatCurrency } from "./money";

export interface FormattingSettings {
  timeZone?: string;
  currency?: string;
}

export function setFormattingSettings(settings: FormattingSettings): void {
  if (settings.timeZone !== undefined) {
    setFormatTimeZone(settings.timeZone);
  }
  if (settings.currency !== undefined) {
    setFormatCurrency(settings.currency);
  }
}

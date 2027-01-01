export const STORAGE_KEY = 'freebetting.v2';
export const START_BANKROLL = 1000;

export function loadBankroll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return START_BANKROLL;
    const parsed = JSON.parse(raw);
    const value = Number(parsed?.bankroll);
    return Number.isFinite(value) ? Math.max(0, Math.round(value)) : START_BANKROLL;
  } catch {
    return START_BANKROLL;
  }
}

export function saveBankroll(amount) {
  try {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch {
      saved = {};
    }
    saved.bankroll = Math.max(0, Math.round(amount));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Private mode can reject writes; the session still works.
  }
}

export function formatMoney(value, decimals = 0) {
  return `$${Number(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

/**
 * Safe wrappers for browser APIs (localStorage, ServiceWorker, Notification)
 * that can throw DOMException SecurityError inside cross-origin or restricted iframes
 * (e.g., Google AI Studio Preview, strict third-party storage blocking, private modes).
 */

export function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.localStorage;
    if (!storage) return null;
    return storage;
  } catch {
    return null;
  }
}

export function safeLocalStorageGetItem(key: string): string | null {
  try {
    const storage = getSafeLocalStorage();
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

export function safeLocalStorageSetItem(key: string, value: string): void {
  try {
    const storage = getSafeLocalStorage();
    if (storage) {
      storage.setItem(key, value);
    }
  } catch {
    // Ignore restricted storage or quota errors
  }
}

export function safeLocalStorageRemoveItem(key: string): void {
  try {
    const storage = getSafeLocalStorage();
    if (storage) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

export function getSafeServiceWorker(): ServiceWorkerContainer | null {
  if (typeof navigator === 'undefined') return null;
  try {
    if (!('serviceWorker' in navigator)) return null;
    return navigator.serviceWorker || null;
  } catch {
    return null;
  }
}

export function getSafeNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (!('Notification' in window) || typeof window.Notification === 'undefined') {
      return 'unsupported';
    }
    return window.Notification.permission || 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export async function requestSafeNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined') return 'unsupported';
  try {
    if (!('Notification' in window) || typeof window.Notification === 'undefined') {
      return 'unsupported';
    }
    return await window.Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}

export function isPushManagerAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      'Notification' in window &&
      getSafeServiceWorker() !== null &&
      'PushManager' in window
    );
  } catch {
    return false;
  }
}

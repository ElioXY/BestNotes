/** Native shell glue: status bar, keyboard, back button, haptics. */
import { Capacitor } from '@capacitor/core';
import { useUI } from '../store/ui';

export const isNative = () => Capacitor.isNativePlatform();

export async function initNativeShell() {
  if (!Capacitor.isNativePlatform()) return;

  const [{ StatusBar, Style }, { Keyboard }, { App }, { Haptics, ImpactStyle }] = await Promise.all([
    import('@capacitor/status-bar'),
    import('@capacitor/keyboard'),
    import('@capacitor/app'),
    import('@capacitor/haptics'),
  ]);

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const paintStatusBar = () => {
    void StatusBar.setStyle({ style: dark.matches ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      void StatusBar.setBackgroundColor({ color: dark.matches ? '#000000' : '#F5F5F7' });
    }
  };
  paintStatusBar();
  dark.addEventListener('change', paintStatusBar);

  void Keyboard.setAccessoryBarVisible({ isVisible: false }).catch(() => {});

  // Android hardware back button: pop navigation instead of closing the app.
  void App.addListener('backButton', ({ canGoBack }) => {
    const { route, back } = useUI.getState();
    if (document.querySelector('[data-modal-open="true"]')) {
      document.dispatchEvent(new CustomEvent('bestnotes:close-modal'));
      return;
    }
    if (route.name !== 'library') {
      back();
      return;
    }
    if (!canGoBack) {
      void App.minimizeApp().catch(() => void App.exitApp());
    }
  });

  // Expose a tiny haptics helper for the UI.
  (window as any).__haptic = (style: 'light' | 'medium' = 'light') => {
    void Haptics.impact({ style: style === 'light' ? ImpactStyle.Light : ImpactStyle.Medium }).catch(() => {});
  };
}

export function haptic(style: 'light' | 'medium' = 'light') {
  const fn = (window as any).__haptic;
  if (typeof fn === 'function') fn(style);
}

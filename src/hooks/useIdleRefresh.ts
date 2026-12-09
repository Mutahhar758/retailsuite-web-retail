import { useEffect, useRef } from 'react';

// Temporarily set to 2 minutes for testing (change to 3 * 60 * 60 * 1000 for 3 hours)
export const IDLE_REFRESH_TIMEOUT_MS = 3 * 60 * 60 * 1000;

const ACTIVITY_THROTTLE_MS = 5 * 1000;
const CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes fallback check

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'touchstart',
  'pointerdown',
  'wheel',
];

interface UseIdleRefreshOptions {
  enabled?: boolean;
  timeoutMs?: number;
  onIdle: () => void | Promise<void>;
}

/**
 * Tracks keyboard, mouse, touch, and scroll activity in memory and invokes `onIdle`
 * once the app has been unused for `timeoutMs`.
 */
export function useIdleRefresh({
  enabled = true,
  timeoutMs = IDLE_REFRESH_TIMEOUT_MS,
  onIdle,
}: UseIdleRefreshOptions): void {
  const onIdleRef = useRef(onIdle);
  const lastActivityRef = useRef<number>(Date.now());
  const lastRescheduleRef = useRef<number>(0);
  const hasTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    if (!enabled) {
      hasTriggeredRef.current = false;
      return;
    }

    hasTriggeredRef.current = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const clearScheduledTimeout = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const triggerIdle = () => {
      if (hasTriggeredRef.current) return;
      hasTriggeredRef.current = true;
      clearScheduledTimeout();
      void onIdleRef.current();
    };

    const scheduleTimeout = (lastActivity: number) => {
      clearScheduledTimeout();
      const remaining = timeoutMs - (Date.now() - lastActivity);
      if (remaining <= 0) {
        triggerIdle();
        return;
      }
      timeoutId = setTimeout(checkIdle, remaining);
    };

    const checkIdle = () => {
      if (hasTriggeredRef.current) return;
      if (Date.now() - lastActivityRef.current >= timeoutMs) {
        triggerIdle();
        return;
      }
      scheduleTimeout(lastActivityRef.current);
    };

    const now = Date.now();
    lastActivityRef.current = now;
    lastRescheduleRef.current = now;
    scheduleTimeout(now);

    const handleActivity = () => {
      if (hasTriggeredRef.current) return;
      const currentNow = Date.now();

      // If the tab/computer was asleep longer than timeoutMs, trigger before resetting
      if (currentNow - lastActivityRef.current >= timeoutMs) {
        triggerIdle();
        return;
      }

      lastActivityRef.current = currentNow;
      if (currentNow - lastRescheduleRef.current >= ACTIVITY_THROTTLE_MS) {
        lastRescheduleRef.current = currentNow;
        scheduleTimeout(currentNow);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const handleFocus = () => {
      checkIdle();
    };

    const listenerOptions: AddEventListenerOptions = { passive: true, capture: true };
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, handleActivity, listenerOptions);
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    const intervalId = setInterval(checkIdle, CHECK_INTERVAL_MS);

    return () => {
      clearScheduledTimeout();
      clearInterval(intervalId);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, handleActivity, listenerOptions);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [enabled, timeoutMs]);
}

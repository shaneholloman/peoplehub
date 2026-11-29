'use client';

import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/card';

export interface AppStatus {
  search: { configured: boolean };
  research: { configured: boolean; model?: string; problem?: string };
}

export function useAppStatus() {
  const [status, setStatus] = useState<AppStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/status')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: AppStatus | null) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  return status;
}

/** Tells a first-time user which key is missing, before they hit an error. */
export function SetupNotice() {
  const status = useAppStatus();
  if (!status || status.search.configured) return null;
  return (
    <Alert tone="info" className="text-left">
      <strong>Almost ready.</strong> Add <code>BRIGHTDATA_API_KEY</code> to <code>.env.local</code> and restart{' '}
      <code>npm run dev</code>. Get a key in your{' '}
      <a className="underline" href="https://brightdata.com/cp/setting/users" target="_blank" rel="noopener noreferrer">
        Bright Data account settings
      </a>
      .
    </Alert>
  );
}

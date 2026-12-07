'use client';

import { useEffect } from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('NEX WORLD CLIENT ERROR:', error);
  }, [error]);

  return (
    <main style={{ padding: 24, color: '#fff', background: '#111', minHeight: '100vh' }}>
      <h1>Ошибка NEX WORLD</h1>
      <p>Причина ошибки:</p>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: '#ff7777' }}>
        {error.message}
      </pre>
      <p>Код: {error.digest || 'не указан'}</p>
      <button onClick={() => reset()} style={{ padding: 12 }}>
        Повторить загрузку
      </button>
    </main>
  );
}

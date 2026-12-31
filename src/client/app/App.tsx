import { useEffect, useState } from 'react';
import { getHealth } from '../lib/api-client';
export function App() {
  const [attempt, retry] = useState(0);
  const [state, setState] = useState('检查中…');
  useEffect(() => {
    const controller = new AbortController();
    void getHealth(controller.signal).then(
      () => {
        if (!controller.signal.aborted) setState('服务正常');
      },
      () => {
        if (!controller.signal.aborted) setState('检查失败');
      },
    );
    return () => controller.abort();
  }, [attempt]);
  return (
    <main>
      <h1>GCT · Group Champions Tour</h1>
      <p role="status">{state}</p>
      {state === '检查失败' && (
        <button
          onClick={() => {
            setState('检查中…');
            retry((n) => n + 1);
          }}
        >
          重试
        </button>
      )}
    </main>
  );
}

import { it, expect, afterEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/client/app/App';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it('only retries on request', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ success: true, data: { status: 'ok' } }, { status: 500 }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { success: true, data: { status: 'ok' } },
        { headers: { 'X-Request-Id': crypto.randomUUID() } },
      ),
    );
  vi.stubGlobal('fetch', fetcher);
  render(<App />);
  expect(screen.getByRole('status')).toHaveTextContent('检查中');
  await screen.findByText('检查失败');
  expect(screen.queryByText('服务正常')).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  await userEvent.setup().click(screen.getByRole('button', { name: '重试' }));
  await screen.findByText('服务正常');
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it('cancels pending requests', () => {
  let pending: AbortSignal | null | undefined;
  vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
    pending = init.signal;
    return new Promise(() => {});
  });
  const view = render(<App />);
  expect(pending?.aborted).toBe(false);
  view.unmount();
  expect(pending?.aborted).toBe(true);
});

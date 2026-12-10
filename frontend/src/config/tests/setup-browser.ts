import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup(); // In case you use React Testing Library with Playwright
});

// Report and letter downloads (useReportDownload) create a blob: link and click it. In browser mode
// that is a real click in a real Chromium, so every test that exercises a download saved a file (the
// 3-byte stub "PDF"s). Cancel those clicks: the code under test still builds the blob, the link and
// the click, which is what the tests assert on; only the browser's download is skipped.
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as Element | null)?.closest?.('a[href^="blob:"]');
      if (link) {
        event.preventDefault();
      }
    },
    true,
  );
}

// Mock scrollIntoView if your tests rely on it
if (typeof window !== 'undefined' && window.HTMLElement?.prototype) {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
}

// Provide a mock matchMedia if your components rely on it
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = () => ({
    matches: false,
    media: '',
    onchange: null,
    addListener: vi.fn(), // Legacy method
    removeListener: vi.fn(), // Legacy method
    addEventListener: vi.fn(), // Modern method
    removeEventListener: vi.fn(), // Modern method
    dispatchEvent: vi.fn(),
  });
}

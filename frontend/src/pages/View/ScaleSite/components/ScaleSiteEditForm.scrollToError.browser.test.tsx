import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../../../config/tests/setup-env';

/**
 * Pins the scoping question raised in PR review of the scroll-to-error branch: `scrollToError()`
 * uses a document-wide selector (`document.querySelector('[class*="--invalid"]')`), so in principle
 * an invalid control elsewhere on the page — earlier in document order — could win over a modal's
 * own first error and scroll the user away from the dialog.
 *
 * It doesn't happen here because both in-place edit forms (`ScaleSiteEditForm`, `ScalerEditForm`) render
 * inside the Summary tab, which is the FIRST `<TabPanel>` in document order, and Carbon's `Modal`
 * renders inline (no portal) — so the modal's own error always precedes any later-tab form's error.
 * This test locks that invariant in: even with a decoy invalid control placed AFTER the modal in the
 * DOM, the scroll target stays inside the dialog. If someone later moves the modal below other form
 * content, this fails.
 */

vi.mock('@/context/auth/useAuth', () => ({
  useAuth: () => ({ userToken: async () => 'tok' }),
}));

// Covers both ScaleSiteEditModal's site-type LOV and the nested DistrictSelect's region/district LOV.
vi.mock('@/hooks/useLovOptions', () => ({
  useLovOptions: () => ({
    data: [{ code: 'A', description: 'Option A' }],
    error: null,
    isLoading: false,
  }),
}));

vi.mock('@/services/APIs', () => ({
  BackendApiConfig: { BASE: '/api' },
  default: {
    scaleSites: { updateScaleSite: vi.fn() },
    lov: { getScaleMethodTypeLov: vi.fn() },
  },
}));

import ScaleSiteEditForm from './ScaleSiteEditForm';

// siteName intentionally empty so the required "Scale Site Name" field is the first invalid control.
const summary = { scaleSiteIdNmbr: 'SS-1', siteName: '' } as never;

const renderModal = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ScaleSiteEditForm onDone={vi.fn()} summary={summary} />
    </QueryClientProvider>,
  );
};

describe('ScaleSiteEditForm — scroll-to-error stays inside the form', () => {
  let scrollMock: ReturnType<typeof vi.spyOn>;
  let decoy: HTMLElement | undefined;

  beforeEach(() => {
    scrollMock = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
  });

  afterEach(() => {
    decoy?.remove();
    decoy = undefined;
    vi.restoreAllMocks();
  });

  it('scrolls to the form’s own first error, not a later-in-document invalid control', async () => {
    const { getByText } = renderModal();

    // A competing invalid control appended to <body> AFTER the modal, so it is LATER in document
    // order. The document-wide selector must still pick the modal's (earlier) error, not this one.
    decoy = document.createElement('div');
    decoy.className = 'cds--text-input cds--text-input--invalid';
    decoy.innerHTML = '<input id="decoy-invalid" />';
    document.body.append(decoy);

    fireEvent.click(getByText('Save changes'));

    await waitFor(() => expect(scrollMock).toHaveBeenCalledTimes(1));

    const scrolled = scrollMock.mock.instances[0] as HTMLElement;
    const form = document.querySelector('[data-testid="scale-site-edit-form"]');
    expect(form).not.toBeNull();
    // The scroll target is inside the in-place form…
    expect(form?.contains(scrolled)).toBe(true);
    // …and is the site-name field's invalid wrapper, not the decoy outside it.
    expect(scrolled).toBe(document.getElementById('scale-site-name')?.closest('.cds--text-input--invalid'));
    expect(scrolled).not.toBe(decoy);
  });
});

describe('ScaleSiteEditForm — inline validation', () => {
  it('shows a field’s error once it is left, before any Save', () => {
    const { queryByText, getByText } = renderModal();
    expect(queryByText('Scale Site Name is required.')).toBeNull();

    fireEvent.focusOut(document.getElementById('scale-site-name')!);

    expect(getByText('Scale Site Name is required.')).toBeTruthy();
    // A field not yet visited stays quiet.
    expect(queryByText('Description of Site Location is required.')).toBeNull();
  });
});

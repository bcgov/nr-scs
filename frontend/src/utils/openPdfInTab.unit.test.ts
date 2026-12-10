import { afterEach, describe, expect, it, vi } from 'vitest';

import { closePendingTab, openPendingTab, showPdfInTab } from './openPdfInTab';

const fakeTab = () =>
  ({ closed: false, opener: {}, location: { href: '' }, document: { title: '' }, close: vi.fn() }) as unknown as Window;

afterEach(() => vi.restoreAllMocks());

describe('openPdfInTab', () => {
  it('opens a blank tab at once, cut off from this window', () => {
    const tab = fakeTab();
    const open = vi.spyOn(window, 'open').mockReturnValue(tab);

    expect(openPendingTab()).toBe(tab);
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();
  });

  it('shows the letter as a PDF in the tab, without downloading it', () => {
    const tab = fakeTab();
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:letter');
    const fallback = vi.fn();

    showPdfInTab(tab, new Blob(['%PDF']), fallback);

    expect(tab.location.href).toBe('blob:letter');
    expect(fallback).not.toHaveBeenCalled();
    expect((vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob).type).toBe('application/pdf');
  });

  it('falls back to the download when the browser refused the tab', () => {
    const fallback = vi.fn();
    showPdfInTab(null, new Blob(['%PDF']), fallback);
    expect(fallback).toHaveBeenCalled();
  });

  it('downloads instead, closing the tab, when the tab will not take the document', () => {
    const tab = fakeTab();
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
      throw new Error('no blob URLs here');
    });
    const fallback = vi.fn();

    showPdfInTab(tab, new Blob(['%PDF']), fallback);

    expect(fallback).toHaveBeenCalled();
    expect(tab.close).toHaveBeenCalled();
  });

  it('closes the pending tab when the letter could not be fetched', () => {
    const tab = fakeTab();
    closePendingTab(tab);
    expect(tab.close).toHaveBeenCalled();
  });
});

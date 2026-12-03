import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Dialog, { DialogActions } from './index';

describe('Dialog', () => {
  it('draws nr-cbr\'s dialog: its own buttons bottom-right, no Carbon footer', () => {
    render(
      <Dialog open heading="Add monitoring item" onRequestClose={() => undefined} data-testid="d">
        <div className="scs-dialog__fields">
          <input id="first" aria-label="First" />
        </div>
        <DialogActions>
          <button type="button">Cancel</button>
          <button type="button">Add</button>
        </DialogActions>
      </Dialog>,
    );

    expect(screen.getByRole('heading', { name: 'Add monitoring item' })).toBeInTheDocument();
    const root = document.querySelector('.scs-dialog');
    expect(root).toHaveClass('scs-dialog--form');
    expect(root?.querySelector('.cds--modal-footer')).toBeNull();
    const actions = root?.querySelector('.scs-dialog__actions');
    expect([...(actions?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['Cancel', 'Add']);
  });

  it('is Carbon\'s small dialog for a confirm', () => {
    render(
      <Dialog open heading="Delete record" variant="confirm" onRequestClose={() => undefined}>
        <p className="scs-dialog__message">Are you sure you want to delete this record?</p>
      </Dialog>,
    );

    expect(document.querySelector('.scs-dialog')).toHaveClass('scs-dialog--confirm');
    expect(document.querySelector('.cds--modal-container')).toHaveClass('cds--modal-container--sm');
  });
});

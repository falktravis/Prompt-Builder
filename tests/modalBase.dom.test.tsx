/**
 * C7 — dialog semantics, focus trap, Escape, and outside-click behaviour.
 * C6 — the shared confirmation dialog that replaced window.confirm.
 */

import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ModalBase from '@/components/Modal/ModalBase';
import ConfirmModal from '@/components/Modal/ConfirmModal';

const Dialog: React.FC<{ onClose?: () => void }> = ({ onClose = () => {} }) => (
  <ModalBase isOpen onClose={onClose} title="Test dialog">
    <input aria-label="first" />
    <input aria-label="second" />
    <button>Submit</button>
  </ModalBase>
);

describe('ModalBase', () => {
  it('exposes dialog semantics labelled by its title', () => {
    render(<Dialog />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('Test dialog');
  });

  it('moves focus to the first control in the body, not the close button', async () => {
    render(<Dialog />);

    await waitFor(() => expect(screen.getByLabelText('first')).toHaveFocus());
  });

  it('cycles Tab within the dialog rather than escaping to the page', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button>outside</button>
        <Dialog />
      </>
    );

    await waitFor(() => expect(screen.getByLabelText('first')).toHaveFocus());

    await user.tab();
    expect(screen.getByLabelText('second')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
    await user.tab();
    // Wraps to the top of the dialog (the close button), never to "outside"
    expect(screen.getByRole('button', { name: 'Close modal' })).toHaveFocus();

    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveFocus();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('restores focus to the trigger when it closes', async () => {
    const user = userEvent.setup();

    const Host: React.FC = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <ModalBase isOpen={open} onClose={() => setOpen(false)} title="Test dialog">
            <button>inside</button>
          </ModalBase>
        </>
      );
    };

    render(<Host />);
    const trigger = screen.getByRole('button', { name: 'open' });
    await user.click(trigger);

    await waitFor(() => expect(screen.getByRole('button', { name: 'inside' })).toHaveFocus());

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('stays open for the click that opened it', async () => {
    const user = userEvent.setup();

    const Host: React.FC = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>open</button>
          <ModalBase isOpen={open} onClose={() => setOpen(false)} title="Test dialog">
            <p>body</p>
          </ModalBase>
        </>
      );
    };

    render(<Host />);
    await user.click(screen.getByRole('button', { name: 'open' }));

    // The opening click is still propagating towards document when the dialog
    // mounts; it must not be treated as an outside click
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('does not close when a selection starts inside and ends outside', async () => {
    const onClose = vi.fn();
    render(
      <div>
        <div data-testid="page">page</div>
        <Dialog onClose={onClose} />
      </div>
    );

    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });

    const inside = screen.getByRole('dialog');
    const outside = screen.getByTestId('page');

    // Press inside, release outside — the drag-select case that used to close
    // the dialog and throw the edit away
    act(() => {
      inside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on a click that both starts and ends outside', async () => {
    const onClose = vi.fn();
    render(
      <div>
        <div data-testid="page">page</div>
        <Dialog onClose={onClose} />
      </div>
    );

    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });

    const outside = screen.getByTestId('page');
    act(() => {
      outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onClose).toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    render(<ModalBase isOpen={false} onClose={() => {}} title="Hidden"><p>body</p></ModalBase>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('ConfirmModal', () => {
  it('asks before confirming and reports each answer separately', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <ConfirmModal
        isOpen
        title="Delete component"
        message={<>Delete <strong>Tone of voice</strong>?</>}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Delete component');
    expect(screen.getByText('Tone of voice')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    rerender(
      <ConfirmModal
        isOpen
        title="Delete component"
        message="Delete?"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('honours a custom confirm label', () => {
    render(
      <ConfirmModal
        isOpen
        title="Discard"
        message="Discard changes?"
        confirmLabel="Discard"
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );

    expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
  });
});

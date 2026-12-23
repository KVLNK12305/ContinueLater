import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Menu } from '../src/components/Menu';
import { ToastProvider, useToast } from '../src/components/Toast';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const key = (el: Element, k: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  });

describe('Menu', () => {
  it('opens from the keyboard, moves with arrows, and Esc returns focus to the button', () => {
    const onDone = vi.fn();
    act(() =>
      root.render(
        <Menu
          label="Actions"
          items={[
            { key: 'a', label: 'Remind me', onSelect: vi.fn() },
            { key: 'b', label: 'Mark as done', onSelect: onDone },
            { key: 'c', label: 'Delete', danger: true, onSelect: vi.fn() }
          ]}
        />
      )
    );
    const button = container.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement;
    expect(button.getAttribute('aria-expanded')).toBe('false');

    button.focus();
    key(button, 'ArrowDown');
    const items = () => Array.from(container.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(items()[0]);

    key(items()[0], 'ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    key(items()[1], 'ArrowUp');
    key(items()[0], 'ArrowUp'); // wraps to the end
    expect(document.activeElement).toBe(items()[2]);

    key(items()[2], 'Escape');
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(button);

    act(() => button.click());
    act(() => items()[1].click());
    expect(onDone).toHaveBeenCalledOnce();
    expect(container.querySelector('[role="menu"]')).toBeNull();
  });
});

describe('Toast', () => {
  it('shows an undo action that runs once and then goes away on its own', () => {
    vi.useFakeTimers();
    const undo = vi.fn();
    let show: ReturnType<typeof useToast> = () => {};
    const Grab = () => {
      show = useToast();
      return null;
    };
    act(() => root.render(<ToastProvider><Grab /></ToastProvider>));

    act(() => show({ message: 'Deleted “Raft”', actionLabel: 'Undo', onAction: undo }));
    const action = container.querySelector('.toast-action') as HTMLButtonElement;
    expect(container.querySelector('.toast')?.textContent).toContain('Deleted');
    act(() => action.click());
    expect(undo).toHaveBeenCalledOnce();
    expect(container.querySelector('.toast')).toBeNull();

    act(() => show({ message: 'Marked as done' }));
    expect(container.querySelector('.toast')).not.toBeNull();
    act(() => vi.advanceTimersByTime(5100));
    expect(container.querySelector('.toast')).toBeNull();
    vi.useRealTimers();
  });
});

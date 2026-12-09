import {
  Component, ElementRef, computed, inject, input, output, signal, viewChild, viewChildren,
} from '@angular/core';

import { Icon } from '../icon/icon';

export interface SelectOption<T> {
  value: T;
  label: string;
}

let nextId = 0;

/**
 * A styled dropdown (the native <select> list can't be styled): a button that
 * opens a listbox. Keyboard: ↑ ↓ Home End move, Enter / Space choose, Esc or
 * Tab close, typing a letter jumps to the next option starting with it.
 */
@Component({
  selector: 'app-select-menu',
  imports: [Icon],
  host: {
    '(document:pointerdown)': 'onOutside($event)',
  },
  template: `
    <button #trigger type="button" class="sm-trigger" [id]="id + '-btn'"
            aria-haspopup="listbox" [attr.aria-expanded]="open()" [attr.aria-controls]="id + '-list'"
            [attr.aria-label]="label() + ': ' + current().label"
            (click)="toggle()" (keydown)="onTriggerKey($event)">
      <span class="sm-value">{{ current().label }}</span>
      <span class="sm-caret" [class.is-open]="open()"><app-icon name="chevron-right" [size]="14" /></span>
    </button>
    @if (open()) {
      <ul class="sm-list" role="listbox" [id]="id + '-list'" [attr.aria-label]="label()"
          [attr.aria-activedescendant]="id + '-opt-' + active()" tabindex="-1" #list
          (keydown)="onListKey($event)">
        @for (o of options(); track $index; let i = $index) {
          <li #item role="option" class="sm-option" [id]="id + '-opt-' + i"
              [class.is-active]="i === active()" [class.is-selected]="o.value === value()"
              [attr.aria-selected]="o.value === value()"
              (pointerenter)="active.set(i)" (click)="choose(i)">
            <span>{{ o.label }}</span>
            @if (o.value === value()) {
              <svg class="sm-check" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
            }
          </li>
        }
      </ul>
    }
  `,
  styleUrl: './select-menu.css',
})
export class SelectMenu<T> {
  options = input.required<SelectOption<T>[]>();
  value = input.required<T>();
  /** Accessible name, e.g. "Category". */
  label = input.required<string>();
  valueChange = output<T>();

  protected readonly id = `sm-${nextId++}`;
  protected open = signal(false);
  protected active = signal(0);
  protected current = computed(
    () => this.options().find(o => o.value === this.value()) ?? this.options()[0] ?? { value: null as T, label: '' },
  );

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private list = viewChild<ElementRef<HTMLElement>>('list');
  private items = viewChildren<ElementRef<HTMLElement>>('item');

  protected toggle(): void {
    if (this.open()) {
      this.close(true);
    } else {
      this.show();
    }
  }

  private show(): void {
    this.active.set(Math.max(0, this.options().findIndex(o => o.value === this.value())));
    this.open.set(true);
    // Focus the list once it is rendered, so the keys work there.
    setTimeout(() => {
      this.list()?.nativeElement.focus({ preventScroll: true });
      this.scrollActive();
    });
  }

  private close(refocus: boolean): void {
    this.open.set(false);
    if (refocus) {
      this.trigger().nativeElement.focus();
    }
  }

  protected choose(i: number): void {
    const option = this.options()[i];
    if (option) {
      this.valueChange.emit(option.value);
    }
    this.close(true);
  }

  protected onTriggerKey(e: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      this.show();
    }
  }

  protected onListKey(e: KeyboardEvent): void {
    const n = this.options().length;
    const move = (i: number) => {
      e.preventDefault();
      this.active.set(Math.max(0, Math.min(n - 1, i)));
      this.scrollActive();
    };
    switch (e.key) {
      case 'ArrowDown': return move(this.active() + 1);
      case 'ArrowUp': return move(this.active() - 1);
      case 'Home': return move(0);
      case 'End': return move(n - 1);
      case 'Enter':
      case ' ':
        e.preventDefault();
        return this.choose(this.active());
      case 'Escape':
        e.preventDefault();
        return this.close(true);
      case 'Tab':
        return this.close(false);
    }
    // Type-ahead: next option starting with that letter.
    if (e.key.length === 1 && /\S/.test(e.key)) {
      const key = e.key.toLowerCase();
      const opts = this.options();
      for (let k = 1; k <= n; k++) {
        const i = (this.active() + k) % n;
        if (opts[i].label.toLowerCase().startsWith(key)) {
          return move(i);
        }
      }
    }
  }

  protected onOutside(e: PointerEvent): void {
    if (this.open() && !this.host.nativeElement.contains(e.target as Node)) {
      this.close(false);
    }
  }

  private scrollActive(): void {
    this.items()[this.active()]?.nativeElement.scrollIntoView({ block: 'nearest' });
  }
}

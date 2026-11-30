import { Component, input, output } from '@angular/core';

// Consistent error message with an optional "Try again" button.
//   <app-error-state [message]="error()" (retry)="load()" />
// Leave out (retry) to hide the button. Extra links can go inside the tag.
@Component({
  selector: 'app-error-state',
  template: `
    <div class="alert alert-danger d-flex flex-column flex-sm-row align-items-sm-center gap-2" role="alert">
      <div class="flex-grow-1">
        <strong class="d-block">{{ title() }}</strong>
        {{ message() }}
      </div>
      <div class="d-flex flex-wrap gap-2">
        <ng-content />
        @if (retryable()) {
          <button type="button" class="btn btn-sm btn-outline-danger" (click)="retry.emit()">
            Try again
          </button>
        }
      </div>
    </div>
  `,
})
export class ErrorState {
  title = input('Something went wrong');
  message = input.required<string>();
  retryable = input(true);
  retry = output<void>();
}

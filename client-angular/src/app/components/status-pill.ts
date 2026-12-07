import { Component, input } from '@angular/core';

@Component({
  selector: 'app-status-pill',
  template: `<span class="pill"><span class="dot st-{{ status() }}" aria-hidden="true"></span>{{ status() }}</span>`,
})
export class StatusPill {
  status = input.required<string>();
}

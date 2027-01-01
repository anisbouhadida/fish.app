import { Component, input } from '@angular/core';

@Component({
  selector: 'app-silk-state',
  templateUrl: './silk-state.html',
  styleUrl: './silk-state.scss',
  host: { 'data-state': 'empty' },
})
export class SilkState {
  readonly heading = input('');
}

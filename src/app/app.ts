import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly routeReady = inject(Router).lastSuccessfulNavigation;
  private readonly document = inject(DOCUMENT);

  protected skipToContent(event: MouseEvent) {
    event.preventDefault();
    this.document.getElementById('main-content')?.focus();
  }
}

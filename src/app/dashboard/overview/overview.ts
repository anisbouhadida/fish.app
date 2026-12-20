import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { Auth } from '../../auth/auth';

@Component({
  imports: [RouterLink, MatButtonModule],
  selector: 'app-overview',
  templateUrl: './overview.html',
})
export class Overview {
  protected readonly auth = inject(Auth);
}

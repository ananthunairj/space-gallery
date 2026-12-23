import { Routes } from '@angular/router';
import { EpicImageComponent } from './modules/epic-image/components/epic-image.component';

export const routes: Routes = [
  { path: 'epic-image', component: EpicImageComponent },
  { path: '', pathMatch: 'full', redirectTo: '' }
];

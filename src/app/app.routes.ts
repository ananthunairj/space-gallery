import { Routes } from '@angular/router';
import { GlobePageComponent } from './modules/globe/pages/globe-page.component';

export const routes: Routes = [
  { path: '', component: GlobePageComponent },
  {
    path: 'isro-hangar',
    loadComponent: () =>
      import('./modules/isro-hangar/pages/isro-hangar.component').then(
        (m) => m.IsroHangarComponent
      ),
  },
  {
    path: 'cosmos',
    loadComponent: () =>
      import('./modules/cosmos/pages/cosmos-feed.component').then(
        (m) => m.CosmosFeedComponent
      ),
  },
  {
    path: 'epic-image',
    loadComponent: () =>
      import('./modules/epic-image/pages/epic-image.component').then(
        (m) => m.EpicImageComponent
      ),
  },
  {
    path: 'launch-stimulation',
    loadComponent: () =>
      import('./modules/launch-simulation/pages/launch-simulation.component').then(
        (m) => m.LaunchSimulationComponent
      ),
  },
  {
    path: 'personal-archive',
    loadComponent: () =>
      import('./modules/personal-archive/pages/personal-archive.component').then(
        (m) => m.PersonalArchiveComponent
      ),
  },
  { path: '**', redirectTo: '' },
];

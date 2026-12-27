import { ApplicationConfig, Injectable } from '@angular/core';
import { PreloadingStrategy, Route, provideRouter, withPreloading } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { Observable, of, timer, switchMap } from 'rxjs';
import { routes } from './app.routes';
import { provideClientHydration } from '@angular/platform-browser';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';

interface NetworkInfo {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

@Injectable({ providedIn: 'root' })
export class DelayedPreloadStrategy implements PreloadingStrategy {
  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (typeof window === 'undefined') {
      return of(null);
    }

    const conn = (navigator as Navigator & { connection?: NetworkInfo }).connection;
    if (
      conn &&
      (conn.saveData ||
        conn.effectiveType === 'slow-2g' ||
        conn.effectiveType === '2g' ||
        conn.effectiveType === '3g' ||
        (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.5))
    ) {
      return of(null);
    }

    return timer(5000).pipe(switchMap(() => load()));
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withPreloading(DelayedPreloadStrategy)),
    provideClientHydration(),
    provideHttpClient(withFetch(), withInterceptors([AuthInterceptor])),
  ],
};

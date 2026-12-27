import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, map, Observable, of, shareReplay, timeout } from 'rxjs';
import { CURATED_SATELLITES } from '../data/curated-satellites.data';
import { SatelliteCatalogEntry } from '../models/satellite.model';

interface WhereTheIssTleResponse {
  line1?: string;
  line2?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SatelliteTrackerService {
  private readonly liveIssTleUrl = 'https://api.wheretheiss.at/v1/satellites/25544/tles';
  private issTleCache$?: Observable<{ line1: string; line2: string } | null>;

  constructor(private _http: HttpClient) {}

  getSatelliteCatalog(): SatelliteCatalogEntry[] {
    return CURATED_SATELLITES;
  }

  getSatelliteCount(): number {
    return CURATED_SATELLITES.length;
  }

  getCuratedTleByNorad(noradId: string): { tle1: string; tle2: string } | null {
    const entry = CURATED_SATELLITES.find((s) => s.noradId === noradId);
    return entry ? { tle1: entry.tle1, tle2: entry.tle2 } : null;
  }

  refreshLiveIssTle(): Observable<{ line1: string; line2: string } | null> {
    if (!this.issTleCache$) {
      this.issTleCache$ = this._http.get<WhereTheIssTleResponse>(this.liveIssTleUrl).pipe(
        timeout(4000),
        map((res) => (res.line1 && res.line2 ? { line1: res.line1, line2: res.line2 } : null)),
        catchError(() => of(null)),
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.issTleCache$;
  }
}

import { Inject, Injectable, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { catchError, interval, Observable, of, Subscription, tap, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  LaunchVehicleConfig,
  SimulationStreamEvent,
  StimulationPacket,
} from '../models/launch-simulation.model';

const FALLBACK_VEHICLES: LaunchVehicleConfig[] = [
  {
    id: 'gslv-mk3',
    name: 'GSLV Mk III (LVM3)',
    agency: 'ISRO',
    targetOrbit: 'GTO / Lunar',
    stages: [
      { stage: 'booster', thrustN: 10300000, ispS: 274, dryMassKg: 124000, fuelMassKg: 410000, burnTimeS: 133, diameterM: 5 },
      { stage: 'propellant', thrustN: 1588000, ispS: 281, dryMassKg: 9000, fuelMassKg: 116000, burnTimeS: 203, diameterM: 4 },
      { stage: 'cryogenic', thrustN: 186360, ispS: 434, dryMassKg: 5000, fuelMassKg: 28000, burnTimeS: 637, diameterM: 4 },
    ],
  },
  {
    id: 'gslv-mk2',
    name: 'GSLV Mk II',
    agency: 'ISRO',
    targetOrbit: 'GTO / LEO',
    stages: [
      { stage: 'booster', thrustN: 7886900, ispS: 250, dryMassKg: 50300, fuelMassKg: 309000, burnTimeS: 100, diameterM: 2.8 },
      { stage: 'propellant', thrustN: 846800, ispS: 295, dryMassKg: 5500, fuelMassKg: 39500, burnTimeS: 139, diameterM: 2.8 },
      { stage: 'cryogenic', thrustN: 75000, ispS: 454, dryMassKg: 2100, fuelMassKg: 14900, burnTimeS: 720, diameterM: 2.8 },
    ],
  },
  {
    id: 'pslv-xl',
    name: 'PSLV-XL',
    agency: 'ISRO',
    targetOrbit: 'SSO / LEO',
    stages: [
      { stage: 'booster', thrustN: 9114000, ispS: 262, dryMassKg: 40800, fuelMassKg: 211000, burnTimeS: 105, diameterM: 2.8 },
      { stage: 'propellant', thrustN: 799000, ispS: 293, dryMassKg: 5300, fuelMassKg: 41500, burnTimeS: 150, diameterM: 2.8 },
      { stage: 'cryogenic', thrustN: 240000, ispS: 295, dryMassKg: 1100, fuelMassKg: 7600, burnTimeS: 83, diameterM: 2 },
      { stage: 'upper', thrustN: 14700, ispS: 308, dryMassKg: 873, fuelMassKg: 2500, burnTimeS: 525, diameterM: 1.3 },
    ],
  },
  {
    id: 'falcon-9',
    name: 'Falcon 9 Block 5',
    agency: 'SpaceX',
    targetOrbit: 'LEO / GTO',
    stages: [
      { stage: 'booster', thrustN: 7607000, ispS: 283, dryMassKg: 25600, fuelMassKg: 395700, burnTimeS: 162, diameterM: 3.66 },
      { stage: 'propellant', thrustN: 981000, ispS: 348, dryMassKg: 4500, fuelMassKg: 92670, burnTimeS: 397, diameterM: 3.66 },
    ],
  },
  {
    id: 'saturn-v',
    name: 'Saturn V',
    agency: 'NASA',
    targetOrbit: 'TLI / LEO',
    stages: [
      { stage: 'booster', thrustN: 34020000, ispS: 263, dryMassKg: 130000, fuelMassKg: 2150000, burnTimeS: 168, diameterM: 10.1 },
      { stage: 'propellant', thrustN: 5141000, ispS: 421, dryMassKg: 40100, fuelMassKg: 456100, burnTimeS: 360, diameterM: 10.1 },
      { stage: 'cryogenic', thrustN: 1033100, ispS: 421, dryMassKg: 13500, fuelMassKg: 109500, burnTimeS: 500, diameterM: 6.6 },
    ],
  },
  {
    id: 'ariane-5',
    name: 'Ariane 5 ECA',
    agency: 'ESA / Arianespace',
    targetOrbit: 'GTO',
    stages: [
      { stage: 'booster', thrustN: 14160000, ispS: 275, dryMassKg: 66000, fuelMassKg: 480000, burnTimeS: 140, diameterM: 5.4 },
      { stage: 'propellant', thrustN: 1390000, ispS: 432, dryMassKg: 14700, fuelMassKg: 170000, burnTimeS: 540, diameterM: 5.4 },
      { stage: 'cryogenic', thrustN: 64800, ispS: 444.6, dryMassKg: 4540, fuelMassKg: 14900, burnTimeS: 945, diameterM: 5.4 },
    ],
  },
];

@Injectable({
  providedIn: 'root',
})
export class LaunchSimulationService implements OnDestroy {
  readonly serviceOnline = signal<boolean | null>(null);
  private warmedUp = false;
  private keepAliveSub?: Subscription;
  private healthProbeSub?: Subscription;
  private recoveryTimer?: ReturnType<typeof setTimeout>;
  private recoveryAttempts = 0;
  private readonly maxRecoveryAttempts = 3;
  private readonly recoveryDelayMs = 15 * 1000;
  private readonly keepAliveIntervalMs = 13 * 60 * 1000;

  constructor(
    private http: HttpClient,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  ngOnDestroy(): void {
    this.keepAliveSub?.unsubscribe();
    this.healthProbeSub?.unsubscribe();
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = undefined;
    }
  }

  warmUp(): void {
    if (!isPlatformBrowser(this.platformId) || this.warmedUp) {
      return;
    }
    this.warmedUp = true;

    this.pingHealth();
    this.keepAliveSub = interval(this.keepAliveIntervalMs).subscribe(() => {
      this.pingHealth();
    });
  }

  private pingHealth(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.healthProbeSub?.unsubscribe();
    if (this.recoveryTimer) {
      clearTimeout(this.recoveryTimer);
      this.recoveryTimer = undefined;
    }

    if (this.serviceOnline() === false) {
      this.serviceOnline.set(null);
    }

    this.healthProbeSub = this.http
      .get(`${environment.api.goServiceHttpUrl}/health`)
      .pipe(
        timeout(65000),
        tap(() => {
          this.recoveryAttempts = 0;
          this.serviceOnline.set(true);
        }),
        catchError(() => {
          this.serviceOnline.set(false);
          this.scheduleRecoveryPing();
          return of(null);
        })
      )
      .subscribe();
  }

  private scheduleRecoveryPing(): void {
    if (this.recoveryAttempts >= this.maxRecoveryAttempts || this.recoveryTimer) {
      return;
    }
    this.recoveryAttempts++;
    this.recoveryTimer = setTimeout(() => {
      this.recoveryTimer = undefined;
      if (this.serviceOnline() !== true && !document.hidden) {
        this.pingHealth();
      }
    }, this.recoveryDelayMs);
  }

  fetchVehicles(): Observable<LaunchVehicleConfig[]> {
    if (!isPlatformBrowser(this.platformId)) {
      return of(FALLBACK_VEHICLES);
    }

    if (this.serviceOnline() === false) {
      this.serviceOnline.set(null);
    }

    return this.http
      .get<LaunchVehicleConfig[]>(`${environment.api.goServiceHttpUrl}/vehicles`)
      .pipe(
        timeout(65000),
        tap(() => {
          this.recoveryAttempts = 0;
          this.serviceOnline.set(true);
        }),
        catchError(() => {
          this.serviceOnline.set(false);
          return of(FALLBACK_VEHICLES);
        })
      );
  }

  runSimulation(vehicleId: string): Observable<SimulationStreamEvent> {
    return new Observable<SimulationStreamEvent>((subscriber) => {
      if (!isPlatformBrowser(this.platformId)) {
        subscriber.complete();
        return;
      }

      const wsUrl = `${environment.api.goServiceWsUrl}?vehicle=${encodeURIComponent(vehicleId)}`;
      const socket = new WebSocket(wsUrl);
      socket.binaryType = 'arraybuffer';
      const decoder = new TextDecoder();
      let completedCleanly = false;

      socket.onopen = () => {
        this.serviceOnline.set(true);
      };

      socket.onmessage = (event: MessageEvent) => {
        try {
          const raw =
            event.data instanceof ArrayBuffer
              ? decoder.decode(event.data)
              : String(event.data);
          const packet: StimulationPacket = JSON.parse(raw);

          if (packet.Flag) {
            subscriber.next({
              type: 'packet',
              packet: packet.Data,
              count: packet.Count,
            });
          } else {
            completedCleanly = true;
            try {
              socket.send('ACK');
            } catch {
              // Ignore if socket already closing
            }
            subscriber.next({ type: 'complete' });
            subscriber.complete();
            socket.close();
          }
        } catch (err) {
          subscriber.error(err);
        }
      };

      socket.onerror = () => {
        this.serviceOnline.set(false);
        if (!completedCleanly) {
          subscriber.error(
            new Error(
              'The launch simulation engine is currently unavailable or waking up. Please try again in a few moments.'
            )
          );
        }
      };

      socket.onclose = () => {
        if (!completedCleanly && !subscriber.closed) {
          subscriber.complete();
        }
      };

      return () => {
        if (
          socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING
        ) {
          socket.close();
        }
      };
    });
  }
}

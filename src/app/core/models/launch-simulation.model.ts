export interface StageSummary {
  stage: string;
  thrustN: number;
  ispS: number;
  dryMassKg: number;
  fuelMassKg: number;
  burnTimeS: number;
  diameterM: number;
}

export interface LaunchVehicleConfig {
  id: string;
  name: string;
  agency: string;
  targetOrbit: string;
  stages: StageSummary[];
}

export interface RocketPositionResult {
  VelocityX: number;
  VelocityY: number;
  AccelerationX: number;
  AccelerationY: number;
  PositionX: number;
  PositionY: number;
  Angle: number;
  Velocity: number;
  Acceleration: number;
  Time: number;
  Stage?: number;
}

export interface StimulationPacket {
  Data: RocketPositionResult;
  Count: number;
  Flag: boolean;
}

export interface SimulationStreamEvent {
  type: 'packet' | 'complete';
  packet?: RocketPositionResult;
  count?: number;
}

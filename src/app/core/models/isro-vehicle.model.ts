export type IsroVehicleKind = 'gslv-mk2' | 'cartosat-3' | 'eos-06' | 'astrosat' | 'gsat-30';

export interface IsroPartSpecItem {
  label: string;
  value: string;
}

export interface IsroVehiclePartSpec {
  partNumber: 1 | 2 | 3;
  name: string;
  shortLabel: string;
  role: string;
  accentHex: string;
  allocationPct: number;
  allocationLabel: string;
  description: string;
  specs: IsroPartSpecItem[];
}

export interface IsroVehicleSpec {
  id: IsroVehicleKind;
  name: string;
  designationCode: string;
  category: 'Launch Vehicle' | 'ISRO Satellite';
  noradId?: string;
  subtitle: string;
  thumbnailImageUrl?: string;
  referenceImageUrl: string;
  referenceCaption: string;
  summarySpecs: IsroPartSpecItem[];
  parts: [IsroVehiclePartSpec, IsroVehiclePartSpec, IsroVehiclePartSpec];
}

export interface IsroLaunchRecord {
  id: string;
  name: string;
  netDate: string;
  status: string;
  rocketName: string;
  padName: string;
}

import fs from 'node:fs';
import path from 'node:path';

const envDir = path.resolve('src/app/environments');
fs.mkdirSync(envDir, { recursive: true });

const nasaApiToken = process.env.NASA_API_TOKEN || '';
const mapBoxToken = process.env.MAP_BOX || '';
const goServiceHttpUrl = process.env.GO_SERVICE_HTTP_URL || 'http://localhost:8080';
const goServiceWsUrl = process.env.GO_SERVICE_WS_URL || 'ws://localhost:8080/orbitalStream';
const cdnBaseUrl = process.env.CDN_BASE_URL || '';

const hasEnvVars = Boolean(
  process.env.NASA_API_TOKEN ||
    process.env.MAP_BOX ||
    process.env.GO_SERVICE_HTTP_URL ||
    process.env.GO_SERVICE_WS_URL ||
    process.env.CDN_BASE_URL
);

const buildFileContent = (production) => `export const environment = {
  production: ${production},
  api: {
    nasaEpicApiUrl: 'https://epic.gsfc.nasa.gov/api/enhanced/date',
    nasaEpicImageArchive: 'https://epic.gsfc.nasa.gov/archive/natural',
    goServiceHttpUrl: '${goServiceHttpUrl}',
    goServiceWsUrl: '${goServiceWsUrl}',
    cdnBaseUrl: '${cdnBaseUrl}',
  },
  tokens: {
    nasaApiToken: '${nasaApiToken}',
    mapBox: '${mapBoxToken}',
  },
};
`;

const devPath = path.join(envDir, 'environment.ts');
const prodPath = path.join(envDir, 'environment.prod.ts');

if (!fs.existsSync(devPath) || hasEnvVars) {
  fs.writeFileSync(devPath, buildFileContent(false), 'utf8');
}

if (!fs.existsSync(prodPath) || hasEnvVars) {
  fs.writeFileSync(prodPath, buildFileContent(true), 'utf8');
}

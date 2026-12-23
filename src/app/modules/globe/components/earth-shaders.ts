export const EARTH_DAY_NIGHT_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const EARTH_DAY_NIGHT_FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uSpecularMap;
  uniform sampler2D uNormalMap;
  uniform vec3 uSunDirection;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vPosWorld);

    vec3 dayColor = texture2D(uDayMap, vUv).rgb;
    vec3 nightLights = texture2D(uNightMap, vUv).rgb;
    float oceanMask = texture2D(uSpecularMap, vUv).r;
    vec3 nMap = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;

    float relief = 1.0 + (nMap.x + nMap.y) * 0.14 * (1.0 - oceanMask);
    float sunDot = dot(N, L);

    float dayFactor = smoothstep(-0.08, 0.18, sunDot);
    float nightFactor = smoothstep(0.06, -0.18, sunDot);
    float twilightBand = exp(-pow(sunDot * 9.5, 2.0));

    float diffuse = max(sunDot, 0.0) * 1.15 + 0.06;
    vec3 litDay = dayColor * relief * diffuse;

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 34.0) * oceanMask * smoothstep(0.0, 0.25, sunDot);
    litDay += vec3(0.95, 0.97, 1.0) * spec * 0.48;

    vec3 darkEarth = dayColor * 0.055 + vec3(0.008, 0.012, 0.022);
    vec3 cityGlow = nightLights * nightFactor * 1.95;
    vec3 twilightTint = vec3(0.96, 0.52, 0.22) * twilightBand * 0.18;

    vec3 finalColor = mix(darkEarth, litDay, dayFactor) + cityGlow + twilightTint;
    gl_FragColor = vec4(finalColor, 1.0);
  }
`;

export const ATMOSPHERE_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vNormalWorld;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ATMOSPHERE_FRAGMENT_SHADER = `
  uniform vec3 uSunDirection;
  varying vec3 vNormal;
  varying vec3 vNormalWorld;
  void main() {
    float rim = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
    float daySide = smoothstep(-0.3, 0.5, dot(normalize(vNormalWorld), normalize(uSunDirection)));
    vec3 glowColor = mix(vec3(0.18, 0.25, 0.42), vec3(0.38, 0.72, 1.0), daySide);
    gl_FragColor = vec4(glowColor, 1.0) * rim * (0.35 + 0.65 * daySide);
  }
`;

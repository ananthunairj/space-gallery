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

    // Real spherical tangent-space normal perturbation for crisp 3D terrain relief
    vec3 rawT = cross(vec3(0.0, 1.0, 0.0), N);
    vec3 T = length(rawT) > 0.0005 ? normalize(rawT) : vec3(1.0, 0.0, 0.0);
    vec3 B = normalize(cross(N, T));
    vec3 nPerturbed = normalize(N + (T * nMap.x + B * nMap.y) * (1.0 - oceanMask) * 0.85);

    float sunDot = dot(N, L);
    float terrainDot = dot(nPerturbed, L);

    float dayFactor = smoothstep(-0.08, 0.18, sunDot);
    float nightFactor = smoothstep(0.06, -0.18, sunDot);
    float twilightBand = exp(-pow(sunDot * 9.5, 2.0));

    float diffuse = max(terrainDot, 0.0) * 1.15 + 0.015;
    vec3 litDay = dayColor * diffuse;

    // Ocean sun-glint specular reflection
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * oceanMask * smoothstep(0.0, 0.25, sunDot);
    litDay += vec3(0.95, 0.97, 1.0) * spec * 0.42;

    // Subtle aerial horizon scattering when viewed at grazing angles (linear RGB)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    litDay = mix(litDay, vec3(0.16, 0.42, 0.94), fresnel * 0.24 * dayFactor);

    vec3 darkEarth = dayColor * 0.014 + vec3(0.0014, 0.0024, 0.0055);
    vec3 cityGlow = nightLights * nightFactor * 1.85;
    vec3 twilightTint = vec3(0.85, 0.22, 0.04) * twilightBand * 0.14;

    vec3 finalColor = mix(darkEarth, litDay, dayFactor) + cityGlow + twilightTint;
    gl_FragColor = vec4(finalColor, 1.0);
    #include <colorspace_fragment>
  }
`;

export const EARTH_TILE_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    // modelViewMatrix is pre-multiplied in Float64 on CPU by Three.js for jitter-free origin-relative tiles
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const EARTH_TILE_FRAGMENT_SHADER = `
  uniform sampler2D uTileMap;
  uniform sampler2D uNormalMap;
  uniform vec3 uSunDirection;
  uniform float uOpacity;
  uniform float uMapClarity;
  uniform float uTerrainStrength;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  const float INV_TWO_PI = 0.15915494309189535;
  const float INV_PI = 0.3183098861837907;

  void main() {
    vec3 tileRgb = texture2D(uTileMap, vUv).rgb;
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDirection);
    vec3 V = normalize(cameraPosition - vPosWorld);

    // Sample Earth's global terrain normal map using exact inverse equirectangular mapping
    float lonRad = (abs(N.x) + abs(N.z)) > 0.00001 ? atan(-N.z, N.x) : 0.0;
    float latRad = asin(clamp(N.y, -1.0, 1.0));
    vec2 earthUv = vec2(lonRad * INV_TWO_PI + 0.5, latRad * INV_PI + 0.5);
    vec3 nMap = texture2D(uNormalMap, earthUv).xyz * 2.0 - 1.0;

    vec3 rawT = cross(vec3(0.0, 1.0, 0.0), N);
    vec3 T = length(rawT) > 0.0005 ? normalize(rawT) : vec3(1.0, 0.0, 0.0);
    vec3 B = normalize(cross(N, T));
    vec3 nTerrain = normalize(N + (T * nMap.x + B * nMap.y) * uTerrainStrength);

    float sunDot = dot(N, L);
    float terrainDot = dot(nTerrain, L);

    // Blend smoothly from orbital solar lighting into bright, high-clarity map illumination on zoom
    float dayFactor = smoothstep(-0.08, 0.22, sunDot);
    float orbitalDiffuse = max(terrainDot, 0.0) * 1.12 + 0.04;
    float relief = 1.0 + clamp((nMap.x * L.x + nMap.y * L.y) * uTerrainStrength * 0.48, -0.18, 0.22);
    float diffuse = mix(orbitalDiffuse, relief, smoothstep(0.0, 0.45, uMapClarity));

    vec3 litTile = tileRgb * diffuse;

    // Horizon aerial scatter fades completely away as user zooms into detailed map imagery
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.1);
    float orbitOnly = 1.0 - smoothstep(0.12, 0.68, uMapClarity);
    litTile = mix(litTile, vec3(0.16, 0.42, 0.94), fresnel * 0.16 * dayFactor * orbitOnly);

    // Keep zoomed tiles opaque across dusk boundaries so half-dark square cutouts never appear
    float visibility = mix(dayFactor, 1.0, smoothstep(0.08, 0.50, uMapClarity));
    float alpha = uOpacity * visibility;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(litTile, alpha);
    #include <colorspace_fragment>
  }
`;

export const EARTH_CLOUD_VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  void main() {
    vUv = uv;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const EARTH_CLOUD_FRAGMENT_SHADER = `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDirection;
  uniform float uOpacity;

  varying vec2 vUv;
  varying vec3 vNormalWorld;

  void main() {
    float cloudDensity = texture2D(uCloudMap, vUv).a;
    float sunDot = dot(normalize(vNormalWorld), normalize(uSunDirection));
    float dayLight = smoothstep(-0.20, 0.26, sunDot);
    float twilight = exp(-pow(sunDot * 8.5, 2.0));

    vec3 cloudColor = mix(vec3(0.05, 0.07, 0.13), vec3(0.96, 0.98, 1.0), dayLight)
      + vec3(0.86, 0.30, 0.08) * twilight * 0.14;
    float alpha = cloudDensity * uOpacity * (0.14 + 0.86 * dayLight);
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(cloudColor, alpha);
    #include <colorspace_fragment>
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

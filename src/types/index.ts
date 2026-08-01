export type BodyType = 'DEBRIS' | 'SATELLITE' | 'INACTIVE_SATELLITE';
export type ToolType =
  | 'FRAGMENT_COLLECTOR'
  | 'ROBOTIC_ARM'
  | 'MAGNETIC_SWEEP'
  | 'NET'
  | 'HARPOON'
  | 'CLEANUP_DRONE';
export type ToolStatus = 'AVAILABLE' | 'DEPLOYING' | 'COOLDOWN' | 'USED';
export type MissionStatus = 'ACTIVE' | 'SUCCESS' | 'FAILED';

export type EventKind =
  | 'COLLISION'
  | 'KESSLER'
  | 'TOOL_DEPLOYED'
  | 'TOOL_UNLOCKED'
  | 'TOOL_UPGRADED'
  | 'OBJECT_REMOVED'
  | 'MISSION_SUCCESS'
  | 'MISSION_FAILED'
  | 'MISSION_RESET'
  | 'SOLAR_STORM'
  | 'POWER_LOW'
  | 'NOTICE';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface SimBody {
  id: string;
  type: BodyType;
  label: string;
  pos: Vec3;
  vel: Vec3;
  prevPos: Vec3;
  mass: number;
  radius: number;
  dragBase: number;
  toolTarget: boolean;
  source: 'INIT' | 'TOOL' | 'FRAGMENT';
  /** Indestructible gameplay body (e.g. the cleanup station platform). */
  protected?: boolean;
  removed?: boolean;
  /** Index of this body inside the engine's flat render buffers. */
  renderSlot?: number;
}

export interface SimEvent {
  id: number;
  kind: EventKind;
  message: string;
  severity: 'info' | 'warning' | 'danger' | 'success';
  time: number;
  /** Optional payload, e.g. the ToolType that produced a TOOL_DEPLOYED event. */
  meta?: string;
}

export interface ToolState {
  id: string;
  type: ToolType;
  label: string;
  status: ToolStatus;
  cooldownLeft: number;
  cooldown: number;
  energy: number;
  energyMax: number;
  description: string;
  /** Score required before this tool can be used (0 = available from the start). */
  unlockAt: number;
  /** True once the score threshold has been crossed this mission (sticky). */
  unlocked: boolean;
  /** Current upgrade level (1..maxLevel). Higher = faster/bigger cleaning. */
  level: number;
  maxLevel: number;
  /** Score thresholds at which the tool levels up (already-capped at maxLevel). */
  upgradeAt: number[];
}

export interface BeamEntity {
  id: string;
  targetId: string;
  t: number;
  dur: number;
}

export interface ExplosionEntity {
  id: string;
  pos: Vec3;
  t: number;
  dur: number;
  size: number;
}

export interface PowerState {
  battery: number;
  batteryMax: number;
  chargeRate: number;
  panelAngle: number;
  panelNormal: Vec3;
  sunAngle: number;
  sunDir: Vec3;
}

export interface WeatherState {
  active: boolean;
  elapsed: number;
  dur: number;
  boostKm: number;
  mult: number;
  nextIn: number;
}

export interface SimulationStats {
  objectsInOrbit: number;
  debrisCount: number;
  activeSatellites: number;
  inactiveSatellites: number;
  collisions: number;
  removals: number;
  score: number;
  energyUsed: number;
  /** Successful tool captures (objects removed instantly). */
  captures: number;
  elapsed: number;
  deadline: number;
  kessler: boolean;
  battery: number;
  batteryMax: number;
  chargeRate: number;
  stormActive: boolean;
  stormTimeLeft: number;
  storms: number;
}

export interface MissionState {
  status: MissionStatus;
  initialDebris: number;
  debrisWin: number;
  debrisFail: number;
  deadline: number;
  elapsed: number;
  reason?: string;
}

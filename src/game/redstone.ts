import { BLOCK_ID, registry } from './registry';

export interface RedstoneWorldAccess {
  getBlock: (x: number, y: number, z: number) => number;
  setBlock: (x: number, y: number, z: number, id: number, syncNetwork?: boolean) => void;
  onExplode?: (x: number, y: number, z: number) => void;
  onSound?: (kind: 'click' | 'piston' | 'tnt' | 'note') => void;
  onDispense?: (x: number, y: number, z: number, isDispenser: boolean) => void;
}

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export class RedstoneEngine {
  private activeSources = new Set<string>();
  private powerMap = new Map<string, number>();
  private buttonTimers = new Map<string, number>();
  private lastPoweredActuators = new Set<string>();

  toggleLever(x: number, y: number, z: number, world: RedstoneWorldAccess): boolean {
    const key = posKey(x, y, z);
    const on = !this.activeSources.has(key);
    if (on) this.activeSources.add(key);
    else this.activeSources.delete(key);
    world.onSound?.('click');
    this.recomputeAround(x, y, z, world);
    return on;
  }

  pressButton(x: number, y: number, z: number, world: RedstoneWorldAccess) {
    const key = posKey(x, y, z);
    this.activeSources.add(key);
    this.buttonTimers.set(key, 1.2);
    world.onSound?.('click');
    this.recomputeAround(x, y, z, world);
  }

  pulseSource(x: number, y: number, z: number, world: RedstoneWorldAccess, duration = 0.5) {
    const key = posKey(x, y, z);
    if (this.activeSources.has(key)) return;
    this.activeSources.add(key);
    this.buttonTimers.set(key, duration);
    this.recomputeAround(x, y, z, world);
  }

  getPower(x: number, y: number, z: number): number {
    return this.powerMap.get(posKey(x, y, z)) ?? 0;
  }

  tick(dt: number, world: RedstoneWorldAccess) {
    for (const [key, t] of this.buttonTimers.entries()) {
      const next = t - dt;
      if (next <= 0) {
        this.buttonTimers.delete(key);
        this.activeSources.delete(key);
        const [x, y, z] = key.split(',').map(Number);
        this.recomputeAround(x, y, z, world);
      } else {
        this.buttonTimers.set(key, next);
      }
    }
  }

  recomputeAround(ox: number, oy: number, oz: number, world: RedstoneWorldAccess) {
    const visitedPower = new Map<string, number>();
    const queue: { x: number; y: number; z: number; p: number }[] = [];

    const radius = 16;
    for (let x = ox - radius; x <= ox + radius; x++) {
      for (let z = oz - radius; z <= oz + radius; z++) {
        for (let y = Math.max(1, oy - 6); y <= Math.min(94, oy + 6); y++) {
          const id = world.getBlock(x, y, z);
          const key = posKey(x, y, z);
          const isTorch = id === BLOCK_ID.REDSTONE_TORCH || id === BLOCK_ID.LEVER_ON;
          const isActiveSwitch =
            (id === BLOCK_ID.LEVER ||
              id === BLOCK_ID.BUTTON ||
              id === BLOCK_ID.PRESSURE_PLATE ||
              id === BLOCK_ID.DETECTOR_RAIL ||
              id === BLOCK_ID.TARGET_BLOCK) &&
            this.activeSources.has(key);
          if (isTorch || isActiveSwitch) {
            visitedPower.set(key, 15);
            queue.push({ x, y, z, p: 15 });
          } else {
            this.powerMap.delete(key);
          }
        }
      }
    }

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur.p <= 1) continue;
      for (const [dx, dy, dz] of DIRS) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nz = cur.z + dz;
        const nid = world.getBlock(nx, ny, nz);
        const nKey = posKey(nx, ny, nz);
        const isWire = nid === BLOCK_ID.REDSTONE_DUST;
        const isRepeater = nid === BLOCK_ID.REPEATER;
        const isComparator = nid === BLOCK_ID.COMPARATOR;
        const np = isRepeater ? 15 : isComparator ? cur.p : cur.p - 1;

        if ((isWire || isRepeater || isComparator) && np > (visitedPower.get(nKey) ?? 0)) {
          visitedPower.set(nKey, np);
          queue.push({ x: nx, y: ny, z: nz, p: np });
        } else if (nid !== BLOCK_ID.AIR && np > (visitedPower.get(nKey) ?? 0)) {
          visitedPower.set(nKey, Math.max(visitedPower.get(nKey) ?? 0, cur.p - 1));
        }
      }
    }

    for (let x = ox - radius; x <= ox + radius; x++) {
      for (let z = oz - radius; z <= oz + radius; z++) {
        for (let y = Math.max(1, oy - 6); y <= Math.min(94, oy + 6); y++) {
          const key = posKey(x, y, z);
          const p = visitedPower.get(key) ?? 0;
          if (p > 0) this.powerMap.set(key, p);

          const id = world.getBlock(x, y, z);
          const powered = p > 0;
          const wasPowered = this.lastPoweredActuators.has(key);

          if (id === BLOCK_ID.REDSTONE_LAMP && powered) {
            world.setBlock(x, y, z, BLOCK_ID.REDSTONE_LAMP_ON, true);
          } else if (id === BLOCK_ID.REDSTONE_LAMP_ON && !powered) {
            world.setBlock(x, y, z, BLOCK_ID.REDSTONE_LAMP, true);
          } else if (id === BLOCK_ID.TNT && powered) {
            world.setBlock(x, y, z, BLOCK_ID.AIR, true);
            world.onSound?.('tnt');
            world.onExplode?.(x, y, z);
          } else if ((id === BLOCK_ID.PISTON || id === BLOCK_ID.STICKY_PISTON) && powered && !wasPowered) {
            const above = world.getBlock(x, y + 1, z);
            const above2 = world.getBlock(x, y + 2, z);
            if (above !== BLOCK_ID.AIR && above !== BLOCK_ID.BEDROCK && above2 === BLOCK_ID.AIR) {
              world.setBlock(x, y + 2, z, above, true);
              world.setBlock(x, y + 1, z, BLOCK_ID.AIR, true);
              world.onSound?.('piston');
            }
          } else if (id === BLOCK_ID.NOTE_BLOCK && powered && !wasPowered) {
            world.onSound?.('note');
          } else if ((id === BLOCK_ID.DROPPER || id === BLOCK_ID.DISPENSER) && powered && !wasPowered) {
            world.onDispense?.(x, y, z, id === BLOCK_ID.DISPENSER);
          }

          if (powered) this.lastPoweredActuators.add(key);
          else this.lastPoweredActuators.delete(key);
        }
      }
    }
  }

  onBlockChanged(x: number, y: number, z: number, world: RedstoneWorldAccess) {
    const id = world.getBlock(x, y, z);
    const def = registry.getBlock(id);
    if (def.redstone || id === BLOCK_ID.AIR) {
      this.activeSources.delete(posKey(x, y, z));
      this.recomputeAround(x, y, z, world);
    }
  }
}

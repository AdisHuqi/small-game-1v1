import * as THREE from "three";

const MAX_HP = 150;
const ARENA_RADIUS_X = 34;
const ARENA_RADIUS_Z = 20;
const PLAYER_RADIUS = 0.55;
const PLAYER_HEIGHT = 1.9;
const EYE_HEIGHT = 1.65;
const CROUCH_EYE_HEIGHT = 1.0;
const CROUCH_HEIGHT_SCALE = 0.62;
const CROUCH_SPEED_MULTIPLIER = 0.52;
const AIR_CROUCH_CONTROL_MULTIPLIER = 1.08;
const CROUCH_JUMP_SPEED_BONUS = 0.7;
const CROUCH_JUMP_LAND_TOLERANCE = 0.82;
const CROUCH_STEP_TO_BIG_ASSIST = 0.45;
const GROUND_ACCELERATION = 68;
const AIR_ACCELERATION = 32;
const GROUND_FRICTION = 8.5;
const GROUND_STOP_SPEED = 4;
const MAX_BHOP_SPEED = 17;
const BOOST_TIME = 5;
const STEP_BOX_HEIGHT = 0.85;
const BIG_BOX_HEIGHT = 2.35;
const TRICKSHOT_RAMP_HEIGHT = BIG_BOX_HEIGHT;
const TRICKSHOT_RAMP_BOOST = 13.5;
const TRICKSHOT_RAMP_FORWARD_BOOST = 4.5;
const GRAVITY = 18;
const JUMP_SPEED = 8.0;
const LOW_GRAPHICS_MODE = true;
const RENDER_SCALE = 0.8;
const BIG_BOX_LAND_TOLERANCE = 0.45;
const STEP_TO_BIG_ASSIST = 0.85;
const BASE_MOUSE_SENSITIVITY = 0.0021;
const MAX_MOUSE_DELTA = 80;
const DEFAULT_CAMERA_FOV = 75;
const SNIPER_CAMERA_FOV = 32;
const COUNTDOWN_GATE_DEPTH = ARENA_RADIUS_Z * 2 + 2;
const MAX_STAMINA = 100;
const SPRINT_DRAIN_PER_SECOND = 34;
const SPRINT_REGEN_PER_SECOND = 22;
const SPRINT_MIN_RESTART = 10;
const SETTINGS_STORAGE_KEY = "ovalArenaFpsSettings";
const PROFILE_ID_STORAGE_KEY = "ovalArenaFpsProfileId";
const DEFAULT_DESKTOP_BACKEND_URL = "https://small-game-1v1.onrender.com";
const MULTIPLAYER_SYNC_INTERVAL = 0.035;
const REMOTE_INTERPOLATION_SPEED = 10;
const REMOTE_TELEPORT_DISTANCE = 14;
const REMOTE_EXTRAPOLATION_LIMIT = 0.18;
const SHERIFF_PULSE_TIME = 0.18;
const SHERIFF_DRAW_TIME = 0.34;
const SHERIFF_INSPECT_TIME = 0.46;

function cleanBackendUrl(value) {
  const url = String(value || "").trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(url) ? url : "";
}

function getBackendBaseUrl() {
  const params = new URLSearchParams(window.location.search);
  return cleanBackendUrl(window.electronGame?.backendUrl)
    || cleanBackendUrl(window.GAME_BACKEND_URL)
    || cleanBackendUrl(params.get("backend"))
    || (window.location.protocol === "file:" ? DEFAULT_DESKTOP_BACKEND_URL : "");
}

const BACKEND_BASE_URL = getBackendBaseUrl();

function apiUrl(path) {
  return `${BACKEND_BASE_URL}${path}`;
}

function multiplayerSocketUrl() {
  const baseUrl = BACKEND_BASE_URL || window.location.origin;
  const url = new URL(baseUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString().replace(/\/$/, "");
}

const defaultKeybinds = {
  forward: "KeyW",
  backward: "KeyS",
  left: "KeyA",
  right: "KeyD",
  jump: "Space",
  crouch: "ControlLeft",
  sprint: "ShiftLeft",
  reload: "KeyR",
  inventory: "KeyI",
  rifle: "Digit1",
  sniper: "Digit2",
  inspect: "KeyY",
  pause: "Escape"
};

const keybindLabels = {
  forward: "Move Forward",
  backward: "Move Back",
  left: "Move Left",
  right: "Move Right",
  jump: "Jump",
  crouch: "Crouch",
  sprint: "Sprint",
  reload: "Reload",
  inventory: "Inventory",
  rifle: "Sheriff",
  sniper: "Sniper",
  inspect: "Inspect",
  pause: "Pause"
};

// Sheriff/Deagle settings are grouped here so the weapon is easy to tune later.
const rifleConfig = {
  key: "rifle",
  name: "Sheriff",
  slot: "1",
  bulletSpeed: 115,
  bodyDamage: 55,
  legDamage: 35,
  headDamage: 150,
  headshotInstantKill: true,
  automatic: false,
  fireRate: 0.42,
  recoil: 0.055,
  spread: 0.001,
  movingSpread: 0.018,
  spraySpread: 0,
  sprayRecoil: 0,
  maxSprayPenalty: 0,
  sprayBuild: 0,
  sprayDecay: 3,
  stillFirstShotAccuracy: true,
  maxBulletDistance: 115,
  bulletLifetime: 1.15,
  magazineSize: 7,
  spareMagazines: 6,
  reloadTime: 1.25
};

const sniperConfig = {
  key: "sniper",
  name: "Sniper",
  slot: "2",
  bulletSpeed: 135,
  bodyDamage: 140,
  legDamage: 125,
  headDamage: 999,
  headshotInstantKill: true,
  automatic: false,
  fireRate: 1.05,
  recoil: 0.11,
  spread: 0.0015,
  scopedSpread: 0,
  maxBulletDistance: 160,
  bulletLifetime: 1.3,
  magazineSize: 5,
  spareMagazines: 4,
  reloadTime: 2.1
};

const weaponConfigs = {
  rifle: rifleConfig,
  sniper: sniperConfig
};

const npcRifleConfig = {
  key: "npc-rifle",
  name: "Sheriff",
  slot: "",
  bulletSpeed: 85,
  bodyDamage: 55,
  legDamage: 35,
  headDamage: 150,
  headshotInstantKill: false,
  automatic: false,
  fireRate: 0.8,
  recoil: 0,
  spread: 0.13,
  maxBulletDistance: 95,
  bulletLifetime: 1.35
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function pointInsideOval(x, z, margin = 0) {
  const rx = ARENA_RADIUS_X - margin;
  const rz = ARENA_RADIUS_Z - margin;
  return (x * x) / (rx * rx) + (z * z) / (rz * rz) <= 1;
}

function makeTextSprite(text, color = "#ffffff", size = 64) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = `800 ${size}px Arial`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
  ctx.strokeText(text, 128, 64);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 64);

  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.2, 1.1, 1);
  sprite.userData.life = 1;
  return sprite;
}

class Wall {
  constructor(scene, position, size, rotationY = 0, color = 0x96a5b7) {
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(size.x, size.y, size.z),
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.62,
        metalness: 0.03
      })
    );
    this.mesh.position.copy(position);
    this.mesh.rotation.y = rotationY;
    this.mesh.userData.size = size.clone();
    this.mesh.castShadow = !LOW_GRAPHICS_MODE;
    this.mesh.receiveShadow = !LOW_GRAPHICS_MODE;
    scene.add(this.mesh);
  }
}

class Box {
  constructor(scene, x, z, width, depth, height, type) {
    this.type = type;
    this.size = new THREE.Vector3(width, height, depth);
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({
        color: type === "small" ? 0xffcc4d : 0x4a7cff,
        roughness: 0.58,
        metalness: 0.04
      })
    );
    this.mesh.position.set(x, height / 2, z);
    this.mesh.castShadow = !LOW_GRAPHICS_MODE;
    this.mesh.receiveShadow = !LOW_GRAPHICS_MODE;
    scene.add(this.mesh);
  }

  containsTop(x, z, padding = 0.15) {
    return (
      Math.abs(x - this.mesh.position.x) <= this.size.x / 2 + padding &&
      Math.abs(z - this.mesh.position.z) <= this.size.z / 2 + padding
    );
  }

  containsFootprint(x, z, radius = 0) {
    return (
      Math.abs(x - this.mesh.position.x) <= this.size.x / 2 + radius &&
      Math.abs(z - this.mesh.position.z) <= this.size.z / 2 + radius
    );
  }

  blocksAt(nextX, nextZ, radius, player) {
    if (this.type === "small") return false;
    if (!this.containsFootprint(nextX, nextZ, radius)) return false;

    const isCurrentlyOnThisBox =
      player.groundY >= this.size.y - 0.05 &&
      this.containsFootprint(player.position.x, player.position.z, 0.06);

    if (isCurrentlyOnThisBox) return false;

    if (player.launchedFromRamp && player.verticalVelocity > 0) {
      return false;
    }

    const landTolerance = player.isCrouching ? CROUCH_JUMP_LAND_TOLERANCE : BIG_BOX_LAND_TOLERANCE;
    const highEnoughToLand = player.floorY >= this.size.y - landTolerance;
    const cameFromSmallStep = player.groundY >= STEP_BOX_HEIGHT - 0.1 && player.floorY >= STEP_BOX_HEIGHT - 0.05;
    const stepAssistHeight = player.isCrouching ? CROUCH_STEP_TO_BIG_ASSIST : STEP_BOX_HEIGHT - 0.12;
    const assistedFromStep = cameFromSmallStep && player.floorY >= stepAssistHeight;

    // Big boxes block side entry. You can only enter their footprint from a step
    // or when your feet are high enough to land on the top.
    return !highEnoughToLand && !assistedFromStep;
  }
}

class SpeedBoost {
  constructor(scene, x, z, rotationY) {
    this.active = true;
    this.mesh = new THREE.Group();
    this.mesh.position.set(x, 0.035, z);
    this.mesh.rotation.y = rotationY;

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.08, 2.0),
      new THREE.MeshStandardMaterial({
        color: 0x0e7d9c,
        emissive: 0x14badc,
        roughness: 0.45
      })
    );
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 1.6, 3),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x37e6ff
      })
    );
    arrow.rotation.x = Math.PI / 2;
    arrow.rotation.z = -Math.PI / 2;
    arrow.position.x = 0.8;

    this.mesh.add(base, arrow);
    scene.add(this.mesh);
  }

  touches(player) {
    const dx = player.position.x - this.mesh.position.x;
    const dz = player.position.z - this.mesh.position.z;
    return Math.hypot(dx, dz) < 2.4;
  }
}

class TrickshotRamp {
  constructor(scene, x, z, width, depth, direction) {
    this.width = width;
    this.depth = depth;
    this.direction = direction;
    this.position = new THREE.Vector3(x, 0, z);
    this.cooldowns = new WeakMap();

    const halfWidth = width / 2;
    const halfDepth = depth / 2;
    const lowZ = -direction * halfDepth;
    const highZ = direction * halfDepth;
    const vertices = new Float32Array([
      -halfWidth, 0, lowZ,
      halfWidth, 0, lowZ,
      -halfWidth, TRICKSHOT_RAMP_HEIGHT, highZ,
      halfWidth, TRICKSHOT_RAMP_HEIGHT, highZ,
      -halfWidth, 0, highZ,
      halfWidth, 0, highZ
    ]);
    const indices = [
      0, 1, 2, 1, 3, 2,
      4, 2, 5, 5, 2, 3,
      0, 2, 4,
      1, 5, 3,
      0, 4, 1, 1, 4, 5
    ];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        color: 0x3f72ff,
        emissive: 0x102b7a,
        roughness: 0.5,
        metalness: 0.03
      })
    );
    this.mesh.position.copy(this.position);
    this.mesh.castShadow = !LOW_GRAPHICS_MODE;
    this.mesh.receiveShadow = !LOW_GRAPHICS_MODE;
    scene.add(this.mesh);
  }

  touches(player) {
    return (
      Math.abs(player.position.x - this.position.x) <= this.width / 2 + PLAYER_RADIUS &&
      Math.abs(player.position.z - this.position.z) <= this.depth / 2 + PLAYER_RADIUS &&
      player.floorY <= TRICKSHOT_RAMP_HEIGHT + 0.35
    );
  }

  launch(player) {
    const now = performance.now();
    if (now - (this.cooldowns.get(player) || 0) < 450) return;
    this.cooldowns.set(player, now);
    player.verticalVelocity = Math.max(player.verticalVelocity, TRICKSHOT_RAMP_BOOST);
    player.velocity.z += this.direction * TRICKSHOT_RAMP_FORWARD_BOOST;
    player.grounded = false;
    player.launchedFromRamp = true;
  }
}

class HealItem {
  constructor(scene) {
    this.active = true;
    this.mesh = new THREE.Group();
    this.mesh.position.set(0, 0.45, 0);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0x49ff88,
        emissive: 0x187a36,
        roughness: 0.2
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.055, 8, 40),
      new THREE.MeshStandardMaterial({
        color: 0xcaffdd,
        emissive: 0x3cff86
      })
    );
    ring.rotation.x = Math.PI / 2;
    this.mesh.add(orb, ring);
    scene.add(this.mesh);
  }

  update(delta) {
    if (!this.active) return;
    this.mesh.rotation.y += delta * 1.8;
    this.mesh.children[0].position.y = Math.sin(performance.now() * 0.004) * 0.12;
  }

  touches(player) {
    if (!this.active) return false;
    return player.position.distanceTo(this.mesh.position) < 1.25;
  }

  pickUp() {
    this.active = false;
    this.mesh.visible = false;
  }
}

class Player {
  constructor(game, name, position, color, isHuman = false) {
    this.game = game;
    this.name = name;
    this.isHuman = isHuman;
    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.yaw = isHuman ? -Math.PI / 2 : Math.PI / 2;
    this.pitch = 0;
    this.hp = MAX_HP;
    this.alive = true;
    this.floorY = 0;
    this.groundY = 0;
    this.verticalVelocity = 0;
    this.grounded = true;
    this.baseSpeed = 7.2;
    this.boostTimer = 0;
    this.fireCooldown = 0;
    this.isMoving = false;
    this.isCrouching = false;
    this.sprayPenalty = 0;
    this.weaponConfig = rifleConfig;
    this.launchedFromRamp = false;
    this.fireRate = rifleConfig.fireRate;
    this.mesh = this.createBody(color);
    this.visualParts = {};
    this.healthBar = this.createHealthBar();
    this.nameplate = null;
    this.nameplateText = "";
    if (!isHuman) {
      this.mesh.add(this.healthBar);
      this.healthBar.position.set(0, PLAYER_HEIGHT + 0.5, 0);
      this.healthBar.visible = false;
      this.setNameplate(this.name);
    }
    this.hitMeshes = [];
    this.addHitZone("legs", new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(0.9, 0.9, 0.9));
    this.addHitZone("body", new THREE.Vector3(0, 1.2, 0), new THREE.Vector3(1.0, 1.05, 0.7));
    this.addHitZone("head", new THREE.Vector3(0, 1.95, 0), new THREE.Vector3(0.62, 0.62, 0.62));
    game.scene.add(this.mesh);
    this.updateMesh();
  }

  createBody(color) {
    const group = new THREE.Group();

    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.85, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x2f4357, roughness: 0.75 })
    );
    legs.userData.visual = true;
    legs.position.y = 0.42;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.05, 0.58),
      new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
    );
    body.userData.visual = true;
    body.position.y = 1.2;

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd0a0, roughness: 0.55 })
    );
    head.userData.visual = true;
    head.position.y = 1.93;

    const rifle = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.16, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x171717, roughness: 0.5 })
    );
    rifle.userData.visual = true;
    rifle.position.set(0, 1.22, -0.46);

    group.add(legs, body, head, rifle);
    group.userData.parts = { legs, body, head, rifle };
    group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = !LOW_GRAPHICS_MODE;
        child.receiveShadow = !LOW_GRAPHICS_MODE;
      }
    });
    return group;
  }

  createHealthBar() {
    const group = new THREE.Group();
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.72, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x36e66d, side: THREE.DoubleSide })
    );
    fill.position.z = 0.002;
    group.add(back, fill);
    group.userData.fill = fill;
    return group;
  }

  setNameplate(name) {
    if (this.isHuman) return;
    const nextName = String(name || "Player").slice(0, 16);
    if (this.nameplate && this.nameplateText === nextName) return;
    if (this.nameplate) {
      this.mesh.remove(this.nameplate);
      this.nameplate.material.map.dispose();
      this.nameplate.material.dispose();
    }
    this.nameplateText = nextName;
    this.nameplate = makeTextSprite(nextName, "#ffffff", 44);
    this.nameplate.scale.set(1.8, 0.9, 1);
    this.nameplate.position.set(0, PLAYER_HEIGHT + 0.9, 0);
    this.mesh.add(this.nameplate);
  }

  addHitZone(zone, center, scale) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(scale.x, scale.y, scale.z),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    mesh.position.copy(center);
    mesh.userData.player = this;
    mesh.userData.zone = zone;
    this.mesh.add(mesh);
    this.hitMeshes.push(mesh);
    this.game.hitMeshes.push(mesh);
  }

  get speed() {
    const crouchMultiplier = this.isCrouching && this.grounded ? CROUCH_SPEED_MULTIPLIER : 1;
    const airCrouchMultiplier = this.isCrouching && !this.grounded ? AIR_CROUCH_CONTROL_MULTIPLIER : 1;
    const sprintBoost = this.isHuman && this.game.isSprinting && !this.isCrouching ? 1.45 : 1;
    return this.baseSpeed * crouchMultiplier * airCrouchMultiplier * sprintBoost * (this.boostTimer > 0 ? 1.65 : 1);
  }

  getEyePosition() {
    const eyeHeight = this.isCrouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    return new THREE.Vector3(this.position.x, this.floorY + eyeHeight, this.position.z);
  }

  getAimDirection() {
    const direction = new THREE.Vector3(0, 0, -1);
    direction.applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
    return direction.normalize();
  }

  tryMove(move, delta) {
    if (!this.alive || move.lengthSq() === 0) return;
    const step = move.clone().multiplyScalar(this.speed * delta);
    this.moveAxis(step.x, 0);
    this.moveAxis(0, step.z);
  }

  jump() {
    if (!this.alive || !this.grounded) return;
    this.verticalVelocity = JUMP_SPEED + (this.isCrouching ? CROUCH_JUMP_SPEED_BONUS : 0);
    this.grounded = false;
  }

  moveAxis(dx, dz) {
    const nextX = this.position.x + dx;
    const nextZ = this.position.z + dz;
    if (!this.game.canPlayerOccupy(this, nextX, nextZ)) return false;
    this.position.x = nextX;
    this.position.z = nextZ;
    return true;
  }

  update(delta) {
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - delta);
    this.fireCooldown = Math.max(0, this.fireCooldown - delta);
    if (!this.game.mouseDown || this.weaponConfig.key !== "rifle") {
      this.sprayPenalty = Math.max(0, this.sprayPenalty - (this.weaponConfig.sprayDecay ?? 1.8) * delta);
    }
    this.updateVerticalMovement(delta);
    this.updateMesh();
  }

  updateVerticalMovement(delta) {
    this.groundY = this.game.findGroundY(this);
    this.game.pushOutOfInvalidBigBox(this);

    if (!this.grounded || this.floorY > this.groundY) {
      this.verticalVelocity -= GRAVITY * delta;
      this.floorY += this.verticalVelocity * delta;
    }

    if (this.floorY <= this.groundY) {
      this.floorY = this.groundY;
      this.verticalVelocity = 0;
      this.grounded = true;
      this.launchedFromRamp = false;
    } else {
      this.grounded = false;
    }
  }

  updateMesh() {
    this.mesh.visible = this.alive;
    this.mesh.position.set(this.position.x, this.floorY, this.position.z);
    this.mesh.rotation.y = this.yaw;
    this.updateCrouchPose();

    if (this.isHuman) {
      for (const child of this.mesh.children) {
        if (child.userData.visual || child === this.healthBar) child.visible = false;
      }
    }

    if (this.healthBar.parent) {
      const hpRatio = clamp(this.hp / MAX_HP, 0, 1);
      this.healthBar.userData.fill.scale.x = hpRatio;
      this.healthBar.userData.fill.position.x = -0.86 * (1 - hpRatio);
      this.healthBar.visible = !this.isHuman && this.alive;
      this.healthBar.lookAt(this.game.camera.position);
    }

    if (this.nameplate) {
      this.nameplate.visible = !this.isHuman && this.alive;
      this.nameplate.lookAt(this.game.camera.position);
    }
  }

  updateCrouchPose() {
    const crouch = this.isCrouching;
    const parts = this.mesh.userData.parts;
    if (parts) {
      parts.legs.scale.y = crouch ? CROUCH_HEIGHT_SCALE : 1;
      parts.legs.position.y = crouch ? 0.42 * CROUCH_HEIGHT_SCALE : 0.42;
      parts.body.scale.y = crouch ? CROUCH_HEIGHT_SCALE : 1;
      parts.body.position.y = crouch ? 0.82 : 1.2;
      parts.head.position.y = crouch ? 1.35 : 1.93;
      parts.rifle.position.y = crouch ? 0.92 : 1.22;
      parts.rifle.position.z = -0.46;
    }

    const zones = {
      legs: { y: crouch ? 0.3 : 0.45, scaleY: crouch ? 0.55 : 0.9 },
      body: { y: crouch ? 0.78 : 1.2, scaleY: crouch ? 0.7 : 1.05 },
      head: { y: crouch ? 1.35 : 1.95, scaleY: 0.62 }
    };
    for (const mesh of this.hitMeshes) {
      const zone = zones[mesh.userData.zone];
      if (!zone) continue;
      mesh.position.y = zone.y;
      mesh.scale.y = zone.scaleY / mesh.geometry.parameters.height;
    }
    if (this.healthBar?.parent) this.healthBar.position.y = crouch ? 1.95 : PLAYER_HEIGHT + 0.5;
    if (this.nameplate?.parent) this.nameplate.position.y = crouch ? 2.28 : PLAYER_HEIGHT + 0.9;
  }

  canShoot() {
    return this.alive && this.fireCooldown <= 0 && !this.game.gameOver;
  }

  shoot(direction) {
    if (!this.canShoot()) return;
    this.fireCooldown = this.fireRate;
    const spread = this.game.getWeaponSpread(this, this.weaponConfig);
    const shotDirection = this.game.applyWeaponSpread(direction, spread);
    const start = this.getEyePosition().add(shotDirection.clone().multiplyScalar(0.75));
    this.game.spawnBullet(this, start, shotDirection, this.weaponConfig);

    if (this.isHuman) {
      this.sprayPenalty = Math.min(this.weaponConfig.maxSprayPenalty ?? 1, this.sprayPenalty + (this.weaponConfig.sprayBuild ?? 0));
      this.game.kickWeapon(this.weaponConfig.key);
    }
  }

  takeDamage(amount, zone, source) {
    if (!this.alive) return;
    const instantHeadshot = zone === "head" && source?.weaponConfig?.headshotInstantKill !== false;
    const finalDamage = instantHeadshot ? this.hp : amount;
    this.hp = Math.max(0, this.hp - finalDamage);
    const color = zone === "head" ? "#ff3636" : zone === "legs" ? "#8fd5ff" : "#ffd166";
    const text = instantHeadshot ? "HEADSHOT" : `-${finalDamage}`;
    this.game.spawnDamageText(this.position.clone().add(new THREE.Vector3(0, 2.35, 0)), text, color);

    if (this.hp <= 0) {
      this.alive = false;
      if (this.game.trainingMode && this !== this.game.player) return;
      this.game.endGame(source === this.game.player ? "You won" : "You lost");
    }
  }

  healFull() {
    this.hp = MAX_HP;
  }
}

class NPC extends Player {
  constructor(game, position) {
    super(game, "NPC", position, 0xd95b55, false);
    this.baseSpeed = 4.6;
    this.weaponConfig = npcRifleConfig;
    this.fireRate = npcRifleConfig.fireRate;
    this.decisionTimer = 0;
    this.strafe = 1;
  }

  updateAI(delta) {
    if (!this.alive || this.game.countdownActive || this.game.paused || this.game.gameOver) return;
    const player = this.game.player;
    if (!player.alive) return;

    const toPlayer = player.position.clone().sub(this.position);
    const distance = Math.max(0.001, Math.hypot(toPlayer.x, toPlayer.z));
    this.yaw = Math.atan2(-toPlayer.x, -toPlayer.z);

    this.decisionTimer -= delta;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = 0.8 + Math.random() * 0.8;
      this.strafe = Math.random() > 0.5 ? 1 : -1;
    }

    const forward = new THREE.Vector3(toPlayer.x / distance, 0, toPlayer.z / distance);
    const side = new THREE.Vector3(-forward.z, 0, forward.x).multiplyScalar(this.strafe);
    const wanted = new THREE.Vector3();

    if (distance > 9) wanted.add(forward);
    if (distance < 5) wanted.sub(forward);
    wanted.add(side.multiplyScalar(0.55));

    if (wanted.lengthSq() > 0) this.tryMove(wanted.normalize(), delta);

    const eye = this.getEyePosition();
    const target = new THREE.Vector3(player.position.x, player.floorY + 1.08, player.position.z);
    const direction = target.sub(eye).normalize();
    const hasSight = this.game.hasLineOfSight(eye, direction, this.position.distanceTo(player.position), [this]);
    if (hasSight && distance < 24 && Math.random() < 0.72) {
      const spread = 0.09;
      direction.x += (Math.random() - 0.5) * spread;
      direction.y += (Math.random() - 0.5) * spread;
      direction.z += (Math.random() - 0.5) * spread;
      this.shoot(direction.normalize());
    }
  }
}

class Bullet {
  constructor(game, owner, position, direction, config) {
    this.game = game;
    this.owner = owner;
    this.config = config;
    this.position = position.clone();
    this.direction = direction.clone().normalize();
    this.speed = config.bulletSpeed;
    this.life = config.bulletLifetime;
    this.distanceTravelled = 0;
    this.alive = true;
    this.raycaster = new THREE.Raycaster();
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.07, 0.55),
      new THREE.MeshBasicMaterial({ color: owner.isHuman ? 0x9dfcff : 0xff9d4d })
    );
    this.mesh.position.copy(this.position);
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this.direction);
    game.scene.add(this.mesh);
  }

  update(delta) {
    if (!this.alive) return;
    const distance = this.speed * delta;
    this.raycaster.set(this.position, this.direction);
    this.raycaster.far = distance;

    const solidHits = this.raycaster.intersectObjects(this.game.solidMeshes, false);
    const playerHits = this.raycaster
      .intersectObjects(this.game.hitMeshes, false)
      .filter((hit) => hit.object.userData.player !== this.owner && hit.object.userData.player.alive);
    const allHits = [...solidHits, ...playerHits].sort((a, b) => a.distance - b.distance);

    if (allHits.length > 0) {
      const hit = allHits[0];
      this.position.copy(hit.point);
      this.mesh.position.copy(this.position);
      const hitPlayer = hit.object.userData.player;
      if (hitPlayer) {
        const zone = hit.object.userData.zone;
        const damage = zone === "head" ? this.config.headDamage : zone === "legs" ? this.config.legDamage : this.config.bodyDamage;
        if (this.game.multiplayerMode) {
          this.game.handleMultiplayerHit(hitPlayer, damage, zone, this.owner);
        } else {
          hitPlayer.takeDamage(damage, zone, this.owner);
        }
      }
      this.destroy();
      return;
    }

    this.position.addScaledVector(this.direction, distance);
    this.distanceTravelled += distance;
    this.life -= delta;

    if (
      !pointInsideOval(this.position.x, this.position.z, 0.2) ||
      this.life <= 0 ||
      this.distanceTravelled >= this.config.maxBulletDistance
    ) {
      this.destroy();
      return;
    }

    this.mesh.position.copy(this.position);
  }

  destroy() {
    this.alive = false;
    this.game.scene.remove(this.mesh);
  }
}

class Game {
  constructor() {
    this.canvas = document.getElementById("gameCanvas");
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x142437);
    this.camera = new THREE.PerspectiveCamera(DEFAULT_CAMERA_FOV, window.innerWidth / window.innerHeight, 0.1, 300);
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: "high-performance"
    });
    this.renderer.setSize(window.innerWidth * RENDER_SCALE, window.innerHeight * RENDER_SCALE, false);
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = false;

    this.clock = new THREE.Clock();
    this.keys = new Set();
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.singleShotQueued = false;
    this.paused = false;
    this.started = false;
    this.gameOver = false;
    this.countdownActive = true;
    this.countdownTime = 4;
    this.ignoreNextMouseMove = false;
    this.inventoryOpen = false;
    this.isScoped = false;
    this.trainingMode = false;
    this.multiplayerMode = false;
    this.multiplayerLobby = null;
    this.multiplayerPlayerId = this.profileId;
    this.multiplayerRound = 1;
    this.multiplayerSyncTimer = 0;
    this.multiplayerBusy = false;
    this.multiplayerSocket = null;
    this.multiplayerSocketRequests = new Map();
    this.nextSocketRequestId = 1;
    this.pendingMultiplayerLobby = null;
    this.pendingMultiplayerPlayerId = null;
    this.pendingLobbyPollTimer = null;
    this.processedMultiplayerEvents = new Set();
    this.remotePlayer = null;
    this.remotePlayerId = null;
    this.remoteTargetState = null;
    this.overlayMode = "lobby";
    this.settingsReturnMode = "lobby";
    this.keybinds = { ...defaultKeybinds };
    this.pendingKeybindAction = null;
    this.stamina = MAX_STAMINA;
    this.staminaLocked = false;
    this.isSprinting = false;
    this.currentWeaponKey = "rifle";
    this.sensitivityMultiplier = 1;
    this.scopeSensitivityMultiplier = 1;
    this.fullscreenEnabled = false;
    this.gameTitle = "Oval Arena FPS";
    this.username = "Player";
    this.profileId = this.getProfileId();
    this.saveTimer = null;
    this.ammo = {};
    this.reloadTimer = 0;
    this.reloadWeaponKey = null;
    this.audioContext = null;
    this.weaponPulseTimer = 0;
    this.weaponDrawTimer = 0;
    this.weaponInspectTimer = 0;
    this.muzzleFlash = null;

    this.solidMeshes = [];
    this.hitMeshes = [];
    this.boxes = [];
    this.boostPads = [];
    this.trickshotRamps = [];
    this.bullets = [];
    this.floaters = [];
    this.walls = [];
    this.spawnBarriers = [];
    this.countdownGates = [];

    this.cacheUI();
    this.createWorld();
    this.bindEvents();
    this.animate();
  }

  cacheUI() {
    this.playerHpFill = document.getElementById("playerHpFill");
    this.playerHpText = document.getElementById("playerHpText");
    this.staminaFill = document.getElementById("staminaFill");
    this.staminaText = document.getElementById("staminaText");
    this.countdownEl = document.getElementById("countdown");
    this.helpEl = document.getElementById("help");
    this.boostStatus = document.getElementById("boostStatus");
    this.pauseStatus = document.getElementById("pauseStatus");
    this.scoreboard = document.getElementById("scoreboard");
    this.scoreboardRows = document.getElementById("scoreboardRows");
    this.startOverlay = document.getElementById("startOverlay");
    this.gameOverOverlay = document.getElementById("gameOverOverlay");
    this.winnerText = document.getElementById("winnerText");
    this.inventoryEl = document.getElementById("inventory");
    this.inventorySlots = [...document.querySelectorAll(".inventory-slot")];
    this.weaponNameEl = document.getElementById("weaponName");
    this.weaponHintEl = document.getElementById("weaponHint");
    this.ammoTextEl = document.getElementById("ammoText");
    this.reloadBar = document.getElementById("reloadBar");
    this.reloadFill = document.getElementById("reloadFill");
    this.reloadLabel = document.getElementById("reloadLabel");
    this.shotCooldownBar = document.getElementById("shotCooldownBar");
    this.shotCooldownFill = document.getElementById("shotCooldownFill");
    this.shotCooldownLabel = document.getElementById("shotCooldownLabel");
    this.sensitivitySlider = document.getElementById("sensitivitySlider");
    this.sensitivityValue = document.getElementById("sensitivityValue");
    this.scopeSensitivitySlider = document.getElementById("scopeSensitivitySlider");
    this.scopeSensitivityValue = document.getElementById("scopeSensitivityValue");
    this.fullscreenButton = document.getElementById("fullscreenButton");
    this.scopeOverlay = document.getElementById("scopeOverlay");
    this.crosshair = document.getElementById("crosshair");
    this.homePanel = document.getElementById("homePanel");
    this.pausePanel = document.getElementById("pausePanel");
    this.multiplayerPanel = document.getElementById("multiplayerPanel");
    this.settingsPanel = document.getElementById("settingsPanel");
    this.gameNameInput = document.getElementById("gameNameInput");
    this.usernameInput = document.getElementById("usernameInput");
    this.characterNameplate = document.getElementById("characterNameplate");
    this.homeSensitivitySlider = document.getElementById("homeSensitivitySlider");
    this.homeSensitivityValue = document.getElementById("homeSensitivityValue");
    this.homeScopeSensitivitySlider = document.getElementById("homeScopeSensitivitySlider");
    this.homeScopeSensitivityValue = document.getElementById("homeScopeSensitivityValue");
    this.homeFullscreenButton = document.getElementById("homeFullscreenButton");
    this.keybindList = document.getElementById("keybindList");
    this.lobbyCodeBox = document.getElementById("lobbyCodeBox");
    this.createdLobbyCode = document.getElementById("createdLobbyCode");
    this.joinCodeInput = document.getElementById("joinCodeInput");
    this.multiplayerStatus = document.getElementById("multiplayerStatus");
    const startButton = document.getElementById("startButton");
    const multiplayerButton = document.getElementById("multiplayerButton");
    const createLobbyButton = document.getElementById("createLobbyButton");
    const joinLobbyButton = document.getElementById("joinLobbyButton");
    const multiplayerBackButton = document.getElementById("multiplayerBackButton");
    const trainingButton = document.getElementById("trainingButton");
    const settingsButton = document.getElementById("settingsButton");
    const pauseSettingsButton = document.getElementById("pauseSettingsButton");
    const leaveGameButton = document.getElementById("leaveGameButton");
    const backButton = document.getElementById("backButton");
    const restartButton = document.getElementById("restartButton");
    const startFromButton = (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.start();
    };
    startButton.addEventListener("pointerdown", startFromButton);
    startButton.addEventListener("click", startFromButton);
    multiplayerButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.showMultiplayerMenu();
    });
    createLobbyButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.createMultiplayerLobby();
    });
    joinLobbyButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.joinMultiplayerLobby();
    });
    multiplayerBackButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.setOverlayMode("lobby");
    });
    this.joinCodeInput.addEventListener("input", () => {
      this.joinCodeInput.value = this.joinCodeInput.value.replace(/\D/g, "").slice(0, 6);
    });
    trainingButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.startTraining();
    });
    settingsButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.showHomeSettings(true);
    });
    pauseSettingsButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.showHomeSettings(true);
    });
    leaveGameButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.leaveGame();
    });
    backButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.showHomeSettings(false);
    });
    restartButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.restartMatch();
    });
    this.inventoryEl.addEventListener("pointerdown", (event) => event.stopPropagation());
    this.inventoryEl.addEventListener("click", (event) => {
      event.stopPropagation();
      const slot = event.target.closest(".inventory-slot");
      if (slot?.dataset.slot) this.setWeapon(slot.dataset.slot);
    });
    this.sensitivitySlider.addEventListener("input", () => {
      this.setSensitivity(Number(this.sensitivitySlider.value), this.sensitivitySlider);
    });
    this.homeSensitivitySlider.addEventListener("input", () => {
      this.setSensitivity(Number(this.homeSensitivitySlider.value), this.homeSensitivitySlider);
    });
    this.scopeSensitivitySlider.addEventListener("input", () => {
      this.setScopeSensitivity(Number(this.scopeSensitivitySlider.value), this.scopeSensitivitySlider);
    });
    this.homeScopeSensitivitySlider.addEventListener("input", () => {
      this.setScopeSensitivity(Number(this.homeScopeSensitivitySlider.value), this.homeScopeSensitivitySlider);
    });
    this.fullscreenButton.addEventListener("click", () => this.toggleFullscreen());
    this.homeFullscreenButton.addEventListener("click", () => this.toggleFullscreen());
    document.addEventListener("fullscreenchange", () => {
      this.fullscreenEnabled = Boolean(document.fullscreenElement);
      this.updateFullscreenButtons();
    });
    this.usernameInput.addEventListener("input", () => {
      this.updateUsernamePreview();
      this.saveSettings();
    });
    this.gameNameInput.addEventListener("input", () => {
      this.gameTitle = this.gameNameInput.value.trim() || "Oval Arena FPS";
      document.title = this.gameTitle;
      this.saveSettings();
    });
    this.loadSettings();
    this.applySettingsToUI();
    this.updateUsernamePreview();
    this.renderKeybindSettings();
    this.updateHelpText();
    this.setOverlayMode("lobby");
  }

  createWorld() {
    this.scene.clear();
    this.solidMeshes.length = 0;
    this.hitMeshes.length = 0;
    this.boxes.length = 0;
    this.boostPads.length = 0;
    this.trickshotRamps.length = 0;
    this.bullets.length = 0;
    this.floaters.length = 0;
    this.walls.length = 0;
    this.spawnBarriers.length = 0;
    this.countdownGates.length = 0;
    this.stamina = MAX_STAMINA;
    this.staminaLocked = false;
    this.isSprinting = false;
    this.ammo = {};
    for (const config of Object.values(weaponConfigs)) {
      this.ammo[config.key] = {
        magazine: config.magazineSize,
        spareMagazines: config.spareMagazines
      };
    }
    this.reloadTimer = 0;
    this.reloadWeaponKey = null;

    const ambient = new THREE.HemisphereLight(0xb8d8ff, 0x101418, 0.95);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 1.1);
    sun.position.set(3, 12, 6);
    sun.castShadow = false;
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    this.scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 60),
      new THREE.MeshStandardMaterial({ color: 0x1a2939, roughness: 0.86 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = false;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(90, 45, 0x5d7895, 0x2d4155);
    grid.position.y = 0.012;
    this.scene.add(grid);

    this.createOvalWall();
    this.createSpawnRooms();
    this.createBoxes();
    this.createPickups();

    const myLobbyPlayer = this.getLobbyPlayer(this.multiplayerPlayerId);
    const mySlot = this.multiplayerMode ? myLobbyPlayer?.slot ?? 0 : 0;
    const playerX = mySlot === 1 ? 29 : -29;
    const remoteX = mySlot === 1 ? -29 : 29;
    this.player = new Player(this, "Player", new THREE.Vector3(playerX, 0, 0), 0x4f9dff, true);
    this.player.yaw = mySlot === 1 ? Math.PI / 2 : -Math.PI / 2;
    if (this.trainingMode) {
      this.npc = null;
      this.remotePlayer = null;
      this.remoteTargetState = null;
      this.trainingBots = this.createTrainingBots();
      this.players = [this.player, ...this.trainingBots];
    } else if (this.multiplayerMode) {
      this.npc = null;
      this.trainingBots = [];
      this.remotePlayer = new Player(this, "Friend", new THREE.Vector3(remoteX, 0, 0), 0xd95b55, false);
      this.remoteTargetState = {
        position: this.remotePlayer.position.clone(),
        velocity: new THREE.Vector3(),
        floorY: this.remotePlayer.floorY,
        verticalVelocity: 0,
        yaw: this.remotePlayer.yaw,
        pitch: this.remotePlayer.pitch,
        receivedAt: performance.now()
      };
      this.remotePlayer.alive = false;
      this.remotePlayer.updateMesh();
      this.players = [this.player, this.remotePlayer];
    } else {
      this.trainingBots = [];
      this.remotePlayer = null;
      this.remoteTargetState = null;
      this.npc = new NPC(this, new THREE.Vector3(29, 0, 0));
      this.players = [this.player, this.npc];
    }
    this.createFirstPersonRifle();
    this.setWeapon("rifle");
    this.updateCamera();
    this.updateUI();
    this.updateScoreboard();
  }

  createTrainingBots() {
    const bots = [];
    const positions = [];
    for (let x = -18; x <= 24; x += 6) {
      for (let z = -12; z <= 12; z += 6) {
        if (positions.length >= 30) break;
        if (pointInsideOval(x, z, 2.5) && Math.hypot(x + 29, z) > 8) positions.push(new THREE.Vector3(x, 0, z));
      }
      if (positions.length >= 30) break;
    }

    positions.forEach((position, index) => {
      const bot = new Player(this, `Target ${index + 1}`, position, 0xff765f, false);
      bot.baseSpeed = 0;
      bot.yaw = -Math.PI / 2;
      bot.healthBar.visible = true;
      bots.push(bot);
    });
    return bots;
  }

  createOvalWall() {
    const points = [];
    const lineSegments = 80;
    for (let i = 0; i <= lineSegments; i++) {
      const t = (i / lineSegments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(t) * ARENA_RADIUS_X, 0.08, Math.sin(t) * ARENA_RADIUS_Z));
    }

    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0xdce8f4 })
    );
    this.scene.add(line);

    const wallSegments = 24;
    for (let i = 0; i < wallSegments; i++) {
      const t = (i / wallSegments) * Math.PI * 2;
      const x = Math.cos(t) * ARENA_RADIUS_X;
      const z = Math.sin(t) * ARENA_RADIUS_Z;
      const nextT = ((i + 1) / wallSegments) * Math.PI * 2;
      const nx = Math.cos(nextT) * ARENA_RADIUS_X;
      const nz = Math.sin(nextT) * ARENA_RADIUS_Z;
      const length = Math.hypot(nx - x, nz - z);
      const angle = Math.atan2(nz - z, nx - x);
      const wall = new Wall(
        this.scene,
        new THREE.Vector3((x + nx) / 2, 1.35, (z + nz) / 2),
        new THREE.Vector3(length, 2.7, 0.38),
        -angle,
        0x9ed7ff
      );
      wall.mesh.material.transparent = true;
      wall.mesh.material.opacity = 0.48;
      this.walls.push(wall);
      this.solidMeshes.push(wall.mesh);
    }
  }

  createSpawnRooms() {
    this.addTriangleSpawn(-31.5, -1, 0x2c86ff);
    this.addTriangleSpawn(31.5, 1, 0xff6f57);

    const leftBarrier = new Wall(
      this.scene,
      new THREE.Vector3(-25.3, 1.4, 0),
      new THREE.Vector3(0.45, 2.8, 4.25),
      0,
      0x38d7ff
    );
    const rightBarrier = new Wall(
      this.scene,
      new THREE.Vector3(25.3, 1.4, 0),
      new THREE.Vector3(0.45, 2.8, 4.25),
      0,
      0xff8a5c
    );
    leftBarrier.mesh.material.emissive = new THREE.Color(0x105b75);
    rightBarrier.mesh.material.emissive = new THREE.Color(0x7c2d1f);
    this.spawnBarriers.push(leftBarrier.mesh, rightBarrier.mesh);
    this.solidMeshes.push(leftBarrier.mesh, rightBarrier.mesh);

    this.addCountdownGate(-25.05, 0, 0x38d7ff);
    this.addCountdownGate(25.05, 0, 0xff8a5c);
  }

  addCountdownGate(x, z, color) {
    const gate = new Wall(
      this.scene,
      new THREE.Vector3(x, 1.35, z),
      new THREE.Vector3(0.32, 2.7, COUNTDOWN_GATE_DEPTH),
      0,
      color
    );
    gate.mesh.material.transparent = true;
    gate.mesh.material.opacity = 0.54;
    this.countdownGates.push(gate.mesh);
    this.solidMeshes.push(gate.mesh);
  }

  addTriangleSpawn(centerX, side, color) {
    const shape = new THREE.Shape();
    shape.moveTo(centerX + side * 3.9, -5.2);
    shape.lineTo(centerX - side * 3.9, 0);
    shape.lineTo(centerX + side * 3.9, 5.2);
    shape.lineTo(centerX + side * 3.9, -5.2);

    const geometry = new THREE.ShapeGeometry(shape);
    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide
    });
    const floor = new THREE.Mesh(geometry, material);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.025;
    this.scene.add(floor);

    const edgePoints = [
      new THREE.Vector3(centerX + side * 3.9, 0.08, -5.2),
      new THREE.Vector3(centerX - side * 3.9, 0.08, 0),
      new THREE.Vector3(centerX + side * 3.9, 0.08, 5.2),
      new THREE.Vector3(centerX + side * 3.9, 0.08, -5.2)
    ];
    this.scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(edgePoints),
        new THREE.LineBasicMaterial({ color })
      )
    );
  }

  createBoxes() {
    const standaloneRampBoxes = new Set(["-1.5,-11.8", "-1.5,12"]);
    const layouts = [
      [-11, -10, 3.8, 3.8, BIG_BOX_HEIGHT, "big"],
      [-13.55, -10, 3.5, 3.8, STEP_BOX_HEIGHT, "small"],
      [-11, 10, 3.6, 3.6, BIG_BOX_HEIGHT, "big"],
      [-13.45, 10, 3.5, 3.7, STEP_BOX_HEIGHT, "small"],
      [10, -8.5, 4.0, 4.0, BIG_BOX_HEIGHT, "big"],
      [12.65, -8.5, 3.5, 3.8, STEP_BOX_HEIGHT, "small"],
      [12.5, 9.8, 4.2, 4.2, BIG_BOX_HEIGHT, "big"],
      [15.1, 9.8, 3.6, 3.8, STEP_BOX_HEIGHT, "small"],
      [-1.5, -11.8, 7.0, 4.4, BIG_BOX_HEIGHT, "big"],
      [-1.5, 12.0, 7.0, 4.4, BIG_BOX_HEIGHT, "big"]
    ];

    for (const item of layouts) {
      const box = new Box(this.scene, ...item);
      this.boxes.push(box);
      this.solidMeshes.push(box.mesh);
      const [x, z, width, depth, height, type] = item;
      if (type === "big" && height === BIG_BOX_HEIGHT && standaloneRampBoxes.has(`${x},${z}`)) {
        this.addTrickshotRamps(x, z, width, depth);
      }
    }
  }

  addTrickshotRamps(x, z, width, boxDepth) {
    const rampDepth = 3.6;
    const rampWidth = width;
    const gap = 0.05;
    this.trickshotRamps.push(
      new TrickshotRamp(this.scene, x, z - boxDepth / 2 - rampDepth / 2 + gap, rampWidth, rampDepth, 1),
      new TrickshotRamp(this.scene, x, z + boxDepth / 2 + rampDepth / 2 - gap, rampWidth, rampDepth, -1)
    );
  }

  createPickups() {
    this.boostPads.push(new SpeedBoost(this.scene, -14, 0, 0));
    this.boostPads.push(new SpeedBoost(this.scene, 14, 0, Math.PI));
    this.healItem = new HealItem(this.scene);
  }

  createFirstPersonRifle() {
    if (this.weapon?.parent) this.weapon.parent.remove(this.weapon);
    this.weapon = new THREE.Group();
    this.weaponParts = new THREE.Group();
    this.weapon.add(this.weaponParts);
    this.camera.add(this.weapon);
    this.scene.add(this.camera);
    this.buildFirstPersonWeapon("rifle");
  }

  buildFirstPersonWeapon(key) {
    if (!this.weaponParts) return;
    while (this.weaponParts.children.length > 0) {
      const child = this.weaponParts.children.pop();
      child.geometry?.dispose();
      child.material?.dispose();
    }
    this.muzzleFlash = null;

    const isSniper = key === "sniper";
    const isSheriff = !isSniper;
    const metal = new THREE.MeshStandardMaterial({
      color: 0x111217,
      roughness: isSniper ? 0.32 : 0.28,
      metalness: isSniper ? 0.5 : 0.65
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.35 });
    const wood = new THREE.MeshStandardMaterial({
      color: isSniper ? 0x2d2218 : 0x181922,
      roughness: isSniper ? 0.65 : 0.34,
      metalness: isSniper ? 0 : 0.45
    });
    const glow = new THREE.MeshBasicMaterial({ color: 0xb56bff });
    const whiteGlow = new THREE.MeshBasicMaterial({ color: 0xf3eeff });
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(isSniper ? 0.24 : 0.22, isSniper ? 0.16 : 0.18, isSniper ? 1.35 : 0.36),
      metal
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(isSniper ? 0.028 : 0.03, isSniper ? 0.028 : 0.03, isSniper ? 1.35 : 0.34, 12),
      dark
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, isSniper ? -1.12 : -0.34);

    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(isSniper ? 0.32 : 0.16, isSniper ? 0.16 : 0.34, isSniper ? 0.48 : 0.12),
      wood
    );
    stock.position.set(0.03, isSniper ? -0.02 : -0.27, isSniper ? 0.78 : 0.08);
    if (isSheriff) stock.rotation.x = -0.42;

    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(isSniper ? 0.14 : 0.12, isSniper ? 0.2 : 0.16, isSniper ? 0.16 : 0.1),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 })
    );
    mag.position.set(0, isSniper ? -0.24 : -0.13, isSniper ? -0.08 : 0.02);
    mag.rotation.x = -0.22;

    this.weaponParts.add(body, barrel, stock, mag);

    if (isSheriff) {
      const topBlade = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.045, 0.48), metal);
      topBlade.position.set(0, 0.15, -0.12);
      topBlade.rotation.x = 0.12;

      const sideCore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.34), whiteGlow);
      sideCore.position.set(0, 0.04, -0.11);

      const upperGlow = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.026, 0.32), glow);
      upperGlow.position.set(0, 0.12, -0.15);

      const chamberGlowA = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.08), glow);
      chamberGlowA.position.set(0, 0.035, 0.08);
      const chamberGlowB = chamberGlowA.clone();
      chamberGlowB.position.z = -0.025;

      const crystalA = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.1, 0),
        new THREE.MeshBasicMaterial({ color: 0x7d35ff, transparent: true, opacity: 0.72 })
      );
      crystalA.scale.set(1.25, 0.42, 0.62);
      crystalA.position.set(0.145, 0.03, 0.035);
      crystalA.rotation.set(0.3, 0.2, 0.1);

      const crystalB = crystalA.clone();
      crystalB.position.x = -0.19;
      crystalB.rotation.z = -0.1;

      this.muzzleFlash = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.38, 6),
        new THREE.MeshBasicMaterial({ color: 0xd7b8ff, transparent: true, opacity: 0 })
      );
      this.muzzleFlash.rotation.x = -Math.PI / 2;
      this.muzzleFlash.position.set(0, 0.03, -0.54);

      this.weaponParts.add(topBlade, sideCore, upperGlow, chamberGlowA, chamberGlowB, crystalA, crystalB, this.muzzleFlash);
    }

    if (isSniper) {
      const sniperCore = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.05, 0.96), whiteGlow);
      sniperCore.position.set(0, 0.055, -0.36);
      const sniperRail = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.035, 0.9), glow);
      sniperRail.position.set(0, 0.155, -0.4);
      const sniperCrystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13, 0),
        new THREE.MeshBasicMaterial({ color: 0x7d35ff, transparent: true, opacity: 0.72 })
      );
      sniperCrystal.scale.set(1.8, 0.45, 0.8);
      sniperCrystal.position.set(0, 0.01, 0.18);
      this.muzzleFlash = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.62, 7),
        new THREE.MeshBasicMaterial({ color: 0xd7b8ff, transparent: true, opacity: 0 })
      );
      this.muzzleFlash.rotation.x = -Math.PI / 2;
      this.muzzleFlash.position.set(0, 0.02, -1.85);
      this.weaponParts.add(sniperCore, sniperRail, sniperCrystal, this.muzzleFlash);

      const scope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.075, 0.075, 0.5, 16),
        new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.25 })
      );
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.18, -0.35);

      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.072, 16),
        new THREE.MeshBasicMaterial({ color: 0x84dfff, transparent: true, opacity: 0.55 })
      );
      lens.position.set(0, 0.18, -0.61);
      lens.rotation.y = Math.PI;
      this.weaponParts.add(scope, lens);
    }

    this.weapon.position.set(isSniper ? 0.38 : 0.32, isSniper ? -0.32 : -0.28, isSniper ? -0.86 : -0.52);
    this.weapon.rotation.set(isSniper ? -0.04 : -0.02, -0.08, 0);
  }

  bindEvents() {
    window.addEventListener("resize", () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth * RENDER_SCALE, window.innerHeight * RENDER_SCALE, false);
    });

    window.addEventListener("keydown", (event) => {
      if (this.pendingKeybindAction) {
        event.preventDefault();
        this.setKeybind(this.pendingKeybindAction, event.code);
        this.pendingKeybindAction = null;
        return;
      }

      if (event.target.matches("input, button")) return;

      if (this.isAction(event.code, "pause") && this.started && !this.gameOver) this.togglePause();
      if (this.isAction(event.code, "inventory")) {
        event.preventDefault();
        this.toggleInventory();
      }
      if (this.isAction(event.code, "rifle")) this.setWeapon("rifle");
      if (this.isAction(event.code, "sniper")) this.setWeapon("sniper");
      if (this.isAction(event.code, "reload")) this.startReload(this.currentWeaponKey);
      if (this.isAction(event.code, "inspect")) this.inspectWeapon();
      if (this.isAction(event.code, "jump") && this.started && !this.paused && !this.gameOver) {
        event.preventDefault();
        this.player.isCrouching = this.keys.has(this.keybinds.crouch);
        this.player.jump();
      }
      this.keys.add(event.code);
    });

    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
    });

    window.addEventListener("mousedown", (event) => {
      if (event.target.closest(".overlay")) return;
      if (event.button === 2) {
        this.rightMouseDown = true;
        this.updateScopeState();
        return;
      }
      if (event.button !== 0) return;
      if (this.gameOver) {
        this.mouseDown = false;
        return;
      }
      this.mouseDown = true;
      this.singleShotQueued = true;
      if (this.started && !this.paused && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock();
      }
    });

    window.addEventListener("mouseup", (event) => {
      if (event.button === 2) {
        this.rightMouseDown = false;
        this.updateScopeState();
        return;
      }
      if (event.button !== 0) return;
      this.mouseDown = false;
      this.singleShotQueued = false;
    });

    window.addEventListener("contextmenu", (event) => event.preventDefault());

    window.addEventListener("mousemove", (event) => {
      if (document.pointerLockElement !== this.canvas || this.paused || this.gameOver) return;
      if (this.ignoreNextMouseMove) {
        this.ignoreNextMouseMove = false;
        return;
      }

      const movementX = clamp(event.movementX, -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA);
      const movementY = clamp(event.movementY, -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA);
      const scopedSniper = this.currentWeaponKey === "sniper" && this.rightMouseDown;
      const sensitivity = BASE_MOUSE_SENSITIVITY * this.sensitivityMultiplier * (scopedSniper ? this.scopeSensitivityMultiplier : 1);
      this.player.yaw -= movementX * sensitivity;
      this.player.pitch -= movementY * sensitivity;
      this.player.pitch = clamp(this.player.pitch, -1.35, 1.35);
    });

    document.addEventListener("pointerlockchange", () => {
      this.ignoreNextMouseMove = document.pointerLockElement === this.canvas;
    });
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.paused = false;
    this.gameOver = false;
    const gameName = this.gameNameInput.value.trim() || "Oval Arena FPS";
    this.player.name = this.usernameInput.value.trim() || "Player";
    this.gameTitle = gameName;
    this.username = this.player.name;
    document.title = gameName;
    this.saveSettings();
    this.setOverlayMode(null);
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.updateScopeState();
    requestAnimationFrame(() => {
      if (!this.gameOver && !this.paused && document.pointerLockElement !== this.canvas) {
        this.canvas.requestPointerLock();
      }
    });
  }

  startTraining() {
    if (this.started) return;
    this.trainingMode = true;
    this.createWorld();
    this.start();
  }

  togglePause() {
    this.paused = !this.paused;
    this.pauseStatus.textContent = "";
    this.updateScopeState();
    if (this.paused) {
      this.mouseDown = false;
      this.rightMouseDown = false;
      this.keys.clear();
      this.setOverlayMode("pause");
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    } else {
      this.setOverlayMode(null);
      this.canvas.requestPointerLock();
    }
  }

  showHomeSettings(show) {
    if (show) {
      this.settingsReturnMode = this.paused ? "pause" : "lobby";
      this.setOverlayMode("settings");
    } else {
      this.setOverlayMode(this.settingsReturnMode);
    }
  }

  setOverlayMode(mode) {
    this.overlayMode = mode;
    this.startOverlay.classList.toggle("hidden", !mode);
    this.startOverlay.classList.toggle("lobby-overlay", mode === "lobby");
    this.startOverlay.classList.toggle("pause-overlay", mode === "pause" || mode === "settings" || mode === "multiplayer");
    this.homePanel.classList.toggle("hidden", mode !== "lobby");
    this.pausePanel.classList.toggle("hidden", mode !== "pause");
    this.multiplayerPanel.classList.toggle("hidden", mode !== "multiplayer");
    this.settingsPanel.classList.toggle("hidden", mode !== "settings");
  }

  showMultiplayerMenu() {
    this.multiplayerStatus.textContent = "";
    this.createdLobbyCode.textContent = "------";
    this.lobbyCodeBox.classList.add("hidden");
    this.setOverlayMode("multiplayer");
  }

  ensureMultiplayerSocket() {
    if (this.multiplayerSocket?.readyState === WebSocket.OPEN) return Promise.resolve(this.multiplayerSocket);
    if (this.multiplayerSocket?.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        this.multiplayerSocket.addEventListener("open", () => resolve(this.multiplayerSocket), { once: true });
        this.multiplayerSocket.addEventListener("error", reject, { once: true });
      });
    }

    this.multiplayerSocket = new WebSocket(multiplayerSocketUrl());
    this.multiplayerSocket.addEventListener("message", (event) => this.handleSocketMessage(event));
    this.multiplayerSocket.addEventListener("close", () => {
      if (this.multiplayerMode) this.pauseStatus.textContent = "Multiplayer connection closed";
    });
    this.multiplayerSocket.addEventListener("error", () => {
      this.multiplayerStatus.textContent = "Could not connect to multiplayer server.";
    });

    return new Promise((resolve, reject) => {
      this.multiplayerSocket.addEventListener("open", () => resolve(this.multiplayerSocket), { once: true });
      this.multiplayerSocket.addEventListener("error", reject, { once: true });
    });
  }

  sendSocketMessage(message) {
    if (this.multiplayerSocket?.readyState !== WebSocket.OPEN) return false;
    this.multiplayerSocket.send(JSON.stringify(message));
    return true;
  }

  async sendSocketRequest(message) {
    const socket = await this.ensureMultiplayerSocket();
    const requestId = `${Date.now()}-${this.nextSocketRequestId++}`;
    const payload = { ...message, requestId };
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.multiplayerSocketRequests.delete(requestId);
        reject(new Error("Multiplayer server did not respond."));
      }, 2500);
      this.multiplayerSocketRequests.set(requestId, { resolve, reject, timeoutId });
      socket.send(JSON.stringify(payload));
    });
  }

  handleSocketMessage(event) {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }

    if (message.requestId && this.multiplayerSocketRequests.has(message.requestId)) {
      const pending = this.multiplayerSocketRequests.get(message.requestId);
      clearTimeout(pending.timeoutId);
      this.multiplayerSocketRequests.delete(message.requestId);
      if (message.type === "error") pending.reject(new Error(message.error || "Multiplayer error"));
      else pending.resolve(message);
      return;
    }

    if (message.type === "lobbyUpdate" && message.lobby) {
      if (this.pendingMultiplayerLobby) this.handlePendingLobbyUpdate(message.lobby);
      else this.applyMultiplayerLobby(message.lobby);
    }
    if (message.type === "lobbyReset" && message.lobby) this.resetLocalMultiplayerRound(message.lobby);
    if (message.type === "restartVote") this.showRestartVoteStatus(message);
    if (message.type === "shot" && message.event) this.processMultiplayerEvents([message.event]);
    if (message.type === "error" && !message.requestId) {
      this.pauseStatus.textContent = message.error || "Multiplayer error";
    }
  }

  async createMultiplayerLobby() {
    this.multiplayerStatus.textContent = "Creating lobby...";
    this.createdLobbyCode.textContent = "------";
    this.lobbyCodeBox.classList.add("hidden");
    try {
      const data = await this.createLobbyViaSocketOrHttp();
      this.createdLobbyCode.textContent = data.lobby.id;
      this.lobbyCodeBox.classList.remove("hidden");
      this.multiplayerStatus.textContent = `Lobby ${data.lobby.id} is live. Waiting for your friend...`;
      this.waitForFriendToJoin(data.lobby, data.playerId);
    } catch (error) {
      this.multiplayerStatus.textContent = error.message || "Could not create lobby.";
    }
  }

  waitForFriendToJoin(lobby, playerId) {
    this.pendingMultiplayerLobby = lobby;
    this.pendingMultiplayerPlayerId = playerId;
    clearInterval(this.pendingLobbyPollTimer);
    this.pendingLobbyPollTimer = setInterval(() => this.pollPendingLobby(), 1500);
    this.handlePendingLobbyUpdate(lobby);
  }

  async pollPendingLobby() {
    if (!this.pendingMultiplayerLobby || this.started) return;
    try {
      const response = await fetch(apiUrl(`/api/lobbies/${this.pendingMultiplayerLobby.id}`));
      if (!response.ok) return;
      const data = await response.json();
      if (data.lobby) this.handlePendingLobbyUpdate(data.lobby);
    } catch {
      // WebSocket updates are preferred; polling is just a safety net while waiting.
    }
  }

  handlePendingLobbyUpdate(lobby) {
    if (!this.pendingMultiplayerLobby || lobby.id !== this.pendingMultiplayerLobby.id) return;
    this.pendingMultiplayerLobby = lobby;
    const joined = lobby.players?.length || 0;
    this.multiplayerStatus.textContent = joined >= 2 ? "Friend joined. Starting match..." : `Lobby ${lobby.id} is live. Waiting for your friend...`;
    if (joined < 2) return;
    clearInterval(this.pendingLobbyPollTimer);
    this.pendingLobbyPollTimer = null;
    const playerId = this.pendingMultiplayerPlayerId;
    this.pendingMultiplayerLobby = null;
    this.pendingMultiplayerPlayerId = null;
    this.beginMultiplayer(lobby, playerId);
  }

  async createLobbyViaSocketOrHttp() {
    const payload = {
      name: this.gameNameInput.value.trim() || "Friend Lobby",
      hostProfileId: this.profileId,
      playerId: this.profileId,
      playerName: this.usernameInput.value.trim() || "Player"
    };
    try {
      return await this.sendSocketRequest({ type: "createLobby", ...payload });
    } catch (socketError) {
      const response = await fetch(apiUrl("/api/lobbies"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || socketError.message || "Could not create lobby");
      return data;
    }
  }

  async joinMultiplayerLobby() {
    const code = this.joinCodeInput.value.trim();
    if (code.length !== 6) {
      this.multiplayerStatus.textContent = "Enter the 6 digit lobby code.";
      return;
    }
    this.multiplayerStatus.textContent = "Joining lobby...";
    try {
      const data = await this.joinLobbyViaSocketOrHttp(code);
      this.createdLobbyCode.textContent = data.lobby.id;
      this.lobbyCodeBox.classList.remove("hidden");
      this.multiplayerStatus.textContent = "Joined lobby. Starting match...";
      this.beginMultiplayer(data.lobby, data.playerId);
    } catch (error) {
      this.multiplayerStatus.textContent = error.message || "Could not join lobby.";
    }
  }

  async joinLobbyViaSocketOrHttp(code) {
    const payload = {
      playerId: this.profileId,
      playerName: this.usernameInput.value.trim() || "Player"
    };
    try {
      return await this.sendSocketRequest({ type: "joinLobby", lobbyId: code, ...payload });
    } catch (socketError) {
      const response = await fetch(apiUrl(`/api/lobbies/${code}/join`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || socketError.message || "Could not join lobby");
      return data;
    }
  }

  beginMultiplayer(lobby, playerId) {
    this.multiplayerMode = true;
    this.trainingMode = false;
    this.multiplayerLobby = lobby;
    this.multiplayerPlayerId = playerId || this.profileId;
    this.multiplayerRound = lobby.round || 1;
    this.remotePlayerId = null;
    this.processedMultiplayerEvents.clear();
    this.updateScoreboard();
    this.createWorld();
    this.start();
  }

  getLobbyPlayer(playerId) {
    return this.multiplayerLobby?.players?.find((player) => player.id === playerId) || null;
  }

  getRemoteLobbyPlayer() {
    return this.multiplayerLobby?.players?.find((player) => player.id !== this.multiplayerPlayerId) || null;
  }

  updateScoreboard() {
    const visible = Boolean(this.multiplayerMode && this.multiplayerLobby?.players?.length);
    this.scoreboard.classList.toggle("hidden", !visible);
    if (!visible) {
      this.scoreboardRows.innerHTML = "";
      return;
    }

    const scores = this.multiplayerLobby.scores || {};
    this.scoreboardRows.innerHTML = "";
    for (const player of this.multiplayerLobby.players) {
      const row = document.createElement("div");
      row.className = `scoreboard-row${player.id === this.multiplayerPlayerId ? " me" : ""}`;

      const name = document.createElement("span");
      name.className = "scoreboard-name";
      name.textContent = player.id === this.multiplayerPlayerId ? `${player.name || "You"} (You)` : player.name || "Friend";

      const score = document.createElement("span");
      score.className = "scoreboard-score";
      score.textContent = Number(scores[player.id]) || 0;

      row.append(name, score);
      this.scoreboardRows.append(row);
    }
  }

  loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) this.applySavedSettings(JSON.parse(raw));
    } catch {
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
    }

    this.loadBackendSettings();
  }

  saveSettings() {
    const settings = {
      gameTitle: this.gameNameInput.value.trim() || "Oval Arena FPS",
      username: this.usernameInput.value.trim() || "Player",
      sensitivityMultiplier: this.sensitivityMultiplier,
      scopeSensitivityMultiplier: this.scopeSensitivityMultiplier,
      fullscreenEnabled: this.fullscreenEnabled,
      keybinds: this.keybinds
    };
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveSettingsToBackend(settings), 180);
  }

  getProfileId() {
    let profileId = localStorage.getItem(PROFILE_ID_STORAGE_KEY);
    if (!profileId) {
      profileId = crypto.randomUUID?.() || `profile-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem(PROFILE_ID_STORAGE_KEY, profileId);
    }
    return profileId;
  }

  applySavedSettings(saved) {
    if (!saved || typeof saved !== "object") return;
    if (typeof saved.gameTitle === "string") this.gameTitle = saved.gameTitle.slice(0, 28) || "Oval Arena FPS";
    if (typeof saved.username === "string") this.username = saved.username.slice(0, 16) || "Player";
    if (Number.isFinite(saved.sensitivityMultiplier)) {
      this.sensitivityMultiplier = clamp(saved.sensitivityMultiplier, 0.5, 2.5);
    }
    if (Number.isFinite(saved.scopeSensitivityMultiplier)) {
      this.scopeSensitivityMultiplier = clamp(saved.scopeSensitivityMultiplier, 0.2, 2);
    }
    if (typeof saved.fullscreenEnabled === "boolean") {
      this.fullscreenEnabled = saved.fullscreenEnabled;
    }
    if (saved.keybinds && typeof saved.keybinds === "object") {
      this.keybinds = { ...defaultKeybinds, ...saved.keybinds };
    }
  }

  async loadBackendSettings() {
    try {
      const response = await fetch(apiUrl(`/api/profiles/${encodeURIComponent(this.profileId)}`));
      if (!response.ok) return;
      const data = await response.json();
      if (!data.profile) return;
      this.applySavedSettings(data.profile);
      this.applySettingsToUI();
      this.updateUsernamePreview();
      this.renderKeybindSettings();
      this.updateHelpText();
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data.profile));
    } catch {
      // Static-file mode or offline backend: localStorage remains the fallback.
    }
  }

  async saveSettingsToBackend(settings) {
    try {
      await fetch(apiUrl(`/api/profiles/${encodeURIComponent(this.profileId)}`), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings)
      });
    } catch {
      // Backend is optional during local static testing.
    }
  }

  applySettingsToUI() {
    this.gameNameInput.value = this.gameTitle;
    this.usernameInput.value = this.username;
    document.title = this.gameTitle;
    this.setSensitivity(this.sensitivityMultiplier, null, false);
    this.setScopeSensitivity(this.scopeSensitivityMultiplier, null, false);
    this.updateFullscreenButtons();
    this.applyFullscreenPreference();
  }

  updateUsernamePreview() {
    const username = this.usernameInput.value.trim() || "Player";
    this.username = username;
    this.characterNameplate.textContent = username;
  }

  leaveGame() {
    this.started = false;
    this.paused = false;
    this.gameOver = false;
    this.trainingMode = false;
    this.multiplayerMode = false;
    this.multiplayerLobby = null;
    this.pendingMultiplayerLobby = null;
    this.pendingMultiplayerPlayerId = null;
    clearInterval(this.pendingLobbyPollTimer);
    this.pendingLobbyPollTimer = null;
    this.remotePlayerId = null;
    this.remoteTargetState = null;
    this.processedMultiplayerEvents.clear();
    this.updateScoreboard();
    for (const pending of this.multiplayerSocketRequests.values()) {
      clearTimeout(pending.timeoutId);
      pending.reject(new Error("Left multiplayer lobby"));
    }
    this.multiplayerSocketRequests.clear();
    if (this.multiplayerSocket) {
      this.multiplayerSocket.close();
      this.multiplayerSocket = null;
    }
    this.countdownActive = true;
    this.countdownTime = 4;
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.singleShotQueued = false;
    this.keys.clear();
    this.gameOverOverlay.classList.add("hidden");
    this.inventoryOpen = false;
    this.inventoryEl.classList.add("hidden");
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.createWorld();
    this.countdownEl.textContent = "4";
    this.setOverlayMode("lobby");
  }

  restartMatch() {
    const restartTraining = this.trainingMode;
    if (this.multiplayerMode) {
      this.restartMultiplayerRound();
      return;
    }

    this.started = false;
    this.paused = false;
    this.gameOver = false;
    this.trainingMode = restartTraining;
    this.countdownActive = true;
    this.countdownTime = 4;
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.singleShotQueued = false;
    this.reloadTimer = 0;
    this.reloadWeaponKey = null;
    this.keys.clear();
    this.gameOverOverlay.classList.add("hidden");
    this.inventoryOpen = false;
    this.inventoryEl.classList.add("hidden");
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.createWorld();
    this.countdownEl.textContent = "4";
    this.start();
  }

  async restartMultiplayerRound() {
    if (!this.multiplayerLobby) {
      this.leaveGame();
      return;
    }

    this.winnerText.textContent = "Restarting...";
    try {
      const data = await this.sendSocketRequest({
        type: "resetRound",
        lobbyId: this.multiplayerLobby.id,
        playerId: this.multiplayerPlayerId
      });
      if (data.type === "restartPending") {
        this.showRestartVoteStatus(data);
        return;
      }
      this.resetLocalMultiplayerRound(data.lobby);
    } catch (error) {
      this.winnerText.textContent = error.message || "Could not restart lobby";
    }
  }

  resetLocalMultiplayerRound(lobby) {
    this.multiplayerLobby = lobby;
    this.multiplayerRound = lobby.round || this.multiplayerRound + 1;
    this.updateScoreboard();
    this.started = false;
    this.paused = false;
    this.gameOver = false;
    this.trainingMode = false;
    this.countdownActive = true;
    this.countdownTime = 4;
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.singleShotQueued = false;
    this.reloadTimer = 0;
    this.reloadWeaponKey = null;
    this.keys.clear();
    this.processedMultiplayerEvents.clear();
    this.gameOverOverlay.classList.add("hidden");
    this.inventoryOpen = false;
    this.inventoryEl.classList.add("hidden");
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.createWorld();
    this.countdownEl.textContent = "4";
    this.start();
  }

  showRestartVoteStatus(message) {
    const ready = message.ready ?? message.lobby?.restartVotes?.length ?? 1;
    const needed = message.needed ?? Math.max(1, message.lobby?.players?.length ?? 2);
    if (this.gameOver) this.winnerText.textContent = `Waiting for restart ${ready} / ${needed}`;
  }

  setSensitivity(value, source = null, shouldSave = true) {
    this.sensitivityMultiplier = clamp(value, 0.5, 2.5);
    const text = `${this.sensitivityMultiplier.toFixed(1)}x`;
    this.sensitivityValue.textContent = text;
    this.homeSensitivityValue.textContent = text;
    if (source !== this.sensitivitySlider) this.sensitivitySlider.value = this.sensitivityMultiplier;
    if (source !== this.homeSensitivitySlider) this.homeSensitivitySlider.value = this.sensitivityMultiplier;
    if (shouldSave) this.saveSettings();
  }

  setScopeSensitivity(value, source = null, shouldSave = true) {
    this.scopeSensitivityMultiplier = clamp(value, 0.2, 2);
    const text = `${this.scopeSensitivityMultiplier.toFixed(2)}x`;
    this.scopeSensitivityValue.textContent = text;
    this.homeScopeSensitivityValue.textContent = text;
    if (source !== this.scopeSensitivitySlider) this.scopeSensitivitySlider.value = this.scopeSensitivityMultiplier;
    if (source !== this.homeScopeSensitivitySlider) this.homeScopeSensitivitySlider.value = this.scopeSensitivityMultiplier;
    if (shouldSave) this.saveSettings();
  }

  updateFullscreenButtons() {
    const text = this.fullscreenEnabled ? "Fullscreen On" : "Fullscreen Off";
    this.fullscreenButton.textContent = text;
    this.homeFullscreenButton.textContent = text;
  }

  async setFullscreen(enabled, shouldSave = true) {
    this.fullscreenEnabled = Boolean(enabled);
    try {
      if (window.electronGame?.setFullscreen) {
        this.fullscreenEnabled = Boolean(await window.electronGame.setFullscreen(this.fullscreenEnabled));
      } else if (this.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!this.fullscreenEnabled && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      this.fullscreenEnabled = Boolean(document.fullscreenElement);
    }
    this.updateFullscreenButtons();
    if (shouldSave) this.saveSettings();
  }

  toggleFullscreen() {
    this.setFullscreen(!this.fullscreenEnabled);
  }

  applyFullscreenPreference() {
    if (!window.electronGame?.setFullscreen) return;
    this.setFullscreen(this.fullscreenEnabled, false);
  }

  isAction(code, action) {
    return this.keybinds[action] === code;
  }

  keyLabel(code) {
    const labels = {
      Space: "Space",
      ShiftLeft: "Left Shift",
      ShiftRight: "Right Shift",
      ControlLeft: "Left Ctrl",
      ControlRight: "Right Ctrl",
      AltLeft: "Left Alt",
      AltRight: "Right Alt",
      Escape: "Esc"
    };
    if (labels[code]) return labels[code];
    if (code.startsWith("Key")) return code.slice(3);
    if (code.startsWith("Digit")) return code.slice(5);
    return code.replace(/([a-z])([A-Z])/g, "$1 $2");
  }

  renderKeybindSettings() {
    this.keybindList.innerHTML = "";
    for (const action of Object.keys(defaultKeybinds)) {
      const row = document.createElement("div");
      row.className = "keybind-row";

      const label = document.createElement("span");
      label.textContent = keybindLabels[action];

      const button = document.createElement("button");
      button.type = "button";
      button.className = "keybind-button";
      button.dataset.action = action;
      button.textContent = this.keyLabel(this.keybinds[action]);
      button.addEventListener("click", () => {
        this.pendingKeybindAction = action;
        button.textContent = "Press key";
        button.classList.add("listening");
      });

      row.append(label, button);
      this.keybindList.append(row);
    }
  }

  setKeybind(action, code) {
    for (const [otherAction, otherCode] of Object.entries(this.keybinds)) {
      if (otherAction !== action && otherCode === code) this.keybinds[otherAction] = "";
    }
    this.keybinds[action] = code;
    this.renderKeybindSettings();
    this.updateHelpText();
    this.saveSettings();
  }

  updateHelpText() {
    const forward = this.keyLabel(this.keybinds.forward);
    const left = this.keyLabel(this.keybinds.left);
    const back = this.keyLabel(this.keybinds.backward);
    const right = this.keyLabel(this.keybinds.right);
    this.helpEl.textContent =
      `${forward}${left}${back}${right} move | ${this.keyLabel(this.keybinds.sprint)} sprint | ` +
      `${this.keyLabel(this.keybinds.crouch)} crouch | ` +
      `${this.keyLabel(this.keybinds.jump)} jump | Mouse aim | Left click shoot | Right click scope | ` +
      `${this.keyLabel(this.keybinds.reload)} reload | ${this.keyLabel(this.keybinds.rifle)} sheriff | ` +
      `${this.keyLabel(this.keybinds.sniper)} sniper | ${this.keyLabel(this.keybinds.inspect)} inspect | ` +
      `${this.keyLabel(this.keybinds.inventory)} inventory | ` +
      `${this.keyLabel(this.keybinds.pause)} pause`;
  }

  toggleInventory() {
    this.inventoryOpen = !this.inventoryOpen;
    this.inventoryEl.classList.toggle("hidden", !this.inventoryOpen);
    if (this.inventoryOpen && document.pointerLockElement === this.canvas) document.exitPointerLock();
    if (!this.inventoryOpen && this.started && !this.paused && !this.gameOver) this.canvas.requestPointerLock();
  }

  setWeapon(key) {
    const config = weaponConfigs[key];
    if (!config || !this.player) return;
    this.currentWeaponKey = key;
    this.player.weaponConfig = config;
    this.player.fireRate = config.fireRate;
    this.singleShotQueued = false;
    if (this.reloadWeaponKey && this.reloadWeaponKey !== key) {
      this.reloadTimer = 0;
      this.reloadWeaponKey = null;
    }
    this.buildFirstPersonWeapon(key);
    this.playWeaponDrawAnimation(key);
    this.updateScopeState();
    this.updateWeaponUI();
  }

  updateWeaponUI() {
    const config = weaponConfigs[this.currentWeaponKey];
    const ammo = this.ammo[this.currentWeaponKey];
    this.weaponNameEl.textContent = config.name;
    this.weaponHintEl.textContent = config.slot;
    if (ammo) {
      const reloadText = this.reloadWeaponKey === this.currentWeaponKey ? " Reloading" : "";
      this.ammoTextEl.textContent = `${ammo.magazine} | ${ammo.spareMagazines} mags${reloadText}`;
    }
    for (const slot of this.inventorySlots) {
      slot.classList.toggle("active", slot.dataset.slot === this.currentWeaponKey);
    }
    this.updateWeaponBars();
  }

  updateWeaponBars() {
    const config = weaponConfigs[this.currentWeaponKey];
    const isReloadingCurrent = this.reloadWeaponKey === this.currentWeaponKey;
    if (isReloadingCurrent) {
      const reloadProgress = 1 - clamp(this.reloadTimer / config.reloadTime, 0, 1);
      this.reloadBar.classList.remove("hidden");
      this.reloadFill.style.width = `${reloadProgress * 100}%`;
      this.reloadLabel.textContent = `Reloading ${this.reloadTimer.toFixed(1)}s`;
    } else {
      this.reloadBar.classList.add("hidden");
      this.reloadFill.style.width = "0%";
    }

    const isSniper = this.currentWeaponKey === "sniper";
    const cooldown = this.player ? this.player.fireCooldown : 0;
    const cooldownProgress = 1 - clamp(cooldown / sniperConfig.fireRate, 0, 1);
    this.shotCooldownBar.classList.toggle("hidden", !isSniper);
    this.shotCooldownFill.style.width = `${(isSniper ? cooldownProgress : 0) * 100}%`;
    this.shotCooldownLabel.textContent = cooldown > 0 ? `Next shot ${cooldown.toFixed(1)}s` : "Shot ready";
  }

  updateScopeState() {
    this.isScoped = this.started && !this.paused && !this.gameOver && this.currentWeaponKey === "sniper" && this.rightMouseDown;
    this.scopeOverlay.classList.toggle("hidden", !this.isScoped);
    this.crosshair.classList.toggle("hidden", this.isScoped);
  }

  startReload(key = this.currentWeaponKey) {
    const config = weaponConfigs[key];
    const ammo = this.ammo[key];
    if (!config || !ammo || this.reloadWeaponKey || ammo.magazine >= config.magazineSize || ammo.spareMagazines <= 0) return;
    this.reloadWeaponKey = key;
    this.reloadTimer = config.reloadTime;
    this.updateWeaponUI();
  }

  updateReload(delta) {
    if (!this.reloadWeaponKey) return;
    this.reloadTimer = Math.max(0, this.reloadTimer - delta);
    if (this.reloadTimer > 0) return;

    const key = this.reloadWeaponKey;
    const config = weaponConfigs[key];
    const ammo = this.ammo[key];
    ammo.magazine = config.magazineSize;
    ammo.spareMagazines -= 1;
    this.reloadWeaponKey = null;
    this.updateWeaponUI();
  }

  updateMultiplayer(delta) {
    if (!this.multiplayerMode || !this.multiplayerLobby) return;
    this.multiplayerSyncTimer += delta;
    if (this.multiplayerSyncTimer < MULTIPLAYER_SYNC_INTERVAL) return;
    this.multiplayerSyncTimer = 0;

    const state = {
      x: this.player.position.x,
      y: this.player.floorY,
      z: this.player.position.z,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      vx: this.player.velocity.x,
      vz: this.player.velocity.z,
      vy: this.player.verticalVelocity,
      grounded: this.player.grounded,
      weaponKey: this.currentWeaponKey,
      crouching: this.player.isCrouching,
      moving: this.player.isMoving
    };

    this.sendSocketMessage({
      type: "playerState",
      lobbyId: this.multiplayerLobby.id,
      playerId: this.multiplayerPlayerId,
      playerName: this.player.name,
      round: this.multiplayerRound,
      hp: this.player.hp,
      state
    });
  }

  applyMultiplayerLobby(lobby) {
    if ((lobby.round || 1) !== this.multiplayerRound) {
      this.resetLocalMultiplayerRound(lobby);
      return;
    }

    this.multiplayerLobby = lobby;
    this.updateScoreboard();
    const me = this.getLobbyPlayer(this.multiplayerPlayerId);
    const remote = this.getRemoteLobbyPlayer();

    if (me && me.hp !== this.player.hp) {
      this.player.hp = clamp(me.hp, 0, MAX_HP);
      this.player.alive = this.player.hp > 0;
      if (!this.player.alive && !this.gameOver) this.endGame("You lost");
    }

    if (remote && this.remotePlayer) {
      this.remotePlayerId = remote.id;
      this.remotePlayer.name = remote.name || "Friend";
      this.remotePlayer.setNameplate(this.remotePlayer.name);
      this.remotePlayer.hp = clamp(remote.hp ?? MAX_HP, 0, MAX_HP);
      this.remotePlayer.alive = remote.alive !== false && this.remotePlayer.hp > 0;
      this.remotePlayer.healthBar.visible = this.remotePlayer.alive;
      if (remote.state) {
        this.remoteTargetState = {
          position: new THREE.Vector3(
            remote.state.x ?? this.remotePlayer.position.x,
            0,
            remote.state.z ?? this.remotePlayer.position.z
          ),
          velocity: new THREE.Vector3(Number(remote.state.vx) || 0, 0, Number(remote.state.vz) || 0),
          floorY: remote.state.y ?? this.remotePlayer.floorY,
          verticalVelocity: Number(remote.state.vy) || 0,
          grounded: Boolean(remote.state.grounded),
          yaw: remote.state.yaw ?? this.remotePlayer.yaw,
          pitch: remote.state.pitch ?? this.remotePlayer.pitch,
          receivedAt: performance.now()
        };
        this.remotePlayer.weaponConfig = weaponConfigs[remote.state.weaponKey] || rifleConfig;
        this.remotePlayer.fireRate = this.remotePlayer.weaponConfig.fireRate;
        this.remotePlayer.isCrouching = Boolean(remote.state.crouching);
        this.remotePlayer.isMoving = Boolean(remote.state.moving);
      }
      if (!this.remotePlayer.alive && !this.gameOver) this.endGame("You won");
    }

    this.processMultiplayerEvents(lobby.events || []);
    if (!remote && this.started) this.pauseStatus.textContent = `Waiting for friend: ${lobby.id}`;
    if (remote && this.pauseStatus.textContent.startsWith("Waiting for friend")) this.pauseStatus.textContent = "";
  }

  updateRemoteInterpolation(delta) {
    if (!this.remotePlayer || !this.remoteTargetState) return;
    const target = this.remoteTargetState;
    const age = Math.min((performance.now() - target.receivedAt) / 1000, REMOTE_EXTRAPOLATION_LIMIT);
    const predictedPosition = target.position.clone().addScaledVector(target.velocity, age);
    const predictedFloorY = target.grounded ? target.floorY : target.floorY + target.verticalVelocity * age;
    const distance = this.remotePlayer.position.distanceTo(predictedPosition);
    if (distance > REMOTE_TELEPORT_DISTANCE) {
      this.remotePlayer.position.copy(predictedPosition);
      this.remotePlayer.floorY = predictedFloorY;
      this.remotePlayer.yaw = target.yaw;
      this.remotePlayer.pitch = target.pitch;
      return;
    }

    const t = 1 - Math.exp(-REMOTE_INTERPOLATION_SPEED * delta);
    this.remotePlayer.position.lerp(predictedPosition, t);
    this.remotePlayer.floorY = THREE.MathUtils.lerp(this.remotePlayer.floorY, predictedFloorY, t);
    this.remotePlayer.yaw += Math.atan2(Math.sin(target.yaw - this.remotePlayer.yaw), Math.cos(target.yaw - this.remotePlayer.yaw)) * t;
    this.remotePlayer.pitch = THREE.MathUtils.lerp(this.remotePlayer.pitch, target.pitch, t);
  }

  processMultiplayerEvents(events) {
    for (const event of events) {
      if (this.processedMultiplayerEvents.has(event.id)) continue;
      this.processedMultiplayerEvents.add(event.id);
      if (event.playerId === this.multiplayerPlayerId) continue;

      if (event.type === "shot" && this.remotePlayer && event.position && event.direction) {
        const config = weaponConfigs[event.weaponKey] || rifleConfig;
        this.remotePlayer.weaponConfig = config;
        this.remotePlayer.fireRate = config.fireRate;
        this.spawnBullet(
          this.remotePlayer,
          new THREE.Vector3(event.position.x, event.position.y, event.position.z),
          new THREE.Vector3(event.direction.x, event.direction.y, event.direction.z),
          config
        );
      }
    }
  }

  shootPlayerWeapon() {
    const key = this.currentWeaponKey;
    const ammo = this.ammo[key];
    if (!ammo || this.reloadWeaponKey) return false;
    if (ammo.magazine <= 0) {
      this.startReload(key);
      return false;
    }

    const beforeCooldown = this.player.fireCooldown;
    this.player.shoot(this.player.getAimDirection());
    const didShoot = beforeCooldown <= 0 && this.player.fireCooldown > 0;
    if (didShoot) {
      ammo.magazine -= 1;
      this.sendMultiplayerShot(this.player.getEyePosition(), this.player.getAimDirection(), key);
      if (ammo.magazine <= 0 && ammo.spareMagazines > 0) this.startReload(key);
      this.updateWeaponUI();
    }
    return didShoot;
  }

  updateSprint(delta, wantsMove) {
    const wantsSprint = this.keys.has(this.keybinds.sprint) && wantsMove && !this.player.isCrouching;
    if (this.staminaLocked && this.stamina >= SPRINT_MIN_RESTART) this.staminaLocked = false;
    this.isSprinting = wantsSprint && !this.staminaLocked && this.stamina > 0;

    if (this.isSprinting) {
      this.stamina = Math.max(0, this.stamina - SPRINT_DRAIN_PER_SECOND * delta);
      if (this.stamina <= 0) {
        this.staminaLocked = true;
        this.isSprinting = false;
      }
    } else {
      this.stamina = Math.min(MAX_STAMINA, this.stamina + SPRINT_REGEN_PER_SECOND * delta);
    }
  }

  updateCountdown(delta) {
    if (!this.countdownActive || !this.started) return;
    if (this.multiplayerMode && !this.getRemoteLobbyPlayer()) {
      this.countdownEl.textContent = "WAIT";
      return;
    }
    this.countdownTime -= delta;
    if (this.countdownTime > 0) {
      this.countdownEl.textContent = Math.ceil(this.countdownTime);
      return;
    }

    this.countdownEl.textContent = "GO";
    this.countdownActive = false;
    for (const gate of this.countdownGates) {
      gate.visible = false;
      const index = this.solidMeshes.indexOf(gate);
      if (index !== -1) this.solidMeshes.splice(index, 1);
    }
    setTimeout(() => {
      if (!this.countdownActive) this.countdownEl.textContent = "";
    }, 900);
  }

  handlePlayerInput(delta) {
    if (!this.player.alive) return;
    this.player.isCrouching = this.keys.has(this.keybinds.crouch);
    const forward = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const right = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));
    const move = new THREE.Vector3();

    if (this.keys.has(this.keybinds.forward)) move.add(forward);
    if (this.keys.has(this.keybinds.backward)) move.sub(forward);
    if (this.keys.has(this.keybinds.right)) move.add(right);
    if (this.keys.has(this.keybinds.left)) move.sub(right);

    this.player.isMoving = move.lengthSq() > 0.001 || !this.player.grounded;
    this.updateSprint(delta, move.lengthSq() > 0.001);
    this.updateBhopMovement(move, delta);

    if (this.mouseDown && !this.countdownActive) {
      if (this.player.weaponConfig.automatic) {
        this.shootPlayerWeapon();
      } else if (this.singleShotQueued) {
        this.shootPlayerWeapon();
        this.singleShotQueued = false;
      }
    }
  }

  updateBhopMovement(move, delta) {
    const wantsJump = this.keys.has(this.keybinds.jump);
    const jumpedThisFrame = wantsJump && this.player.grounded;
    if (jumpedThisFrame) this.player.jump();

    if (this.player.grounded && !jumpedThisFrame) this.applyGroundFriction(delta);

    if (move.lengthSq() > 0) {
      const wishDir = move.normalize();
      const wishSpeed = this.player.speed;
      const acceleration = this.player.grounded ? GROUND_ACCELERATION : AIR_ACCELERATION;
      this.acceleratePlayer(wishDir, wishSpeed, acceleration, delta);
    }

    this.clampBhopSpeed();
    this.movePlayerByVelocity(delta);
  }

  applyGroundFriction(delta) {
    const speed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    if (speed <= 0.001) {
      this.player.velocity.x = 0;
      this.player.velocity.z = 0;
      return;
    }

    const control = Math.max(speed, GROUND_STOP_SPEED);
    const drop = control * GROUND_FRICTION * delta;
    const newSpeed = Math.max(0, speed - drop);
    const scale = newSpeed / speed;
    this.player.velocity.x *= scale;
    this.player.velocity.z *= scale;
  }

  acceleratePlayer(wishDir, wishSpeed, acceleration, delta) {
    const currentSpeed = this.player.velocity.x * wishDir.x + this.player.velocity.z * wishDir.z;
    const addSpeed = wishSpeed - currentSpeed;
    if (addSpeed <= 0) return;

    const accelSpeed = Math.min(acceleration * wishSpeed * delta, addSpeed);
    this.player.velocity.x += wishDir.x * accelSpeed;
    this.player.velocity.z += wishDir.z * accelSpeed;
  }

  clampBhopSpeed() {
    const speed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const maxSpeed = MAX_BHOP_SPEED * (this.player.boostTimer > 0 ? 1.35 : 1);
    if (speed <= maxSpeed) return;
    const scale = maxSpeed / speed;
    this.player.velocity.x *= scale;
    this.player.velocity.z *= scale;
  }

  movePlayerByVelocity(delta) {
    const dx = this.player.velocity.x * delta;
    const dz = this.player.velocity.z * delta;
    if (Math.abs(dx) > 0 && !this.player.moveAxis(dx, 0)) this.player.velocity.x = 0;
    if (Math.abs(dz) > 0 && !this.player.moveAxis(0, dz)) this.player.velocity.z = 0;
  }

  canPlayerOccupy(player, x, z) {
    if (!pointInsideOval(x, z, PLAYER_RADIUS + 0.25)) return false;

    for (const barrier of this.spawnBarriers) {
      const dx = Math.abs(x - barrier.position.x);
      const dz = Math.abs(z - barrier.position.z);
      if (dx < 0.5 + PLAYER_RADIUS && dz < 2.2 + PLAYER_RADIUS) return false;
    }

    for (const gate of this.countdownGates) {
      if (!gate.visible) continue;
      const gateSize = gate.userData.size || new THREE.Vector3(0.32, 2.7, COUNTDOWN_GATE_DEPTH);
      const dx = Math.abs(x - gate.position.x);
      const dz = Math.abs(z - gate.position.z);
      if (dx < Math.max(0.45, gateSize.x / 2) + PLAYER_RADIUS && dz < gateSize.z / 2 + PLAYER_RADIUS) return false;
    }

    for (const box of this.boxes) {
      if (box.blocksAt(x, z, PLAYER_RADIUS, player)) return false;
    }

    return true;
  }

  findGroundY(player) {
    let floor = 0;
    for (const box of this.boxes) {
      const stepAssistHeight = player.isCrouching ? CROUCH_STEP_TO_BIG_ASSIST : STEP_BOX_HEIGHT - 0.12;
      const topPadding = box.type === "big" && player.floorY >= stepAssistHeight ? STEP_TO_BIG_ASSIST : -0.08;
      if (!box.containsTop(player.position.x, player.position.z, topPadding)) continue;
      if (box.type === "small") {
        floor = Math.max(floor, box.size.y);
      } else if (
        player.groundY >= STEP_BOX_HEIGHT - 0.1 ||
        player.floorY >= box.size.y - (player.isCrouching ? CROUCH_JUMP_LAND_TOLERANCE : BIG_BOX_LAND_TOLERANCE)
      ) {
        floor = Math.max(floor, box.size.y);
      }
    }
    return floor;
  }

  pushOutOfInvalidBigBox(player) {
    for (const box of this.boxes) {
      if (box.type !== "big") continue;
      if (!box.containsFootprint(player.position.x, player.position.z, PLAYER_RADIUS * 0.35)) continue;
      if (player.groundY >= STEP_BOX_HEIGHT - 0.1 && player.floorY >= STEP_BOX_HEIGHT - 0.12) continue;
      if (player.launchedFromRamp && player.verticalVelocity > 0) continue;
      const landTolerance = player.isCrouching ? CROUCH_JUMP_LAND_TOLERANCE : BIG_BOX_LAND_TOLERANCE;
      if (player.floorY >= box.size.y - landTolerance) continue;

      const localX = player.position.x - box.mesh.position.x;
      const localZ = player.position.z - box.mesh.position.z;
      const pushX = box.size.x / 2 + PLAYER_RADIUS + 0.03 - Math.abs(localX);
      const pushZ = box.size.z / 2 + PLAYER_RADIUS + 0.03 - Math.abs(localZ);

      if (pushX < pushZ) {
        player.position.x = box.mesh.position.x + Math.sign(localX || 1) * (box.size.x / 2 + PLAYER_RADIUS + 0.03);
      } else {
        player.position.z = box.mesh.position.z + Math.sign(localZ || 1) * (box.size.z / 2 + PLAYER_RADIUS + 0.03);
      }
    }
  }

  getWeaponSpread(player, config) {
    if (player.isHuman && this.isScoped) return config.scopedSpread ?? config.spread;
    if (player.isHuman && config.stillFirstShotAccuracy && !player.isMoving && player.sprayPenalty <= 0.01) return 0;

    const movementSpread = player.isHuman && player.isMoving ? config.movingSpread ?? config.spread : config.spread;
    const spraySpread = (config.spraySpread ?? 0) * (player.sprayPenalty ?? 0);
    return movementSpread + spraySpread;
  }

  applyWeaponSpread(direction, spread) {
    const shot = direction.clone();
    if (spread <= 0) return shot.normalize();
    shot.x += (Math.random() - 0.5) * spread;
    shot.y += (Math.random() - 0.5) * spread;
    shot.z += (Math.random() - 0.5) * spread;
    return shot.normalize();
  }

  kickWeapon(key = this.currentWeaponKey) {
    if (!this.weapon) return;
    if (key === "sniper") {
      this.weaponPulseTimer = SHERIFF_PULSE_TIME * 1.35;
      this.weapon.position.z = -0.54;
      this.weapon.rotation.x = -0.16;
      this.playSniperShotSound();
      return;
    }
    this.weaponPulseTimer = SHERIFF_PULSE_TIME;
    this.weapon.position.z = -0.32;
    this.weapon.rotation.x = -0.18;
    this.playSheriffShotSound();
  }

  playWeaponDrawAnimation(key = this.currentWeaponKey) {
    if (!this.weapon) return;
    if (key === "sniper") {
      this.weaponDrawTimer = 0;
      return;
    }
    this.weaponDrawTimer = SHERIFF_DRAW_TIME;
    this.weaponInspectTimer = 0;
    this.weapon.position.set(0.55, -0.55, -0.28);
    this.weapon.rotation.set(0.32, -0.42, 0.28);
  }

  inspectWeapon() {
    if (!this.started || this.paused || this.gameOver || this.currentWeaponKey !== "rifle") return;
    this.weaponInspectTimer = SHERIFF_INSPECT_TIME;
    this.weaponPulseTimer = SHERIFF_PULSE_TIME;
    this.playSheriffInspectSound();
  }

  playSheriffShotSound() {
    try {
      this.audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.audioContext;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.24, now);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      master.connect(ctx.destination);

      const crack = ctx.createOscillator();
      crack.type = "square";
      crack.frequency.setValueAtTime(920, now);
      crack.frequency.exponentialRampToValueAtTime(120, now + 0.12);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.42, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      crack.connect(crackGain).connect(master);
      crack.start(now);
      crack.stop(now + 0.13);

      const hum = ctx.createOscillator();
      hum.type = "sawtooth";
      hum.frequency.setValueAtTime(180, now);
      hum.frequency.exponentialRampToValueAtTime(58, now + 0.28);
      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.18, now);
      humGain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      hum.connect(humGain).connect(master);
      hum.start(now);
      hum.stop(now + 0.34);

      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 900;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.22, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      noise.connect(filter).connect(noiseGain).connect(master);
      noise.start(now);
    } catch {
      // Audio is optional; some browsers block it until a user gesture.
    }
  }

  playSniperShotSound() {
    try {
      this.audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.audioContext;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.42, now);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      master.connect(ctx.destination);

      const boom = ctx.createOscillator();
      boom.type = "square";
      boom.frequency.setValueAtTime(78, now);
      boom.frequency.exponentialRampToValueAtTime(32, now + 0.28);
      const boomGain = ctx.createGain();
      boomGain.gain.setValueAtTime(0.55, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      boom.connect(boomGain).connect(master);
      boom.start(now);
      boom.stop(now + 0.38);

      const crack = ctx.createOscillator();
      crack.type = "sawtooth";
      crack.frequency.setValueAtTime(1400, now);
      crack.frequency.exponentialRampToValueAtTime(180, now + 0.16);
      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.34, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      crack.connect(crackGain).connect(master);
      crack.start(now);
      crack.stop(now + 0.22);

      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.18, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.6);
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 520;
      filter.Q.value = 0.8;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.32, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      noise.connect(filter).connect(noiseGain).connect(master);
      noise.start(now);
    } catch {
      // Audio is optional; some browsers block it until a user gesture.
    }
  }

  playSheriffInspectSound() {
    try {
      this.audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.audioContext;
      if (ctx.state === "suspended") ctx.resume();
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.16, now);
      master.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      master.connect(ctx.destination);

      for (let i = 0; i < 3; i++) {
        const ping = ctx.createOscillator();
        ping.type = "sine";
        ping.frequency.setValueAtTime(520 + i * 180, now + i * 0.055);
        ping.frequency.exponentialRampToValueAtTime(1040 + i * 220, now + i * 0.055 + 0.11);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + i * 0.055);
        gain.gain.linearRampToValueAtTime(0.16 - i * 0.03, now + i * 0.055 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
        ping.connect(gain).connect(master);
        ping.start(now + i * 0.055);
        ping.stop(now + i * 0.055 + 0.17);
      }

      const low = ctx.createOscillator();
      low.type = "triangle";
      low.frequency.setValueAtTime(90, now);
      low.frequency.exponentialRampToValueAtTime(42, now + 0.34);
      const lowGain = ctx.createGain();
      lowGain.gain.setValueAtTime(0.08, now);
      lowGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      low.connect(lowGain).connect(master);
      low.start(now);
      low.stop(now + 0.4);
    } catch {
      // Audio is optional; some browsers block it until a user gesture.
    }
  }

  spawnBullet(owner, position, direction, config = rifleConfig) {
    this.bullets.push(new Bullet(this, owner, position, direction, config));
  }

  sendMultiplayerShot(position, direction, weaponKey) {
    if (!this.multiplayerMode || !this.multiplayerLobby) return;
    this.sendSocketMessage({
      type: "shot",
      lobbyId: this.multiplayerLobby.id,
      playerId: this.multiplayerPlayerId,
      round: this.multiplayerRound,
      weaponKey,
      position: { x: position.x, y: position.y, z: position.z },
      direction: { x: direction.x, y: direction.y, z: direction.z }
    });
  }

  handleMultiplayerHit(hitPlayer, damage, zone, source) {
    const instantHeadshot = zone === "head" && source?.weaponConfig?.headshotInstantKill !== false;
    const finalDamage = instantHeadshot ? hitPlayer.hp : damage;

    if (hitPlayer === this.player) {
      this.player.takeDamage(finalDamage, zone, source);
      this.reportMultiplayerDamage(this.multiplayerPlayerId, finalDamage, zone, this.remotePlayerId);
      return;
    }

    if (hitPlayer === this.remotePlayer) {
      this.spawnDamageText(
        hitPlayer.position.clone().add(new THREE.Vector3(0, 2.35, 0)),
        instantHeadshot ? "HEADSHOT" : `-${finalDamage}`,
        zone === "head" ? "#ff3636" : zone === "legs" ? "#8fd5ff" : "#ffd166"
      );
      this.reportMultiplayerDamage(this.remotePlayerId, finalDamage, zone, this.multiplayerPlayerId);
    }
  }

  reportMultiplayerDamage(targetPlayerId, amount, zone, sourcePlayerId) {
    if (!this.multiplayerMode || !this.multiplayerLobby || !targetPlayerId || !sourcePlayerId) return;
    this.sendSocketMessage({
      type: "damage",
      lobbyId: this.multiplayerLobby.id,
      sourcePlayerId,
      targetPlayerId,
      round: this.multiplayerRound,
      amount,
      zone
    });
  }

  spawnDamageText(position, text, color) {
    const sprite = makeTextSprite(text, color);
    sprite.position.copy(position);
    this.floaters.push(sprite);
    this.scene.add(sprite);
  }

  hasLineOfSight(position, direction, distance, ignoredPlayers = []) {
    const raycaster = new THREE.Raycaster(position, direction, 0, distance);
    const solids = raycaster.intersectObjects(this.solidMeshes, false);
    if (solids.length > 0) return false;

    const hits = raycaster
      .intersectObjects(this.hitMeshes, false)
      .filter((hit) => !ignoredPlayers.includes(hit.object.userData.player));
    return hits.length > 0;
  }

  updatePickups(delta) {
    this.healItem.update(delta);

    for (const pad of this.boostPads) {
      for (const player of this.players) {
        if (player.alive && pad.touches(player)) player.boostTimer = BOOST_TIME;
      }
    }

    for (const ramp of this.trickshotRamps) {
      if (this.player.alive && ramp.touches(this.player)) ramp.launch(this.player);
    }

    if (this.healItem.touches(this.player)) {
      this.player.healFull();
      this.healItem.pickUp();
    }

    if (this.npc && this.healItem.touches(this.npc)) {
      this.npc.healFull();
      this.healItem.pickUp();
    }
  }

  updateBullets(delta) {
    for (const bullet of this.bullets) bullet.update(delta);
    this.bullets = this.bullets.filter((bullet) => bullet.alive);
  }

  updateFloaters(delta) {
    for (const floater of this.floaters) {
      floater.userData.life -= delta;
      floater.position.y += delta * 1.2;
      floater.material.opacity = clamp(floater.userData.life, 0, 1);
      floater.lookAt(this.camera.position);
      if (floater.userData.life <= 0) {
        this.scene.remove(floater);
        floater.material.map.dispose();
        floater.material.dispose();
      }
    }
    this.floaters = this.floaters.filter((floater) => floater.userData.life > 0);
  }

  updateCamera(delta = 0.016) {
    if (this.weapon) {
      this.weaponPulseTimer = Math.max(0, this.weaponPulseTimer - delta);
      this.weaponDrawTimer = Math.max(0, this.weaponDrawTimer - delta);
      this.weaponInspectTimer = Math.max(0, this.weaponInspectTimer - delta);
      const pulse = clamp(this.weaponPulseTimer / SHERIFF_PULSE_TIME, 0, 1);
      const draw = clamp(this.weaponDrawTimer / SHERIFF_DRAW_TIME, 0, 1);
      const inspect = clamp(this.weaponInspectTimer / SHERIFF_INSPECT_TIME, 0, 1);
      const inspectWave = Math.sin((1 - inspect) * Math.PI);
      const targetZ = this.currentWeaponKey === "sniper" ? -0.86 : -0.52;
      const drawOffsetX = this.currentWeaponKey === "sniper" ? 0 : draw * 0.22;
      const drawOffsetY = this.currentWeaponKey === "sniper" ? 0 : -draw * 0.18;
      const drawOffsetZ = this.currentWeaponKey === "sniper" ? 0 : draw * 0.18;
      const inspectOffsetX = this.currentWeaponKey === "sniper" ? 0 : inspectWave * 0.08;
      const inspectOffsetY = this.currentWeaponKey === "sniper" ? 0 : inspectWave * 0.05;
      this.weapon.position.x = THREE.MathUtils.lerp(this.weapon.position.x, (this.currentWeaponKey === "sniper" ? 0.38 : 0.32) + drawOffsetX + inspectOffsetX, 0.18);
      this.weapon.position.y = THREE.MathUtils.lerp(this.weapon.position.y, (this.currentWeaponKey === "sniper" ? -0.32 : -0.28) + drawOffsetY + inspectOffsetY, 0.18);
      this.weapon.position.z = THREE.MathUtils.lerp(this.weapon.position.z, targetZ + drawOffsetZ, 0.18);
      this.weapon.rotation.x = THREE.MathUtils.lerp(
        this.weapon.rotation.x,
        (this.currentWeaponKey === "sniper" ? -0.04 : -0.02) + draw * 0.26 - inspectWave * 0.16,
        0.16
      );
      this.weapon.rotation.y = THREE.MathUtils.lerp(this.weapon.rotation.y, -0.08 - draw * 0.22 + inspectWave * 0.32, 0.16);
      this.weapon.rotation.z = Math.sin(pulse * Math.PI) * 0.035 + draw * 0.22 - inspectWave * 0.28;
      this.weapon.visible = !this.isScoped;
      if (this.muzzleFlash) {
        this.muzzleFlash.material.opacity = pulse * 0.9;
        const scale = 1 + pulse * 1.6;
        this.muzzleFlash.scale.set(scale, scale, scale);
      }
    }
    const targetFov = this.isScoped ? SNIPER_CAMERA_FOV : DEFAULT_CAMERA_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.22);
      this.camera.updateProjectionMatrix();
    }
    const eye = this.player.getEyePosition();
    this.camera.position.copy(eye);
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0, "YXZ");
  }

  updateUI() {
    const playerRatio = clamp(this.player.hp / MAX_HP, 0, 1);
    this.playerHpFill.style.width = `${playerRatio * 100}%`;
    this.playerHpText.textContent = `${this.player.hp} / ${MAX_HP}`;
    const staminaRatio = clamp(this.stamina / MAX_STAMINA, 0, 1);
    this.staminaFill.style.width = `${staminaRatio * 100}%`;
    this.staminaText.textContent = `${Math.round(this.stamina)} / ${MAX_STAMINA}`;
    this.staminaFill.classList.toggle("empty", this.staminaLocked);

    if (this.player.boostTimer > 0) {
      this.boostStatus.textContent = `Speed boost ${this.player.boostTimer.toFixed(1)}s`;
    } else {
      this.boostStatus.textContent = "";
    }
    this.updateWeaponBars();
  }

  endGame(message) {
    this.gameOver = true;
    this.mouseDown = false;
    this.rightMouseDown = false;
    this.updateScopeState();
    this.keys.clear();
    this.winnerText.textContent = message;
    this.gameOverOverlay.classList.remove("hidden");
    if (document.pointerLockElement) document.exitPointerLock();
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const delta = Math.min(this.clock.getDelta(), 0.05);

    if (this.started && !this.paused && !this.gameOver) {
      this.updateCountdown(delta);
      this.handlePlayerInput(delta);
      if (this.npc) this.npc.updateAI(delta);
      this.updatePickups(delta);
      this.updateBullets(delta);
      this.updateReload(delta);
      this.updateMultiplayer(delta);
      this.updateRemoteInterpolation(delta);

      for (const player of this.players) {
        if (this.multiplayerMode && player === this.remotePlayer) {
          player.fireCooldown = Math.max(0, player.fireCooldown - delta);
          player.updateMesh();
        } else {
          player.update(delta);
        }
      }
      this.updateFloaters(delta);
      this.updateCamera(delta);
      this.updateUI();
    } else {
      if (this.multiplayerMode && this.multiplayerLobby) this.updateMultiplayer(delta);
      this.updateFloaters(delta);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new Game();

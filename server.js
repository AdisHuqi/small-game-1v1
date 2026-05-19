const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { WebSocketServer, WebSocket } = require("ws");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ profiles: {}, lobbies: {} }, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
}

function writeDb(db) {
  ensureDb();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function sendJson(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(value));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error("Body too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

function safeFilePath(urlPath) {
  const requested = urlPath === "/" ? "/index.html" : urlPath;
  const cleanPath = path.normalize(decodeURIComponent(requested)).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT, cleanPath);
  return fullPath.startsWith(ROOT) ? fullPath : null;
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath);
  res.writeHead(200, {
    "Content-Type": contentTypes[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  fs.createReadStream(filePath).pipe(res);
}

function cleanProfile(settings) {
  return {
    gameTitle: String(settings.gameTitle || "Oval Arena FPS").slice(0, 28),
    username: String(settings.username || "Player").slice(0, 16),
    sensitivityMultiplier: Math.max(0.5, Math.min(2.5, Number(settings.sensitivityMultiplier) || 1)),
    scopeSensitivityMultiplier: Math.max(0.2, Math.min(2, Number(settings.scopeSensitivityMultiplier) || 1)),
    fullscreenEnabled: Boolean(settings.fullscreenEnabled),
    keybinds: settings.keybinds && typeof settings.keybinds === "object" ? settings.keybinds : {},
    updatedAt: new Date().toISOString()
  };
}

function makeLobbyCode(lobbies) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!lobbies[code]) return code;
  }
  return String(Date.now()).slice(-6);
}

function cleanPlayerName(name) {
  return String(name || "Player").slice(0, 16);
}

function makeLobbyPlayer(body, slot) {
  return {
    id: String(body.playerId || crypto.randomUUID()),
    name: cleanPlayerName(body.playerName || body.name),
    slot,
    hp: 150,
    alive: true,
    state: null,
    lastSeen: Date.now()
  };
}

function ensureLobbyScores(lobby) {
  lobby.scores ||= {};
  for (const player of Object.values(lobby.players || {})) {
    const score = Number(lobby.scores[player.id]);
    lobby.scores[player.id] = Number.isFinite(score) ? score : 0;
  }
  return lobby.scores;
}

function awardRoundWin(lobby, playerId) {
  const scores = ensureLobbyScores(lobby);
  scores[playerId] = (Number(scores[playerId]) || 0) + 1;
}

function publicLobby(lobby) {
  const scores = ensureLobbyScores(lobby);
  return {
    id: lobby.id,
    name: lobby.name,
    hostPlayerId: lobby.hostPlayerId,
    round: lobby.round || 1,
    restartVotes: Object.keys(lobby.restartVotes || {}),
    players: Object.values(lobby.players || {}),
    scores,
    events: lobby.events || [],
    createdAt: lobby.createdAt
  };
}

function sendSocket(socket, message) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function broadcastLobby(wss, lobbyId, message, exceptSocket = null) {
  for (const client of wss.clients) {
    if (client !== exceptSocket && client.lobbyId === lobbyId) sendSocket(client, message);
  }
}

function prepareLobby(lobby) {
  if (!lobby) return null;
  if (Array.isArray(lobby.players)) lobby.players = {};
  lobby.players ||= {};
  lobby.events ||= [];
  lobby.round ||= 1;
  lobby.restartVotes ||= {};
  ensureLobbyScores(lobby);
  return lobby;
}

function createLobby(db, body) {
  const lobbyId = makeLobbyCode(db.lobbies);
  const player = makeLobbyPlayer(body, 0);
  db.lobbies[lobbyId] = {
    id: lobbyId,
    name: String(body.name || "Friend Lobby").slice(0, 24),
    hostProfileId: String(body.hostProfileId || ""),
    hostPlayerId: player.id,
    round: 1,
    restartVotes: {},
    players: { [player.id]: player },
    scores: { [player.id]: 0 },
    events: [],
    createdAt: new Date().toISOString()
  };
  return { lobby: db.lobbies[lobbyId], player };
}

function joinLobby(lobby, body) {
  const playerId = String(body.playerId || crypto.randomUUID());
  let player = lobby.players[playerId];
  if (!player) {
    const playerCount = Object.keys(lobby.players).length;
    if (playerCount >= 2) {
      const error = new Error("Lobby is full");
      error.status = 409;
      throw error;
    }
    player = makeLobbyPlayer({ ...body, playerId }, playerCount);
    lobby.players[player.id] = player;
  }
  ensureLobbyScores(lobby);
  player.name = cleanPlayerName(body.playerName || body.name);
  player.lastSeen = Date.now();
  return player;
}

function resetLobby(lobby) {
  lobby.round += 1;
  lobby.events = [];
  lobby.restartVotes = {};
  for (const lobbyPlayer of Object.values(lobby.players)) {
    lobbyPlayer.hp = 150;
    lobbyPlayer.alive = true;
    lobbyPlayer.state = null;
    lobbyPlayer.lastSeen = Date.now();
  }
}

function voteRestart(lobby, playerId) {
  lobby.restartVotes ||= {};
  lobby.restartVotes[playerId] = Date.now();
  const playerIds = Object.keys(lobby.players || {});
  const needed = Math.max(1, playerIds.length);
  const ready = playerIds.filter((id) => lobby.restartVotes[id]).length;
  if (ready >= needed) {
    resetLobby(lobby);
    return { reset: true, ready, needed };
  }
  return { reset: false, ready, needed };
}

async function handleApi(req, res, url) {
  const db = readDb();
  const profileMatch = url.pathname.match(/^\/api\/profiles\/([^/]+)$/);
  if (profileMatch && req.method === "GET") {
    const profileId = profileMatch[1];
    return sendJson(res, 200, { profile: db.profiles[profileId] || null });
  }

  if (profileMatch && req.method === "PUT") {
    const profileId = profileMatch[1];
    const body = await readBody(req);
    db.profiles[profileId] = cleanProfile(body);
    writeDb(db);
    return sendJson(res, 200, { ok: true, profile: db.profiles[profileId] });
  }

  if (url.pathname === "/api/lobbies" && req.method === "GET") {
    return sendJson(res, 200, { lobbies: Object.values(db.lobbies) });
  }

  if (url.pathname === "/api/lobbies" && req.method === "POST") {
    const body = await readBody(req);
    const lobbyId = makeLobbyCode(db.lobbies);
    const player = makeLobbyPlayer(body, 0);
    db.lobbies[lobbyId] = {
      id: lobbyId,
      name: String(body.name || "Friend Lobby").slice(0, 24),
      hostProfileId: String(body.hostProfileId || ""),
      hostPlayerId: player.id,
      round: 1,
      restartVotes: {},
      players: { [player.id]: player },
      scores: { [player.id]: 0 },
      events: [],
      createdAt: new Date().toISOString()
    };
    writeDb(db);
    console.log(`Created lobby ${lobbyId} for ${player.name}`);
    return sendJson(res, 201, { lobby: publicLobby(db.lobbies[lobbyId]), playerId: player.id });
  }

  const lobbyMatch = url.pathname.match(/^\/api\/lobbies\/(\d{6})(?:\/([^/]+))?$/);
  if (lobbyMatch) {
    const lobbyId = lobbyMatch[1];
    const action = lobbyMatch[2] || "";
    const lobby = db.lobbies[lobbyId];
    if (!lobby) return sendJson(res, 404, { error: "Lobby not found" });
    if (Array.isArray(lobby.players)) lobby.players = {};
    lobby.players ||= {};
    lobby.events ||= [];
    lobby.round ||= 1;
    lobby.restartVotes ||= {};

    if (!action && req.method === "GET") {
      return sendJson(res, 200, { lobby: publicLobby(lobby) });
    }

    if (action === "join" && req.method === "POST") {
      const body = await readBody(req);
      const playerId = String(body.playerId || crypto.randomUUID());
      let player = lobby.players[playerId];
      if (!player) {
        const playerCount = Object.keys(lobby.players).length;
        if (playerCount >= 2) return sendJson(res, 409, { error: "Lobby is full" });
        player = makeLobbyPlayer({ ...body, playerId }, playerCount);
        lobby.players[player.id] = player;
      }
      player.name = cleanPlayerName(body.playerName || body.name);
      player.lastSeen = Date.now();
      writeDb(db);
      console.log(`Player ${player.name} joined lobby ${lobbyId}`);
      return sendJson(res, 200, { lobby: publicLobby(lobby), playerId: player.id });
    }

    if (action === "state" && req.method === "POST") {
      const body = await readBody(req);
      const player = lobby.players[String(body.playerId || "")];
      if (!player) return sendJson(res, 403, { error: "Player is not in this lobby" });
      if (Number(body.round || 1) !== lobby.round) return sendJson(res, 200, { lobby: publicLobby(lobby) });
      player.name = cleanPlayerName(body.playerName || body.name);
      player.lastSeen = Date.now();
      player.state = body.state && typeof body.state === "object" ? body.state : player.state;
      lobby.events = lobby.events.filter((event) => Date.now() - event.createdAt < 5000);
      writeDb(db);
      return sendJson(res, 200, { lobby: publicLobby(lobby) });
    }

    if (action === "reset" && req.method === "POST") {
      const body = await readBody(req);
      const player = lobby.players[String(body.playerId || "")];
      if (!player) return sendJson(res, 403, { error: "Player is not in this lobby" });
      const vote = voteRestart(lobby, player.id);
      writeDb(db);
      if (vote.reset) console.log(`Reset lobby ${lobbyId} to round ${lobby.round}`);
      return sendJson(res, 200, { lobby: publicLobby(lobby), reset: vote.reset, ready: vote.ready, needed: vote.needed });
    }

    if (action === "shot" && req.method === "POST") {
      const body = await readBody(req);
      const player = lobby.players[String(body.playerId || "")];
      if (!player) return sendJson(res, 403, { error: "Player is not in this lobby" });
      if (Number(body.round || 1) !== lobby.round) return sendJson(res, 200, { ignored: true });
      const event = {
        id: crypto.randomUUID(),
        type: "shot",
        playerId: player.id,
        weaponKey: body.weaponKey === "sniper" ? "sniper" : "rifle",
        position: body.position,
        direction: body.direction,
        createdAt: Date.now()
      };
      lobby.events.push(event);
      writeDb(db);
      return sendJson(res, 200, { event });
    }

    if (action === "damage" && req.method === "POST") {
      const body = await readBody(req);
      const source = lobby.players[String(body.sourcePlayerId || "")];
      const target = lobby.players[String(body.targetPlayerId || "")];
      if (!source || !target) return sendJson(res, 403, { error: "Invalid damage players" });
      if (Number(body.round || 1) !== lobby.round) return sendJson(res, 200, { lobby: publicLobby(lobby), ignored: true });
      const amount = Math.max(0, Math.min(150, Number(body.amount) || 0));
      if (!target.alive) return sendJson(res, 200, { lobby: publicLobby(lobby), ignored: true });
      target.hp = Math.max(0, target.hp - amount);
      target.alive = target.hp > 0;
      if (!target.alive) awardRoundWin(lobby, source.id);
      lobby.events.push({
        id: crypto.randomUUID(),
        type: "damage",
        sourcePlayerId: source.id,
        targetPlayerId: target.id,
        amount,
        zone: String(body.zone || "body"),
        hp: target.hp,
        createdAt: Date.now()
      });
      writeDb(db);
      return sendJson(res, 200, { lobby: publicLobby(lobby) });
    }
  }

  return sendJson(res, 404, { error: "API route not found" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);

    let filePath = safeFilePath(url.pathname);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const acceptsHtml = String(req.headers.accept || "").includes("text/html");
      const indexPath = path.join(ROOT, "index.html");
      if (acceptsHtml && fs.existsSync(indexPath)) return serveFile(res, indexPath);

      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      });
      return res.end("Not found");
    }

    return serveFile(res, filePath);
  } catch (error) {
    sendJson(res, 500, { error: error.message || "Server error" });
  }
});

const wss = new WebSocketServer({ server });

wss.on("connection", (socket) => {
  socket.isAlive = true;
  socket.on("pong", () => {
    socket.isAlive = true;
  });

  socket.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return sendSocket(socket, { type: "error", error: "Invalid WebSocket message" });
    }

    try {
      const db = readDb();
      db.lobbies ||= {};
      const requestId = message.requestId;

      if (message.type === "createLobby") {
        const { lobby, player } = createLobby(db, message);
        writeDb(db);
        socket.lobbyId = lobby.id;
        socket.playerId = player.id;
        console.log(`Created lobby ${lobby.id} for ${player.name} via WebSocket`);
        return sendSocket(socket, { type: "lobbyCreated", requestId, lobby: publicLobby(lobby), playerId: player.id });
      }

      const lobbyId = String(message.lobbyId || "");
      const lobby = prepareLobby(db.lobbies[lobbyId]);
      if (!lobby) return sendSocket(socket, { type: "error", requestId, error: "Lobby not found" });

      if (message.type === "joinLobby") {
        const player = joinLobby(lobby, message);
        writeDb(db);
        socket.lobbyId = lobby.id;
        socket.playerId = player.id;
        console.log(`Player ${player.name} joined lobby ${lobby.id} via WebSocket`);
        sendSocket(socket, { type: "joinedLobby", requestId, lobby: publicLobby(lobby), playerId: player.id });
        return broadcastLobby(wss, lobby.id, { type: "lobbyUpdate", lobby: publicLobby(lobby) }, socket);
      }

      const player = lobby.players[String(message.playerId || socket.playerId || "")];
      if (!player) return sendSocket(socket, { type: "error", requestId, error: "Player is not in this lobby" });
      socket.lobbyId = lobby.id;
      socket.playerId = player.id;

      if (message.type === "playerState") {
        if (Number(message.round || 1) !== lobby.round) {
          return sendSocket(socket, { type: "lobbyUpdate", lobby: publicLobby(lobby) });
        }
        player.name = cleanPlayerName(message.playerName || player.name);
        player.lastSeen = Date.now();
        player.state = message.state && typeof message.state === "object" ? message.state : player.state;
        lobby.events = lobby.events.filter((event) => Date.now() - event.createdAt < 5000);
        writeDb(db);
        return broadcastLobby(wss, lobby.id, { type: "lobbyUpdate", lobby: publicLobby(lobby) }, socket);
      }

      if (message.type === "shot") {
        if (Number(message.round || 1) !== lobby.round) return;
        const event = {
          id: crypto.randomUUID(),
          type: "shot",
          playerId: player.id,
          weaponKey: message.weaponKey === "sniper" ? "sniper" : "rifle",
          position: message.position,
          direction: message.direction,
          createdAt: Date.now()
        };
        lobby.events.push(event);
        writeDb(db);
        return broadcastLobby(wss, lobby.id, { type: "shot", event }, socket);
      }

      if (message.type === "damage") {
        if (Number(message.round || 1) !== lobby.round) {
          return sendSocket(socket, { type: "lobbyUpdate", lobby: publicLobby(lobby) });
        }
        const source = lobby.players[String(message.sourcePlayerId || "")];
        const target = lobby.players[String(message.targetPlayerId || "")];
        if (!source || !target) return sendSocket(socket, { type: "error", requestId, error: "Invalid damage players" });
        const amount = Math.max(0, Math.min(150, Number(message.amount) || 0));
        if (!target.alive) return sendSocket(socket, { type: "lobbyUpdate", lobby: publicLobby(lobby) });
        target.hp = Math.max(0, target.hp - amount);
        target.alive = target.hp > 0;
        if (!target.alive) awardRoundWin(lobby, source.id);
        const event = {
          id: crypto.randomUUID(),
          type: "damage",
          sourcePlayerId: source.id,
          targetPlayerId: target.id,
          amount,
          zone: String(message.zone || "body"),
          hp: target.hp,
          createdAt: Date.now()
        };
        lobby.events.push(event);
        writeDb(db);
        return broadcastLobby(wss, lobby.id, { type: "lobbyUpdate", lobby: publicLobby(lobby) });
      }

      if (message.type === "resetRound") {
        const vote = voteRestart(lobby, player.id);
        writeDb(db);
        if (vote.reset) {
          console.log(`Reset lobby ${lobby.id} to round ${lobby.round} via WebSocket`);
          return broadcastLobby(wss, lobby.id, { type: "lobbyReset", requestId, lobby: publicLobby(lobby) });
        }
        broadcastLobby(wss, lobby.id, { type: "restartVote", lobby: publicLobby(lobby), ready: vote.ready, needed: vote.needed });
        return sendSocket(socket, {
          type: "restartPending",
          requestId,
          lobby: publicLobby(lobby),
          ready: vote.ready,
          needed: vote.needed
        });
      }
    } catch (error) {
      sendSocket(socket, { type: "error", requestId: message?.requestId, error: error.message || "WebSocket server error" });
    }
  });
});

setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, 30000);

server.listen(PORT, () => {
  console.log(`Oval Arena FPS backend running at http://localhost:${PORT}/`);
});

![Illustrated overhead view of two players circling the arena](media/project-cover.gif)

# Oval Arena FPS

A first-person arena game you can play in a browser or an Electron desktop client. Practice in training mode or create a private lobby and share its six-digit code with another player.

## Play locally

Install Node.js, then run these commands from the repository root.

```sh
npm ci
npm start
```

Open [the local arena](http://localhost:3000). To play together, both players need to connect to the same running server.

## Inside the project

- [Browser client](script.js) handles the arena, controls and game interface.
- [Multiplayer server](server.js) manages lobbies and exchanges game updates over WebSockets.
- [Desktop client](electron/main.js) wraps the game in Electron. Use `npm run desktop` to launch it or `npm run build:desktop` to build the Windows installer.

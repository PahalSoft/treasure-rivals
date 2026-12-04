# 🗺️ Treasure Rivals

**Play now: https://treasure.pahalsoft.com**

A 3D two-team treasure race for the browser. Two leaders, two crews of five, one buried treasure. Play in five worlds: jungle, seashore, 🌋 volcano (lava river, eruptions, lava panthers), ❄️ snowy pass (blizzards, snow leopards) or 🏜️ desert (sandstorms, cacti, desert lions).

## How to play

- Each crew has 5 members: 👑 Leader, 🧗 Climber, 🛶 Rafter, ⚔️ Fighter and 🔭 Scout.
- Your treasure map is torn. Visit 2 glowing 💎 shrines to collect the missing pieces. With all 3 pieces the red X appears.
- Tap 🎲 to roll, then tap a glowing square (tap again to march).
- Adventures: raft the river, climb the cliffs, cross wobbly rope bridges and fight bandits, using tap/swipe mini-games.
- Watch out for 🐅 tigers, 🐊 crocodiles, quicksand, storms, night, tides and the rival's hidden traps.
- Open 📦 crates for gear: rope, medkit, machete, logs, torch, compass and traps.
- Dig up the chest and carry it home to your camp ⛺. If the rival beats you in a fight, they steal it.

**Adventure Campaign:** sail to 13 islands across five worlds (fog, storms, endless night, tiger ridges, crocodile deltas, swamp fever, and a race against a volcano, a frozen pass, scorching dunes and Mount Ember). Earn up to 3 ⭐ per island and unlock starting gear, a golden flag, a torch and a trap.

Modes: vs computer (Easy / Normal / Hard), 2 players on one screen, or **🌐 Online**: one player creates a room and sends the 5-letter code (or invite link) to a friend on another device. Works with touch (drag, pinch, tap, swipe), mouse and keyboard.

## Run it locally

The game loads 3D models, so open it through a local web server rather than as a file:

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765 in your browser.

## Project layout

- `index.html`: page, HUD and styles
- `game.js`: the whole game (three.js scene, map generation, crews, animals, mini-games, AI, sound)
- `assets/`: soldier and animal models, water texture
- `vendor/`: three.js r160 and the add-ons it uses
- `server/`: Firebase Realtime Database rules for the online relay (deploy with `firebase deploy --only database` from this folder)
- `classic-2d.html`: the earlier 2D version
- `screenshots/`: screenshots and icon images

## Online play

Online games go through a small Firebase Realtime Database relay (project `treasure-rivals-game`, region asia-southeast1). Each room lives at `rooms/<CODE>`; the host deletes it when the game ends. The player whose turn it is runs that turn and sends the moves, the log and the final game state to the other screen.

## Credits

- 3D engine: [three.js](https://threejs.org) r160 (MIT).
- Soldier model: three.js examples.
- Animals (CC0): see [assets/animals/CREDITS.txt](assets/animals/CREDITS.txt).

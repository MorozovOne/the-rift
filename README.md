# The Rift

A browser game where the city is made to be broken. Cut a tower along any line you draw, crush it into a ball, hang it in the air, then turn time back. Alone in four strange worlds, or online against up to six others in one city block.

![The Rift, a frame from the game](docs/the-rift.jpg)

**Play it: https://facets-games.vercel.app/the-rift/**

It needs a browser with WebGPU: Chrome or Edge, or a recent Safari.

## What is inside

- Real destruction: every wall is a convex solid that can be cut, shattered and pressed, and every shard is a body in the physics engine. Nothing is broken in advance.
- Time goes back: all changes of the world are remembered, so it can be rewound.
- Online matches for 2 to 7 players: one player's computer counts the world, the others mirror it. What travels is not the shape of the shards but the recipe of the break, and each computer makes the same shards from it.
- Direct lines between players (WebRTC) with a small room server as the meeting place and the fallback. Text and voice chat.
- Everything is drawn with [three.js](https://threejs.org) (WebGPU, TSL); physics is [Rapier](https://rapier.rs).

## Run it

```sh
npm install
npm start          # the game at http://127.0.0.1:5180/the-rift/ and the room server for online matches
npm run wifi       # for friends on the same Wi-Fi
npm test
```

The recordings of stone, glass and fire are not in this repository: they come from the Sonniss #GameAudioGDC bundles, whose licence lets a game use them but does not let the files be given out on their own. Without them the game runs with far fewer sounds. The hosted version has them all.

## Where to look

| | |
|---|---|
| `games/the-rift/hull.js`, `matter.js` | cutting and shattering solids, the world of pieces, turning time back |
| `sync.js` | how the world stays the same on every computer |
| `net.js`, `direct.js`, `rooms.mjs` | connections, direct lines, the room server |
| `spells.js`, `arts.js`, `kit.js` | powers and their prices |
| `show.js`, `packs.js`, `fx.js` | drawing thousands of pieces in a few calls |
| `district.js` | the city block |

## Credits

- Motion: 100STYLE Dataset by Ian Mason, Sebastian Starke and Taku Komura, https://zenodo.org/records/8127870, CC BY 4.0 (changed: moved to our own skeleton and cut into clips). CMU Graphics Lab Motion Capture Database: the data used in this project was obtained from mocap.cs.cmu.edu; the database was created with funding from NSF EIA-0196217. Universal Animation Library by Quaternius, CC0.
- Body, skin and some of the clothes: MakeHuman and MPFB community, CC0.
- Surfaces: [Poly Haven](https://polyhaven.com), CC0.
- Voice: synthetic, Kokoro-82M, Apache 2.0. No real person speaks.

## Licence

The code is under the [MIT licence](LICENSE). The assets are not covered by it: they keep the licences listed in the credits above (CC0, CC BY 4.0 for the 100STYLE motion, the CMU terms).

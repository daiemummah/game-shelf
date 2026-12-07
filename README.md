# Game Shelf

Eight two-player games, one room link and a running scoreboard. [Play Game Shelf](https://game.shelfs.workers.dev/).

## Play with a friend

1. Open the shelf and choose **Create room**.
2. Send the invitation link to a friend. They open it and choose **Join room**.
3. Pick a game together. Blue and Orange keep their colors across the shelf. **Play again** keeps the current game's score. **Choose another game** starts a fresh game scorecard while carrying the room total forward.

| Game | How to win |
| --- | --- |
| [Tic-tac-toe](src/games/tic-tac-toe.js) | Make a line of three. |
| [Connect Four](src/games/connect-four.js) | Connect four discs horizontally, vertically or diagonally. |
| [Chess](src/games/chess.js) | Checkmate the opposing king. |
| [Tile Match](src/games/tile-match.js) | Find eight matching pairs. |
| [Time Guess](src/games/time-guess.js) | Stop your hidden stopwatch closest to the target. |
| [Reaction Race](src/games/reaction-race.js) | Tap fastest after green. A false start gives the opponent the point. |
| [Rock Paper Scissors](src/games/rock-paper-scissors.js) | Choose within three seconds. Win three throws to earn a room point. |
| [Math Sprint](src/games/math-sprint.js) | Choose the correct number or equivalent expression faster on your device. First to five wins the match. |

Both players vote on rematches, returning to the shelf, and resetting scores. Settings also controls sound and the light/dark theme. Chess supports resignation, draw offers, and move-by-move review after a game.

## Run locally

Install a current Node.js LTS release (22.12 or newer) and clone this repository. From its directory run:

```sh
npm test
npm run dev
```

Open the local address printed by Wrangler. Use two different browser profiles to test both seats. Wrangler uses a local D1 database by default. Creating a room initializes the tables for shared play.

## Repository layout

- [src/games/](src/games/) holds a named module for each of the eight games. The game table above links directly to each module.
- [src/shared/](src/shared/) contains the reusable grid, timer, and simultaneous-choice match code, along with the shared styles and sound.
- [src/shelf/](src/shelf/) contains the game catalog, library screen, and shared-room storage.
- [src/worker.js](src/worker.js) routes page requests and player actions. The bundled chess rules engine lives in [src/vendor/](src/vendor/).
- **test/routes.test.js** checks the shelf and all eight game pages using Node's built-in test runner.
- **wrangler.jsonc** identifies the deployed Worker and its D1 binding, `DB`. Player identities, scores and room contents live outside Git.

## Shipping changes

Make future changes in GitHub, test them, and merge them into `main`. Cloudflare Workers Builds can deploy the branch to the existing `game` Worker. Edits made directly in Cloudflare's editor need a matching Git commit to appear in the repository.

See [Contributing](CONTRIBUTING.md) for the two-player test checklist.

## License and credits

Game Shelf’s original code and documentation use the [MIT License](LICENSE). The bundled chess.js engine uses the BSD 2-Clause license. Its original copyright notices and redistribution terms are in [Third-party notices](THIRD_PARTY_NOTICES.md).

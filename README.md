# Game Shelf

Twenty two-player games, one room link and a running scoreboard. [Play Game Shelf](https://game.shelfs.workers.dev/).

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
| [Angle Guesser](src/games/angle-guesser.js) | Estimate the marked angle. Closest guess earns one room point. Accuracy is 100% minus the percentage error, with a minimum of 0%. |
| [Pinpoint](src/games/pinpoint.js) | Remember a target for two seconds. Place the closest pin three times to win. |
| [Bridgewrights](src/games/bridgewrights.js) | Lay shared bridge tiles across the river to link your two docks. |
| [Quoridor Sprint](src/games/quoridor-sprint.js) | Race to the opposite edge. Move your pawn or spend one of four walls to slow your friend. |
| [Last Lantern](src/games/last-lantern.js) | Take one or more lights from a single row. Leave the last lantern for your friend. |
| [Ricochet Putt](src/games/ricochet-putt.js) | Aim and bank shots around three miniature greens. Fewest total strokes wins. |
| [Mini Battleship](src/games/mini-battleship.js) | Hide three ships on a 6×6 sea. Take turns firing and sink the opposing fleet. |
| [Dots and Boxes](src/games/dots-and-boxes.js) | Connect two dots. Close a box to claim it and take another turn. |
| [Codebreaker Duel](src/games/codebreaker-duel.js) | Crack a four-symbol code with clues for exact and misplaced symbols. |
| [Roll or Bank](src/games/roll-or-bank.js) | Roll to build your total or bank it. A one busts the turn. Highest score after five turns each wins. |
| [Treasure Split](src/games/treasure-split.js) | Hide ten coins across three islands. Win more islands than your friend. |
| [Pattern Relay](src/games/pattern-relay.js) | Watch a growing sequence and repeat it. The longer correct sequence wins. |

Choose a game to invite your friend. Accepting starts the match on both screens. Each player can return to the shelf independently after a match. Ending an unfinished match, starting a rematch, and resetting scores require agreement. Settings also controls sound and the light/dark theme. Chess supports resignation, draw offers, and move-by-move review after a game.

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

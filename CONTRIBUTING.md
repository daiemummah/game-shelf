# Contributing to Game Shelf

Start a branch for each change and describe what players will experience in the pull request. Include the steps you used to test it and a screenshot for visible changes.

## Check a change

1. Run `npm test` and start the shelf with `npm run dev`.
2. Create a room and join it from a second browser profile. Check both player colors and that either seat can select a game.
3. Play through a win and, where supported, a draw. Verify both screens agree and exactly one room point is awarded for a win.
4. Start a rematch, switch games, then return. Check the game scorecard resets on re-entry and the room total persists.
5. For timed games, test keyboard and touch input. For hidden-choice games, check what the waiting player sees before both submissions arrive.

When adding a game, update the shelf catalog, its route test, and the game list in the README. Preserve existing room records and the bundled chess engine's license notices.

## Code, art, and sound

Submit changes you wrote or have permission to contribute under the project's MIT license. For third-party code or assets, identify the source and license in your pull request, retain the required notices, and update [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Flag material with unclear permission before including it.

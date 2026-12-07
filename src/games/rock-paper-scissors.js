const beats = { Rock: "Scissors", Scissors: "Paper", Paper: "Rock" };
export const validHand = (value) => Object.hasOwn(beats, value);
export const blueBeatsOrange = (blue, orange) => beats[blue] === orange;

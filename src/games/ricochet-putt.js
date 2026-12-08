const courses = [
  { name: "The First Green", tee: [18, 50], cup: [140, 50], rails: [] },
  { name: "Dogleg", tee: [18, 72], cup: [137, 23], rails: [[78, 44, 86, 99]] },
  {
    name: "The Narrows",
    tee: [17, 50],
    cup: [142, 50],
    rails: [
      [56, 0, 63, 56],
      [96, 45, 103, 100],
    ],
  },
];
const radius = 2.2;
function solid(x, y, rails) {
  return (
    x < radius ||
    x > 160 - radius ||
    y < radius ||
    y > 100 - radius ||
    rails.some(
      ([l, t, r, b]) =>
        x > l - radius && x < r + radius && y > t - radius && y < b + radius,
    )
  );
}
export function stroke(course, start, aim) {
  let [x, y] = start;
  let vx = (aim[0] / 100) * 2.1,
    vy = (aim[1] / 100) * 2.1;
  const track = [[x, y]];
  let sunk = false;
  for (let i = 0; i < 600 && Math.hypot(vx, vy) > 0.018; i++) {
    if (solid(x + vx, y, course.rails)) vx *= -0.82;
    else x += vx;
    if (solid(x, y + vy, course.rails)) vy *= -0.82;
    else y += vy;
    if (Math.hypot(x - course.cup[0], y - course.cup[1]) < 4.2) {
      [x, y] = course.cup;
      sunk = true;
      break;
    }
    vx *= 0.99;
    vy *= 0.99;
    if (i % 7 === 0) track.push([+x.toFixed(2), +y.toFixed(2)]);
  }
  track.push([+x.toFixed(2), +y.toFixed(2)]);
  return { track, sunk };
}
export const putt = {
  initial: () => ({
    hole: 0,
    balls: [...Array(2)].map(() => courses[0].tee),
    totals: [0, 0],
    sunk: [false, false],
    last: null,
    shots: 0,
  }),
  move(s, p, a, v) {
    if (
      a !== "putt" ||
      s.turn !== p ||
      s.sunk[p] ||
      !Array.isArray(v) ||
      v.length !== 2 ||
      !v.every(Number.isInteger) ||
      Math.hypot(...v) > 101 ||
      Math.hypot(...v) < 1
    )
      return false;
    const { track, sunk } = stroke(courses[s.hole], s.balls[p], v);
    s.balls[p] = track.at(-1);
    s.sunk[p] = sunk;
    s.totals[p]++;
    s.shots++;
    s.last = { track, p, hole: s.hole, sunk };
    if (s.sunk.every(Boolean)) {
      if (s.hole === 2)
        s.winner =
          s.totals[0] === s.totals[1]
            ? "draw"
            : Number(s.totals[1] < s.totals[0]);
      else {
        s.hole++;
        s.balls = [courses[s.hole].tee, courses[s.hole].tee];
        s.sunk = [false, false];
        s.turn = 1 - p;
      }
    } else if (!s.sunk[1 - p]) s.turn = 1 - p;
    return true;
  },
  view(s) {
    return {
      hole: s.hole,
      course: courses[s.hole],
      balls: s.balls,
      totals: s.totals,
      sunk: s.sunk,
      last: s.last,
      shots: s.shots,
    };
  },
};

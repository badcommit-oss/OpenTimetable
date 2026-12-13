// Synthetic schools with a constructive solution: subject n can use slots 3n to 3n+2.
// The cyclic teacher assignment is a permutation of the classes for each subject.
function school(classes, subjects = 10, constrained = false) {
  const periods = [], courses = [], blocks = [];
  const id = s => 'D' + (s % 5) + 'P' + Math.floor(s / 5);
  for (let d = 0; d < 5; d++) {
    for (let i = 0; i < 6; i++) {
      const hour = 8 + i + (i >= 3 ? 1 : 0);
      periods.push([id(i * 5 + d), 'Day ' + d, hour + ':00', (hour + 1) + ':00', 'LESSON']);
    }
    periods.push(['B' + d, 'Day ' + d, '11:00', '12:00', 'BREAK']);
  }
  for (let c = 0; c < classes; c++) {
    for (let n = 0; n < subjects; n++) {
      const fixed = constrained && n === c % subjects;
      const slots = fixed ? [0, 1, 2].map(j => id(3 * n + j)).join(', ') : '';
      courses.push(['C' + c, 'S' + n, 'T' + ((c + n) % classes), '3', slots, fixed ? 'X' : '']);
    }
    if (constrained && subjects < 10) {
      blocks.push(['CLASS', 'C' + c, id(29)], ['TEACHER', 'T' + c, id(28)]);
    }
  }
  return { periods, courses, blocks };
}
module.exports = school;

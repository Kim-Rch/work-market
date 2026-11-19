import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const file = fileURLToPath(new URL('../cat-pop.webm', import.meta.url));
const width = 660, height = 432, frameSize = width * height;
const frames = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-an', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], {maxBuffer: 64 * 1024 * 1024});
const count = frames.length / frameSize;
assert.ok(Number.isInteger(count) && count > 60);
const difference = (a, b) => {
  let total = 0;
  // Measure the area above the box including the cat and its effects.
  for (let y = 35; y < 280; y++) for (let x = 175; x < 465; x++) {
    const i = y * width + x;
    total += Math.abs(frames[a * frameSize + i] - frames[b * frameSize + i]);
  }
  return total / (245 * 290);
};
const reveal = difference(0, count - 1);
console.log({count, reveal});
assert.ok(reveal > 6, 'The cat should stay out of the box at the end');
assert.ok(difference(0, 5) < .5, 'The clip should begin with the cat hidden');
assert.ok(difference(count - 1, count - 6) < .5, 'The final welcome pose should hold still');

const forehead = frame => {
  for (let y = 42; y < 225; y++) {
    let dark = 0;
    for (let x = 265; x < 299; x++) dark += frames[frame * frameSize + y * width + x] < 72;
    if (dark >= 22) return y;
  }
  return 225;
};
const [peak, rebound, hop] = [43, 52, 61].map(forehead);
console.log({peak, rebound, hop});
assert.ok(rebound - peak > 15 && rebound - hop > 9, 'The kitty should land, then make a smaller second hop');

const greetingInk = frame => {
  let dark = 0;
  for (let y = 50; y < 91; y++) for (let x = 425; x < 553; x++) {
    dark += frames[frame * frameSize + y * width + x] < 75;
  }
  return dark;
};
assert.ok(greetingInk(66) - greetingInk(0) > 220, 'Welcome lettering should appear after the kitty emerges');
assert.ok(greetingInk(count - 1) - greetingInk(0) > 220, 'The Welcome lettering must remain visible at the end');

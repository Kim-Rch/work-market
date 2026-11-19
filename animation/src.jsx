import React from 'react';
import {AbsoluteFill, Composition, Easing, interpolate, registerRoot, useCurrentFrame} from 'remotion';
import art from './art.generated.json';

const [sceneArt, catArt, boxBack, boxFront, , label, tag] = art;
const scene = sceneArt.replace('<path fill="#c9bef5"', '<path stroke="none" fill="#c9bef5"');
// The moving tail and paws are drawn separately from the static storefront art.
const cat = catArt.replace(/<path[^>]*\/>/, '').replace(/d="M179 202[^"]*"/,
  'd="M179 200q-10-1-15-8l9-3q-9-6-10-13l10 1q-9-13 1-26l-3-35q-1-9 7-5l30 25q9-7 18-7l-3-8q12 1 17 8 7-8 17-6l-5 7 14 5 24-30q8-8 10 3l2 43q10 10 8 23l8-2q0 8-9 14l8 2q-5 11-17 13c-22 26-96 27-121-1Z"');
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'};
const curve = (f, x, y, easing = Easing.inOut(Easing.quad)) => interpolate(f, x, y, {...clamp, easing});
const layer = (html, props = {}) => <g {...props} dangerouslySetInnerHTML={{__html: html}} />;
const colors = {heart: '#f4a4c5', star: '#f8d885', cream: '#fff9ee'};

const Paw = ({x, y, turn}) => <g transform={`translate(${x} ${y}) rotate(${turn})`}>
  <path fill="#242021" d="M-13 0q-2-7 4-10 4-2 8 0 4-4 8-1 7-1 8 6 2 11-9 13-15 3-19-8Z" />
  <path stroke="#f4a4c5" strokeWidth="1.7" d="m-6-3 1 4m5-6 1 4m5-4 1 4" />
</g>;

const Spark = ({frame, at, kind, x, y, dx, dy, size, spin}) => {
  const f = frame - at;
  if (f <= 0 || f >= 29) return null;
  const t = curve(f, [0, 29], [0, 1], Easing.out(Easing.quad));
  const s = size * curve(f, [0, 5, 11, 29], [0, 1.16, .93, .55]);
  const opacity = curve(f, [0, 4, 16, 29], [0, 1, 1, 0]);
  const d = kind === 'heart'
    ? 'M0 8C-6 4-12-1-10-6c2-5 8-4 10 1 4-6 10-5 11 0C12 0 7 5 0 8Z'
    : 'M0-12C2-5 4-2 11 0 4 2 2 5 0 12-2 5-5 2-11 0-5-2-2-5 0-12Z';
  return <path d={d} fill={colors[kind]} strokeWidth="2" opacity={opacity}
    transform={`translate(${x + dx*t} ${y + dy*t}) rotate(${spin*t}) scale(${s})`} />;
};

const Welcome = ({frame}) => {
  if (frame <= 46) return null;
  const size = curve(frame, [46, 55, 61], [.72, 1.045, 1]);
  const opacity = curve(frame, [46, 52], [0, 1]);
  return <g opacity={opacity} transform={`translate(413 61) rotate(-5) scale(${size}) translate(-413 -61)`}>
    <path d="M340 50Q341 30 361 28L476 27Q500 27 503 49L503 64Q503 86 481 90L365 92Q356 92 350 88L324 106Q332 94 332 82Q337 74 338 64Z" fill="#fff9ee" strokeWidth="3" />
    <text x="420" y="69" textAnchor="middle" fill="#242021" stroke="none" fontFamily="Segoe Print, Comic Sans MS, cursive" fontSize="26" fontWeight="700">Welcome</text>
  </g>;
};

const CatPop = () => {
  const frame = useCurrentFrame();
  // Start tucked, then settle with both paws on the rim for the final greeting.
  const tucked = 138;
  const y = curve(frame, [12, 43, 52, 61, 73], [tucked, -60, -29, -49, -39], Easing.inOut(Easing.sin));
  const squash = curve(frame, [16, 35, 43, 52, 59, 69, 78], [1, 1.12, 1.02, .78, 1.10, .94, 1]);
  const blink = curve(frame, [49, 52, 56], [0, 1, 0]);
  const boxTilt = curve(frame, [17, 36, 47], [0, 1.1, 0]);
  const pose = `translate(0 ${y}) translate(237 216) scale(${2-squash} ${squash}) translate(-237 -216)`;
  const tailFlick = curve(frame, [26, 44, 56, 66, 78], [0, 14, -11, 8, 0]);
  const pawLift = curve(frame, [34, 43, 52, 61, 70], [0, 16, 0, 8, 0]);
  const paws = [-1, 1].map(side => ({
    x: 237 + side * 35,
    y: (side < 0 ? 228 : 222) + Math.max(0, y) * 0.95 - pawLift * (side < 0 ? .75 : 1),
    turn: side * (9 + pawLift * .8),
    shoulderX: 237 + side * 32 * (2 - squash),
    shoulderY: y + 216 + (199 - 216) * squash,
  }));
  return <AbsoluteFill style={{backgroundColor: '#f9e1e8'}}>
    <svg viewBox="0 0 550 360" fill="none" width="100%" height="100%" stroke="#242021" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id="box-mouth"><path d="M0 0H550V202H309L286 227 176 236 155 214H0Z" /></clipPath>
        <clipPath id="paw-rim"><path d="M177 0H296V233L177 244Z" /></clipPath>
      </defs>
      {layer(scene)}
      <g transform={`rotate(${boxTilt} 247 304)`}>
        {layer(boxBack)}
        <g clipPath="url(#box-mouth)">
          <g transform={pose}>
            <path fill="#242021" d={`M271 211C303 216 345 209 357 180C365 162 355 ${151-tailFlick} 369 ${146-tailFlick}C382 ${140-tailFlick} 392 ${152-tailFlick} 390 ${169-tailFlick}C387 211 339 237 281 234Z`} />
            <path fill="#242021" d="M198 205Q236 183 276 199l9 68q-43 18-92-1Z" />
            {layer(cat)}
            {blink > 0 && <g opacity={blink}>
              <path fill="#242021" strokeWidth="2" d="M187 161h40v15h-40zM244 158h39v15h-39z" />
              <path stroke="#fff9ee" strokeWidth="2.5" d="M195 169q11 6 24-1m32-1q12 5 25-2" />
            </g>}
          </g>
          {paws.map(({x, y, shoulderX, shoulderY}) => <path key={x} strokeWidth="18" d={`M${shoulderX} ${shoulderY} Q${x} ${(shoulderY+y)/2} ${x} ${y}`} />)}
        </g>
        {layer(boxFront)}
        <g clipPath="url(#paw-rim)">{paws.map(paw => <Paw key={paw.x} {...paw} />)}</g>
        {layer(label)}
      </g>
      {layer(tag)}
      <Spark frame={frame} at={30} kind="heart" x={192} y={121} dx={-48} dy={-53} size={.94} spin={-24} />
      <Spark frame={frame} at={33} kind="star" x={300} y={112} dx={26} dy={-67} size={.95} spin={36} />
      <Spark frame={frame} at={37} kind="cream" x={300} y={139} dx={64} dy={-31} size={.66} spin={-45} />
      <Spark frame={frame} at={40} kind="heart" x={274} y={98} dx={24} dy={-64} size={.68} spin={22} />

      <Welcome frame={frame} />
    </svg>
  </AbsoluteFill>;
};

registerRoot(() => <Composition id="CatPop" component={CatPop} width={660} height={432} fps={30} durationInFrames={90} />);

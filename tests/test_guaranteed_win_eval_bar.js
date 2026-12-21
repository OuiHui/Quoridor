// test_guaranteed_win_eval_bar.js
// Automated verification: confirms that when an opponent is guaranteed to win,
// the evaluation engine detects it and the eval bar renders #2 with 0% fill height.

import { getGuaranteedWinner, findShortestPath } from '../js/engine.js';
import { evaluateBoard } from '../js/ai-eval.js';

// Mock DOM elements to inspect updateEvalBarUI behavior directly
const mockElements = {
    'eval-bar-fill': { style: { height: '' } },
    'eval-score-value': { textContent: '', style: { color: '' } },
    'eval-score-bubble': { classList: { remove() { }, add() { } } },
    'eval-move-badge': { className: '', classList: { add() { }, remove() { } } },
    'eval-move-badge-text': { textContent: '' },
};
const mockUnitEl = { style: { display: '' } };

global.document = {
    getElementById: (id) => mockElements[id] || null,
    querySelector: (sel) => (sel === '.eval-score-unit' ? mockUnitEl : null),
};

// Import updateEvalBarUI after mocking DOM
const { updateEvalBarUI, evaluatePositionWithNN } = await import('../js/ui-eval-bar.js');

let passedTests = 0;
let totalTests = 0;

function assert(condition, testName, detail = '') {
    totalTests++;
    if (condition) {
        console.log(`  [PASS] ${testName} ${detail ? `(${detail})` : ''}`);
        passedTests++;
    } else {
        console.error(`  [FAIL] ${testName} ${detail ? `(${detail})` : ''}`);
    }
}

console.log('='.repeat(70));
console.log('VERIFYING GUARANTEED WIN DETECTION & EVAL BAR DISPLAY');
console.log('='.repeat(70));

console.log('\n--- Test 1: Solved Race - Opponent (P2) Guaranteed Win on Opponent Turn ---');
// Scenario: P1 has 0 walls, P2 has distance 2 to goal (row 0), P1 has distance 4 to goal (row 8).
// It is P2's turn (turn = 2, isP1Turn = false).
// P2 can just walk straight to y=0 in 2 moves; P1 needs 4 moves. P2 is 100% guaranteed to win.
const s1 = {
    p1Pos: { x: 4, y: 4 }, // dist to y=8 is 4
    p2Pos: { x: 4, y: 2 }, // dist to y=0 is 2
    p1Walls: 0,
    p2Walls: 5,
    turn: 2,
    hWalls: new Map(),
    vWalls: new Map()
};

const gw1 = getGuaranteedWinner(s1.p1Pos, s1.p2Pos, s1.p1Walls, s1.p2Walls, false, s1.hWalls, s1.vWalls);
assert(gw1 === -1, 'getGuaranteedWinner detects P2 guaranteed win', `winner=${gw1}`);

const score1 = await evaluatePositionWithNN(s1.p1Pos, s1.p2Pos, s1.hWalls, s1.vWalls, s1.p1Walls, s1.p2Walls, 2);
assert(score1 === -Infinity, 'evaluatePositionWithNN returns -Infinity for guaranteed P2 win', `score=${score1}`);

updateEvalBarUI(score1);
assert(mockElements['eval-bar-fill'].style.height === '0%', 'Eval bar fill height drops to 0% (full P2 advantage)', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#2', 'Eval score badge displays "#2" (Opponent Forced Win)', `text=${mockElements['eval-score-value'].textContent}`);
assert(mockUnitEl.style.display === 'none', 'Score unit ("pts") is cleanly hidden when showing #2', `display=${mockUnitEl.style.display}`);

console.log('\n--- Test 2: Solved Race - Opponent (P2) Guaranteed Win on Player Turn ---');
// Scenario: P1 has 0 walls, P2 has distance 2, P1 has distance 5.
// Even though it is P1's turn (turn = 1, isP1Turn = true), l2 (2) <= l1 - 2 (3).
// After P1 moves, P1 dist is 4, P2 dist is 2. P2 still wins.
const s2 = {
    p1Pos: { x: 4, y: 3 }, // dist to y=8 is 5
    p2Pos: { x: 4, y: 2 }, // dist to y=0 is 2
    p1Walls: 0,
    p2Walls: 0,
    turn: 1,
    hWalls: new Map(),
    vWalls: new Map()
};

const gw2 = getGuaranteedWinner(s2.p1Pos, s2.p2Pos, s2.p1Walls, s2.p2Walls, true, s2.hWalls, s2.vWalls);
assert(gw2 === -1, 'getGuaranteedWinner detects P2 guaranteed win even on P1 turn', `winner=${gw2}`);

const score2 = await evaluatePositionWithNN(s2.p1Pos, s2.p2Pos, s2.hWalls, s2.vWalls, s2.p1Walls, s2.p2Walls, 1);
assert(score2 === -Infinity, 'evaluatePositionWithNN returns -Infinity on P1 turn', `score=${score2}`);

updateEvalBarUI(score2);
assert(mockElements['eval-bar-fill'].style.height === '0%', 'Eval bar fill height is 0%', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#2', 'Eval score value is "#2"', `text=${mockElements['eval-score-value'].textContent}`);

console.log('\n--- Test 3: Terminal Win - Opponent (P2) Reached Baseline (y=0) ---');
const s3 = {
    p1Pos: { x: 4, y: 6 },
    p2Pos: { x: 4, y: 0 }, // P2 on goal row
    p1Walls: 2,
    p2Walls: 2,
    turn: 2,
    hWalls: new Map(),
    vWalls: new Map()
};

const gw3 = getGuaranteedWinner(s3.p1Pos, s3.p2Pos, s3.p1Walls, s3.p2Walls, false, s3.hWalls, s3.vWalls);
assert(gw3 === -1, 'getGuaranteedWinner identifies terminal P2 win', `winner=${gw3}`);

const score3 = await evaluatePositionWithNN(s3.p1Pos, s3.p2Pos, s3.hWalls, s3.vWalls, s3.p1Walls, s3.p2Walls, 2);
assert(score3 === -Infinity, 'evaluatePositionWithNN returns -Infinity for terminal state', `score=${score3}`);

updateEvalBarUI(score3);
assert(mockElements['eval-bar-fill'].style.height === '0%', 'Eval bar fill height is 0%', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#2', 'Eval score value is "#2"', `text=${mockElements['eval-score-value'].textContent}`);

console.log('\n--- Test 4: Symmetry - Player 1 (P1) Guaranteed Win ---');
// Scenario: P2 has 0 walls, P1 has distance 2, P2 has distance 4, P1 turn.
const s4 = {
    p1Pos: { x: 4, y: 6 }, // dist 2 to y=8
    p2Pos: { x: 4, y: 4 }, // dist 4 to y=0
    p1Walls: 3,
    p2Walls: 0,
    turn: 1,
    hWalls: new Map(),
    vWalls: new Map()
};

const gw4 = getGuaranteedWinner(s4.p1Pos, s4.p2Pos, s4.p1Walls, s4.p2Walls, true, s4.hWalls, s4.vWalls);
assert(gw4 === 1, 'getGuaranteedWinner detects P1 guaranteed win', `winner=${gw4}`);

const score4 = await evaluatePositionWithNN(s4.p1Pos, s4.p2Pos, s4.hWalls, s4.vWalls, s4.p1Walls, s4.p2Walls, 1);
assert(score4 === Infinity, 'evaluatePositionWithNN returns +Infinity for P1 win', `score=${score4}`);

updateEvalBarUI(score4);
assert(mockElements['eval-bar-fill'].style.height === '100%', 'Eval bar fill height reaches 100% (full P1 blue)', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#1', 'Eval score badge displays "#1" (P1 Forced Win)', `text=${mockElements['eval-score-value'].textContent}`);

console.log('\n--- Test 5: Minimax Fallback Dominance (-500 / +500) Mapping ---');
// Verify that if evaluateBoard returns -500 (from minimax fallback),
// updateEvalBarUI treats it as #2 and 0% fill.
updateEvalBarUI(-500);
assert(mockElements['eval-bar-fill'].style.height === '0%', 'Score <= -500 maps to 0% fill height', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#2', 'Score <= -500 displays "#2"', `text=${mockElements['eval-score-value'].textContent}`);

updateEvalBarUI(500);
assert(mockElements['eval-bar-fill'].style.height === '100%', 'Score >= 500 maps to 100% fill height', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#1', 'Score >= 500 displays "#1"', `text=${mockElements['eval-score-value'].textContent}`);

console.log('\n--- Test 6: Head-to-Head Jump Parity Guard in Zero-Wall Solver ---');
// When two pawns with 0 walls run head-on along the same column with equal distance,
// face-to-face pawn jumps could invert the race winner.
// getGuaranteedWinner must return 0 (unsettled) rather than prematurely declaring a winner.
const s6 = {
    p1Pos: { x: 4, y: 2 }, // moving to y=8
    p2Pos: { x: 4, y: 6 }, // moving to y=0
    p1Walls: 0,
    p2Walls: 0,
    turn: 1,
    hWalls: new Map(),
    vWalls: new Map()
};
const gw6 = getGuaranteedWinner(s6.p1Pos, s6.p2Pos, s6.p1Walls, s6.p2Walls, true, s6.hWalls, s6.vWalls);
assert(gw6 === 0, 'Head-to-head collision race properly returns 0 (not prematurely solved)', `winner=${gw6}`);

// Divergent race (moving away from each other) has disjoint DAGs and safely settles
const s6Divergent = {
    p1Pos: { x: 4, y: 6 }, // moving away to y=8 (dist 2)
    p2Pos: { x: 4, y: 2 }, // moving away to y=0 (dist 2)
    p1Walls: 0,
    p2Walls: 0,
    turn: 1,
    hWalls: new Map(),
    vWalls: new Map()
};
const gw6Div = getGuaranteedWinner(s6Divergent.p1Pos, s6Divergent.p2Pos, s6Divergent.p1Walls, s6Divergent.p2Walls, true, s6Divergent.hWalls, s6Divergent.vWalls);
assert(gw6Div === 1, 'Disjoint divergent race properly returns 1 on P1 turn', `winner=${gw6Div}`);

console.log('\n--- Test 7: Non-Zero-Wall Forced Detour Bottleneck (Match State After g4v) ---');
// Real match position after move 48 (g4v): P1 still has 4 walls, but at most h1h+f1h
// can legally lengthen P2's path (7 -> 11), while P1 starts at dist 19 (21 after f1h).
const matchHWalls = new Map([
    ['4,5', 2], ['2,5', 2], ['0,5', 2], ['3,2', 1], ['2,4', 2],
    ['6,5', 2], ['4,1', 1], ['6,1', 1], ['7,4', 2]
]);
const matchVWalls = new Map([
    ['3,4', 2], ['2,3', 1], ['3,1', 2], ['4,3', 1], ['7,2', 1], ['6,3', 2]
]);
const s7 = {
    p1Pos: { x: 5, y: 0 }, // f1, dist 19
    p2Pos: { x: 7, y: 2 }, // h3, dist 7
    p1Walls: 4,
    p2Walls: 1,
    turn: 1,
    hWalls: matchHWalls,
    vWalls: matchVWalls
};

const gw7 = getGuaranteedWinner(s7.p1Pos, s7.p2Pos, s7.p1Walls, s7.p2Walls, true, s7.hWalls, s7.vWalls);
assert(gw7 === -1, 'getGuaranteedWinner detects P2 guaranteed win despite P1 having 4 walls', `winner=${gw7}`);

const score7 = await evaluatePositionWithNN(s7.p1Pos, s7.p2Pos, s7.hWalls, s7.vWalls, s7.p1Walls, s7.p2Walls, 1);
assert(score7 === -Infinity, 'evaluatePositionWithNN returns -Infinity for bottleneck P2 win', `score=${score7}`);

updateEvalBarUI(score7);
assert(mockElements['eval-bar-fill'].style.height === '0%', 'Eval bar fill height drops to 0% on bottleneck win', `height=${mockElements['eval-bar-fill'].style.height}`);
assert(mockElements['eval-score-value'].textContent === '#2', 'Eval score badge displays "#2" on bottleneck win', `text=${mockElements['eval-score-value'].textContent}`);

// Same position using Uint8Array representation (used by ai-eval / ai-mcts)
const hArr7 = new Uint8Array(64);
const vArr7 = new Uint8Array(64);
for (const key of matchHWalls.keys()) {
    const [x, y] = key.split(',').map(Number);
    hArr7[y * 8 + x] = 1;
}
for (const key of matchVWalls.keys()) {
    const [x, y] = key.split(',').map(Number);
    vArr7[y * 8 + x] = 1;
}
const gw7Fast = getGuaranteedWinner(s7.p1Pos, s7.p2Pos, s7.p1Walls, s7.p2Walls, true, hArr7, vArr7);
assert(gw7Fast === -1, 'Uint8Array wall path also detects P2 guaranteed win', `winner=${gw7Fast}`);

// Before move 48 (g4v removed): P1 dist is 15 and g3h extends P2 to 11, so solver stays conservative (0)
const matchVWallsBefore = new Map(matchVWalls);
matchVWallsBefore.delete('6,3');
const gw7Before = getGuaranteedWinner(s7.p1Pos, s7.p2Pos, s7.p1Walls, s7.p2Walls, false, matchHWalls, matchVWallsBefore);
assert(gw7Before === 0, 'Before g4v, solver remains conservative (0)', `winner=${gw7Before}`);

console.log('\n--- Test 8: Symmetry & Soundness Guards for Non-Zero-Wall Solver ---');
// Vertical reflection (P1 winning despite P2 having 4 walls)
const symHWalls = new Map();
const symVWalls = new Map();
for (const [k, v] of matchHWalls.entries()) {
    const [x, y] = k.split(',').map(Number);
    symHWalls.set(`${x},${7 - y}`, v);
}
for (const [k, v] of matchVWalls.entries()) {
    const [x, y] = k.split(',').map(Number);
    symVWalls.set(`${x},${7 - y}`, v);
}
const gw8Sym = getGuaranteedWinner({ x: 7, y: 6 }, { x: 5, y: 8 }, 1, 4, false, symHWalls, symVWalls);
assert(gw8Sym === 1, 'Vertical symmetry detects P1 guaranteed win despite P2 having 4 walls', `winner=${gw8Sym}`);

// Defender can delay attacker past safe margin on open board -> must return 0
const gw8Open = getGuaranteedWinner({ x: 4, y: 0 }, { x: 4, y: 1 }, 4, 0, true, new Map(), new Map());
assert(gw8Open === 0, 'Open board where P1 can block P2 returns 0 (no false positive)', `winner=${gw8Open}`);

// Safe non-disjoint margin when defender has walls: P2 dist 5, P1 dist 7, P1 turn -> p2MaxAllowed=4 -> must return 0
const gw8Margin = getGuaranteedWinner({ x: 4, y: 1 }, { x: 4, y: 5 }, 1, 0, true, new Map(), new Map());
assert(gw8Margin === 0, 'Tight margin with defender wall returns 0', `winner=${gw8Margin}`);

// U-turn / length-2 bridge wall soundness test:
// P2 is at b3 (1,2), surrounded on left (a2v), right (b2v), and bottom (b2h), so sole exit is b3->b4 (1,3).
// From b4, shortest path is b4->a4->a3->a2->a1 (dist 5 from b3).
// a3h (0,2h) is illegal at b3 (traps b3), yet after P2 steps b3->b4, a3h becomes legal
// (cuts b3-b4 and a3-a4), forcing b4->c4->...->h4->h3->h2->h1 (dist 10 from b4, total 11 > 7).
// (a3h is the first candidate on edge b3->b4, directly exercising the disconnecting-wall bridge guard.)
// With P1 at g1 (6,0) and e1h/g1h forcing g1->h1->i1->i2..i9 (dist 10, p2MaxAllowed = 7 on P1 turn),
// solver MUST NOT falsely declare P2 guaranteed win!
const uturnHWalls = new Map([
    ['1,1', 1], // b2h: blocks b2-b3, c2-c3
    ['3,1', 1], // d2h: blocks d2-d3, e2-e3
    ['5,1', 1], // f2h: blocks f2-f3, g2-g3
    ['4,0', 1], // e1h: blocks e1-e2, f1-f2
    ['6,0', 1], // g1h: blocks g1-g2, h1-h2
]);
const uturnVWalls = new Map([
    ['0,1', 1], // a2v: blocks a2-b2, a3-b3
    ['1,1', 1], // b2v: blocks b2-c2, b3-c3
]);
const gw8Uturn = getGuaranteedWinner({ x: 6, y: 0 }, { x: 1, y: 2 }, 1, 0, true, uturnHWalls, uturnVWalls);
assert(gw8Uturn === 0, 'U-turn length-2 wall (a3h legal after b3->b4) prevents false positive (returns 0)', `winner=${gw8Uturn}`);

console.log('\n--- Test 9: Wait-and-Slam Cul-de-Sac, Corridors & Margin Boundaries ---');
// Exact wait-and-slam cul-de-sac trap (modeled on a real randomized fuzzer catch):
// P2 at c7 (2,6) aiming for y=0 via col a (dist 8) or col f (dist 9).
// P1 at c1 (2,0) aiming for y=8 via f1 (dist 11); on P2 turn, p2MaxAllowed = 11 - 2 = 9.
// Dropping a2h (0,1h) immediately at c7 gives dist 9 (<= 9), so a static solver would falsely return -1.
// Instead, P1 waits for P2 to step c7->b7, then slams a2h forcing backtracking (1 + 10 = 11 > 9).
const trapHWalls = new Map([
    ['1,5', 1], // b6h: blocks b6-b7, c6-c7
    ['3,5', 1], // d6h: blocks d6-d7, e6-e7
    ['1,0', 1], // b1h: blocks b1-b2, c1-c2 (keeps col a open; pushes P1 at c1 to f1)
    ['3,0', 1], // d1h: blocks d1-d2, e1-e2
]);
const trapVWalls = new Map([
    ['0,0', 1], // a1v
    ['0,2', 1], // a3v
    ['0,4', 1], // a5v
]);
const gw9TrapZero = getGuaranteedWinner({ x: 2, y: 0 }, { x: 2, y: 6 }, 0, 0, false, trapHWalls, trapVWalls);
assert(gw9TrapZero === -1, 'Cul-de-sac geometry with 0 P1 walls is a proven P2 win', `winner=${gw9TrapZero}`);
const gw9TrapOne = getGuaranteedWinner({ x: 2, y: 0 }, { x: 2, y: 6 }, 1, 0, false, trapHWalls, trapVWalls);
assert(gw9TrapOne === 0, 'Wait-and-slam cul-de-sac trap with 1 P1 wall returns 0 (no false positive)', `winner=${gw9TrapOne}`);

// Sealed 1-wide corridor (capped by a6h, walled on right by a1v/a3v/a5v)
const corr1H = new Map([['0,5', 1]]);
const corr1V = new Map([['0,0', 1], ['0,2', 1], ['0,4', 1]]);
assert(getGuaranteedWinner({ x: 8, y: 1 }, { x: 0, y: 5 }, 10, 0, false, corr1H, corr1V) === -1,
    'Sealed 1-wide corridor (l2=5, l1=7, P2 turn, P1 has 10w) returns -1');
assert(getGuaranteedWinner({ x: 8, y: 1 }, { x: 0, y: 5 }, 10, 0, true, corr1H, corr1V) === 0,
    'Sealed 1-wide corridor (l2=5, l1=7, P1 turn -> p2Max=4) returns 0');

// 3-wide corridor with 1 defender wall (any single wall extends P2 2 -> 3)
const corr3V = new Map([['2,0', 1], ['2,2', 1], ['2,4', 1]]);
assert(getGuaranteedWinner({ x: 8, y: 2 }, { x: 1, y: 2 }, 1, 0, true, new Map(), corr3V) === -1,
    '3-wide corridor (l2=2, l1=6, P1 turn, 1w -> l2_max=3 <= 3) returns -1');
assert(getGuaranteedWinner({ x: 8, y: 3 }, { x: 1, y: 2 }, 1, 0, true, new Map(), corr3V) === 0,
    '3-wide corridor (l2=2, l1=5, P1 turn, 1w -> l2_max=3 > 2) returns 0');

// Exact margin boundary after h1h+f1h with P1 moved to i4 (l1=13, l2=11)
const matchAfterDetourH = new Map([...matchHWalls, ['7,0', 1], ['5,0', 1]]);
assert(getGuaranteedWinner({ x: 8, y: 3 }, { x: 7, y: 2 }, 2, 1, false, matchAfterDetourH, matchVWalls) === -1,
    'Match margin boundary (i4: l1=13, l2=11, P2 turn -> p2Max=11) returns -1');
assert(getGuaranteedWinner({ x: 8, y: 3 }, { x: 7, y: 2 }, 2, 1, true, matchAfterDetourH, matchVWalls) === 0,
    'Match margin boundary (i4: l1=13, l2=11, P1 turn -> p2Max=10) returns 0');

// Defender-only trap wall relaxation stays conservative (0)
assert(getGuaranteedWinner({ x: 1, y: 3 }, { x: 2, y: 2 }, 1, 0, true, new Map(), new Map([['0,2', 1], ['1,2', 1]])) === 0,
    'Defender-only trap wall relaxation stays conservative (returns 0)');

console.log('\n' + '='.repeat(70));
console.log(`SUMMARY: ${passedTests}/${totalTests} tests passed (${(passedTests / totalTests * 100).toFixed(1)}%)`);
console.log('='.repeat(70));

if (passedTests === totalTests) {
    console.log('SUCCESS: All guaranteed win conditions properly evaluated and indicated by the eval bar.\n');
    process.exit(0);
} else {
    console.error('FAILURE: Some guaranteed win conditions failed to be indicated properly.\n');
    process.exit(1);
}


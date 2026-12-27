// test_puzzles.js
// Verifies every curated puzzle in js/puzzle-data.js:
// 1. Unique IDs, valid metadata, non-overlapping legal initial board setup
// 2. Every accepted solution move is legal in the starting position
// 3. Every accepted solution wins (immediate win in 1 or forced exact win)
// 4. Non-solution moves lose (or do not win in 1 for 1-move win puzzles)
// 5. All focusHintCell and solutionArrows coordinates parse cleanly

import {
    getValidPawnMoves,
    findShortestPath,
    validateWallPlacement,
    getGuaranteedWinner,
    isWallPlacementOverlap,
    findShortestPathLengthFast
} from '../js/engine.js';
import { PUZZLE_DATA } from '../js/puzzle-data.js';
import { parseNotation, formatMoveNotation } from '../js/notation.js';

let passed = 0;
let total = 0;

function check(cond, name, detail = '') {
    total++;
    if (cond) {
        passed++;
        console.log(`  [PASS] ${name}${detail ? ` (${detail})` : ''}`);
    } else {
        console.error(`  [FAIL] ${name}${detail ? ` (${detail})` : ''}`);
    }
}

function buildState(puzzle) {
    const p1 = parseNotation(puzzle.p1);
    const p2 = parseNotation(puzzle.p2);
    const h = new Map();
    const v = new Map();
    let wallsValid = true;
    for (const [not, owner = 1] of (puzzle.walls || [])) {
        const w = parseNotation(not);
        if (!w || w.type !== 'wall' || w.x < 0 || w.x > 7 || w.y < 0 || w.y > 7) {
            wallsValid = false;
            continue;
        }
        if (isWallPlacementOverlap(w.x, w.y, w.wallType, h, v)) {
            wallsValid = false;
            continue;
        }
        (w.wallType === 'h' ? h : v).set(`${w.x},${w.y}`, owner);
    }
    return {
        p1: { x: p1.x, y: p1.y },
        p2: { x: p2.x, y: p2.y },
        p1w: puzzle.p1Walls,
        p2w: puzzle.p2Walls,
        turn: puzzle.turn,
        h,
        v,
        wallsValid
    };
}

function toArrays(h, v) {
    const ha = new Uint8Array(64);
    const va = new Uint8Array(64);
    for (const k of h.keys()) {
        const [x, y] = k.split(',').map(Number);
        ha[y * 8 + x] = 1;
    }
    for (const k of v.keys()) {
        const [x, y] = k.split(',').map(Number);
        va[y * 8 + x] = 1;
    }
    return { ha, va };
}

function applyMove(st, mv) {
    const h = new Map(st.h);
    const v = new Map(st.v);
    let p1 = { ...st.p1 };
    let p2 = { ...st.p2 };
    let p1w = st.p1w;
    let p2w = st.p2w;
    if (mv.type === 'move') {
        if (st.turn === 1) p1 = { x: mv.to.x, y: mv.to.y };
        else p2 = { x: mv.to.x, y: mv.to.y };
    } else {
        (mv.wallType === 'h' ? h : v).set(`${mv.x},${mv.y}`, st.turn);
        if (st.turn === 1) p1w--;
        else p2w--;
    }
    return { p1, p2, h, v, p1w, p2w, turn: st.turn === 1 ? 2 : 1 };
}

function isMoveLegal(st, not) {
    const parsed = parseNotation(not);
    if (!parsed) return { legal: false, mv: null };
    if (parsed.type === 'pawn') {
        const active = st.turn === 1 ? st.p1 : st.p2;
        const passive = st.turn === 1 ? st.p2 : st.p1;
        const valid = getValidPawnMoves(active.x, active.y, passive.x, passive.y, st.h, st.v)
            .some(m => m.x === parsed.x && m.y === parsed.y);
        return { legal: valid, mv: { type: 'move', to: { x: parsed.x, y: parsed.y } } };
    }
    const wallsLeft = st.turn === 1 ? st.p1w : st.p2w;
    if (wallsLeft <= 0) return { legal: false, mv: null };
    const valid = validateWallPlacement(parsed.x, parsed.y, parsed.wallType, st.p1, st.p2, st.h, st.v);
    return { legal: valid, mv: { type: 'wall', x: parsed.x, y: parsed.y, wallType: parsed.wallType } };
}

function solveExact(st, maxDepth, memo = new Map(), visited = new Set()) {
    const winner = getGuaranteedWinner(st.p1, st.p2, st.p1w, st.p2w, st.turn === 1, st.h, st.v);
    if (winner !== 0) return winner;
    if (maxDepth === 0) return 0;

    const key = `${st.p1.x},${st.p1.y}|${st.p2.x},${st.p2.y}|${st.p1w},${st.p2w}|${st.turn}|${[...st.h.keys()].sort().join(';')}|${[...st.v.keys()].sort().join(';')}`;
    if (visited.has(key)) return 0;
    const mk = `${key}|${maxDepth}`;
    if (memo.has(mk)) return memo.get(mk);

    visited.add(key);
    const targetWin = st.turn === 1 ? 1 : -1;
    const active = st.turn === 1 ? st.p1 : st.p2;
    const passive = st.turn === 1 ? st.p2 : st.p1;
    const goalY = st.turn === 1 ? 8 : 0;
    const { ha, va } = toArrays(st.h, st.v);

    const moves = getValidPawnMoves(active.x, active.y, passive.x, passive.y, st.h, st.v)
        .map(m => ({ type: 'move', to: m, d: findShortestPathLengthFast(m.x, m.y, goalY, ha, va) }))
        .sort((a, b) => a.d - b.d);

    const wallsLeft = st.turn === 1 ? st.p1w : st.p2w;
    if (wallsLeft > 0) {
        const oppGoalY = st.turn === 1 ? 0 : 8;
        const myP = findShortestPath(active.x, active.y, goalY, st.h, st.v);
        const oppP = findShortestPath(passive.x, passive.y, oppGoalY, st.h, st.v);
        const wlist = [];
        for (let wy = 0; wy < 8; wy++) {
            for (let wx = 0; wx < 8; wx++) {
                for (const wt of ['h', 'v']) {
                    if (!validateWallPlacement(wx, wy, wt, st.p1, st.p2, st.h, st.v, st.turn === 1 ? myP : oppP, st.turn === 1 ? oppP : myP)) continue;
                    const idx = wy * 8 + wx;
                    if (wt === 'h') ha[idx] = 1; else va[idx] = 1;
                    const od = findShortestPathLengthFast(passive.x, passive.y, oppGoalY, ha, va);
                    const md = findShortestPathLengthFast(active.x, active.y, goalY, ha, va);
                    if (wt === 'h') ha[idx] = 0; else va[idx] = 0;
                    if (od > oppP.length || (od - oppP.length) > (md - myP.length)) {
                        wlist.push({ type: 'wall', x: wx, y: wy, wallType: wt, score: (od - oppP.length) - (md - myP.length) });
                    }
                }
            }
        }
        wlist.sort((a, b) => b.score - a.score);
        moves.push(...wlist);
    }

    let best = -targetWin;
    let hasUnk = false;
    for (const mv of moves) {
        const val = solveExact(applyMove(st, mv), maxDepth - 1, memo, visited);
        if (val === targetWin) {
            best = targetWin;
            break;
        }
        if (val === 0) hasUnk = true;
    }
    if (best !== targetWin && hasUnk) best = 0;
    visited.delete(key);
    memo.set(mk, best);
    return best;
}

console.log('='.repeat(68));
console.log(`VERIFYING ${PUZZLE_DATA.length} CURATED TACTICAL PUZZLES`);
console.log('='.repeat(68));

const seenIds = new Set();
for (const puzzle of PUZZLE_DATA) {
    console.log(`\n[${puzzle.id}] ${puzzle.title} (${puzzle.difficulty}, ${puzzle.category}, P${puzzle.turn})`);
    check(!seenIds.has(puzzle.id), 'Unique puzzle ID');
    seenIds.add(puzzle.id);

    check(Array.isArray(puzzle.solutions) && puzzle.solutions.length > 0, 'Has accepted solutions');
    check(Array.isArray(puzzle.hints) && puzzle.hints.length >= 2, 'Has progressive hints');
    check(Boolean(puzzle.prompt && puzzle.explanation), 'Has prompt and explanation');

    const st = buildState(puzzle);
    check(st.wallsValid, 'Initial walls are valid and non-overlapping');
    check(st.p1.x !== st.p2.x || st.p1.y !== st.p2.y, 'Pawns do not overlap');
    check(st.p1.y !== 8 && st.p2.y !== 0, 'Neither pawn starts on goal row');

    const p1Path = findShortestPath(st.p1.x, st.p1.y, 8, st.h, st.v);
    const p2Path = findShortestPath(st.p2.x, st.p2.y, 0, st.h, st.v);
    check(Boolean(p1Path && p2Path), 'Both players have open goal paths', `d1=${p1Path?.length - 1}, d2=${p2Path?.length - 1}`);

    const focus = parseNotation(puzzle.focusHintCell);
    check(Boolean(focus && focus.type === 'pawn' && focus.x >= 0 && focus.x <= 8 && focus.y >= 0 && focus.y <= 8), 'Valid focusHintCell', puzzle.focusHintCell);

    const arrowsOk = (puzzle.solutionArrows || []).every(a => {
        const f = parseNotation(a.from);
        const t = parseNotation(a.to);
        return f && t && f.type === 'pawn' && t.type === 'pawn';
    });
    check(arrowsOk, 'Valid solutionArrows coordinates');

    const targetWin = st.turn === 1 ? 1 : -1;
    const isOneMoveWin = puzzle.solutions.some(s => {
        const p = parseNotation(s);
        return p && p.type === 'pawn' && ((st.turn === 1 && p.y === 8) || (st.turn === 2 && p.y === 0));
    });

    const memo = new Map();
    const depth = (st.p1w + st.p2w === 0) ? 14 : 10;

    for (const sol of puzzle.solutions) {
        const { legal, mv } = isMoveLegal(st, sol);
        check(legal, `Solution "${sol}" is legal`);
        if (legal) {
            const next = applyMove(st, mv);
            const immediateWin = (st.turn === 1 && next.p1.y === 8) || (st.turn === 2 && next.p2.y === 0);
            if (isOneMoveWin) {
                check(immediateWin, `Solution "${sol}" wins immediately in 1 move`);
            } else {
                const exact = solveExact(next, depth, memo);
                check(exact === targetWin, `Solution "${sol}" is a proven forced win`, `result=${exact}`);
            }
        }
    }

    // Confirm no unlisted legal move wins (in 1 for 1-move wins, or at all for forced-win puzzles)
    const solSet = new Set(puzzle.solutions.map(s => s.toLowerCase()));
    const active = st.turn === 1 ? st.p1 : st.p2;
    const passive = st.turn === 1 ? st.p2 : st.p1;
    const unexpectedWins = [];
    for (const m of getValidPawnMoves(active.x, active.y, passive.x, passive.y, st.h, st.v)) {
        const mv = { type: 'move', to: m };
        const not = formatMoveNotation(mv);
        if (solSet.has(not)) continue;
        const next = applyMove(st, mv);
        if (isOneMoveWin) {
            if ((st.turn === 1 && next.p1.y === 8) || (st.turn === 2 && next.p2.y === 0)) unexpectedWins.push(not);
        } else if (solveExact(next, depth, memo) === targetWin) {
            unexpectedWins.push(not);
        }
    }
    if ((st.turn === 1 ? st.p1w : st.p2w) > 0 && !isOneMoveWin) {
        for (let wy = 0; wy < 8; wy++) {
            for (let wx = 0; wx < 8; wx++) {
                for (const wt of ['h', 'v']) {
                    if (!validateWallPlacement(wx, wy, wt, st.p1, st.p2, st.h, st.v, p1Path, p2Path)) continue;
                    const mv = { type: 'wall', x: wx, y: wy, wallType: wt };
                    const not = formatMoveNotation(mv);
                    if (solSet.has(not)) continue;
                    if (solveExact(applyMove(st, mv), depth, memo) === targetWin) {
                        unexpectedWins.push(not);
                    }
                }
            }
        }
    }
    check(unexpectedWins.length === 0, 'No unlisted winning moves exist', unexpectedWins.length ? `extra=[${unexpectedWins.join(', ')}]` : 'exact');
}

console.log('\n' + '='.repeat(68));
console.log(`PUZZLE TEST SUMMARY: ${passed}/${total} checks passed`);
console.log('='.repeat(68));
if (passed !== total) process.exit(1);

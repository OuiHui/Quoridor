import { state } from './state.js';
import { playSound } from './sfx.js';
import { parseNotation, formatMoveNotation } from './notation.js';
import { PUZZLE_DATA } from './puzzle-data.js';
import {
    setPresetGoalArrows,
    setStepArrow,
    setPresetStepArrows,
    setPresetStepSketchWalls,
    clearCustomArrows
} from './board-arrows.js';
import { clearHints } from './ui-hints.js';
import { syncCustomDropdown } from './ui-dropdown.js';
import { resetMCTSTree } from './ai.js';
import { resetWorkerMCTS } from './worker-manager.js';

const STORAGE_KEY = 'quoridor-trainer-puzzle-progress-v1';

let boardActions = null;
let progress = loadProgress();

function loadProgress() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { solved: {}, streak: 0 };
        const parsed = JSON.parse(raw);
        return {
            solved: parsed && typeof parsed.solved === 'object' ? parsed.solved : {},
            streak: Number.isFinite(parsed?.streak) ? parsed.streak : 0
        };
    } catch {
        return { solved: {}, streak: 0 };
    }
}

function saveProgress() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
        // Ignore storage quota or private-mode errors
    }
}

function clearPendingRevert() {
    if (state.puzzleRevertTimer) {
        clearTimeout(state.puzzleRevertTimer);
        state.puzzleRevertTimer = null;
    }
}

function getFilteredPuzzles() {
    const f = state.puzzleFilter || 'all';
    if (f === 'all') return PUZZLE_DATA;
    return PUZZLE_DATA.filter(p => p.difficulty === f);
}

function buildPuzzleSnapshot(puzzle) {
    const p1 = parseNotation(puzzle.p1);
    const p2 = parseNotation(puzzle.p2);
    const hWalls = new Map();
    const vWalls = new Map();
    (puzzle.walls || []).forEach(entry => {
        const [not, owner = 1] = Array.isArray(entry) ? entry : [entry, 1];
        const w = parseNotation(not);
        if (!w || w.type !== 'wall') return;
        const key = `${w.x},${w.y}`;
        if (w.wallType === 'h') hWalls.set(key, owner);
        else vWalls.set(key, owner);
    });
    return {
        p1Pos: { x: p1.x, y: p1.y },
        p2Pos: { x: p2.x, y: p2.y },
        p1Walls: puzzle.p1Walls,
        p2Walls: puzzle.p2Walls,
        hWalls,
        vWalls,
        turn: puzzle.turn
    };
}

function applySnapshotToState(snap) {
    state.p1Pos = { ...snap.p1Pos };
    state.p2Pos = { ...snap.p2Pos };
    state.p1Walls = snap.p1Walls;
    state.p2Walls = snap.p2Walls;
    state.hWalls = new Map(snap.hWalls);
    state.vWalls = new Map(snap.vWalls);
    state.turn = snap.turn;
}

function setLeftPanelView(viewName) {
    const settingsView = document.getElementById('left-panel-settings');
    const playbookView = document.getElementById('left-panel-playbook');
    const puzzlesView = document.getElementById('left-panel-puzzles');
    const titleEl = document.getElementById('left-panel-header-title');

    if (settingsView) settingsView.classList.toggle('hidden', viewName !== 'settings');
    if (playbookView) playbookView.classList.toggle('hidden', viewName !== 'playbook');
    if (puzzlesView) puzzlesView.classList.toggle('hidden', viewName !== 'puzzles');

    if (titleEl) {
        if (viewName === 'puzzles') titleEl.textContent = 'Tactical Puzzles';
        else if (viewName === 'playbook') titleEl.textContent = 'Opening Playbook';
        else titleEl.textContent = 'Game Settings';
    }
}

export function showPuzzlesView() {
    setLeftPanelView('puzzles');
}

function populatePuzzleSelector() {
    const selector = document.getElementById('puzzle-select');
    if (!selector) return;

    const list = getFilteredPuzzles();
    selector.innerHTML = '';

    list.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        const status = progress.solved[p.id];
        const mark = status === 'clean' ? '✓ ' : status === 'hinted' ? '◐ ' : '';
        const diffLabel = p.difficulty.charAt(0).toUpperCase() + p.difficulty.slice(1);
        opt.textContent = `${mark}${idx + 1}. ${p.title} (${diffLabel})`;
        selector.appendChild(opt);
    });

    if (state.activePuzzle && list.some(p => p.id === state.activePuzzle.id)) {
        selector.value = state.activePuzzle.id;
    }
    syncCustomDropdown(selector);
}

function updatePuzzleFilterChips() {
    document.querySelectorAll('.puzzle-filter-chip[data-puzzle-filter]').forEach(chip => {
        chip.classList.toggle('active', chip.dataset.puzzleFilter === state.puzzleFilter);
    });
}

function updateSolvedCounts() {
    const total = PUZZLE_DATA.length;
    const solvedCount = PUZZLE_DATA.filter(p => progress.solved[p.id]).length;
    const countEl = document.getElementById('puzzle-solved-count');
    if (countEl) countEl.textContent = `${solvedCount} / ${total} solved`;

    const streakEl = document.getElementById('puzzle-streak-badge');
    if (streakEl) {
        const show = progress.streak >= 2;
        streakEl.classList.toggle('hidden', !show);
        if (show) streakEl.textContent = `${progress.streak} streak`;
    }
}

function setBoardPuzzleClass() {
    const boardEl = document.getElementById('board');
    if (!boardEl) return;
    const locked = Boolean(state.activePuzzle) && (
        state.puzzleLocked ||
        state.puzzleStatus === 'solved' ||
        state.puzzleStatus === 'revealed'
    );
    boardEl.classList.toggle('puzzle-locked', locked);
}

function clearPuzzleOverlays() {
    setPresetGoalArrows([]);
    setStepArrow(null);
    setPresetStepArrows([]);
    setPresetStepSketchWalls([]);
    document.querySelectorAll('.board-cell.puzzle-focus-hint').forEach(el => {
        el.classList.remove('puzzle-focus-hint');
    });
}

function renderPuzzleFocusHint(puzzle) {
    document.querySelectorAll('.board-cell.puzzle-focus-hint').forEach(el => {
        el.classList.remove('puzzle-focus-hint');
    });
    if (!puzzle || !puzzle.focusHintCell || state.puzzleHintLevel < 2) return;
    if (state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed') return;
    const parsed = parseNotation(puzzle.focusHintCell);
    if (!parsed) return;
    const cell = document.querySelector(`.board-cell[data-x="${parsed.x}"][data-y="${parsed.y}"]`);
    if (cell) cell.classList.add('puzzle-focus-hint');
}

function renderPuzzleSolutionVisuals(puzzle, chosenNotation = null) {
    clearPuzzleOverlays();
    if (!puzzle) return;

    const primaryNot = chosenNotation || puzzle.solutions[0];
    const parsed = parseNotation(primaryNot);
    if (parsed && parsed.type === 'pawn') {
        const fromNot = puzzle.turn === 1 ? puzzle.p1 : puzzle.p2;
        setStepArrow({ from: fromNot, to: primaryNot, color: puzzle.turn === 1 ? 'green' : 'orange' });
    } else if (parsed && parsed.type === 'wall') {
        setPresetStepSketchWalls([{ x: parsed.x, y: parsed.y, type: parsed.wallType, color: 'green' }]);
    }

    if (Array.isArray(puzzle.solutionArrows) && puzzle.solutionArrows.length > 0) {
        setPresetStepArrows(puzzle.solutionArrows);
    }
}

export function updatePuzzleUI() {
    const puzzle = state.activePuzzle;
    if (!puzzle) {
        setBoardPuzzleClass();
        return;
    }

    populatePuzzleSelector();
    updatePuzzleFilterChips();
    updateSolvedCounts();
    setBoardPuzzleClass();

    const list = getFilteredPuzzles();
    const listIdx = Math.max(0, list.findIndex(p => p.id === puzzle.id));

    const counterEl = document.getElementById('puzzle-counter');
    if (counterEl) counterEl.textContent = `Puzzle ${listIdx + 1} / ${list.length}`;

    const prevBtn = document.getElementById('puzzle-prev');
    const nextBtn = document.getElementById('puzzle-next');
    if (prevBtn) prevBtn.disabled = listIdx <= 0;
    if (nextBtn) nextBtn.disabled = listIdx >= list.length - 1;

    const titleEl = document.getElementById('puzzle-title');
    if (titleEl) titleEl.textContent = puzzle.title;

    const diffEl = document.getElementById('puzzle-difficulty-badge');
    if (diffEl) {
        diffEl.className = `puzzle-badge difficulty-${puzzle.difficulty}`;
        diffEl.textContent = puzzle.difficulty.charAt(0).toUpperCase() + puzzle.difficulty.slice(1);
    }

    const catEl = document.getElementById('puzzle-category-badge');
    if (catEl) catEl.textContent = puzzle.category;

    const solvedTagEl = document.getElementById('puzzle-solved-tag');
    if (solvedTagEl) {
        const rec = progress.solved[puzzle.id];
        solvedTagEl.classList.toggle('hidden', !rec);
        if (rec) solvedTagEl.textContent = rec === 'clean' ? 'Solved' : 'Solved (hint)';
    }

    const turnPill = document.getElementById('puzzle-turn-pill');
    if (turnPill) {
        turnPill.className = `puzzle-turn-pill p${puzzle.turn}`;
        turnPill.textContent = puzzle.turn === 1 ? 'P1 Blue to move' : 'P2 Amber to move';
    }

    const promptEl = document.getElementById('puzzle-prompt');
    if (promptEl) promptEl.textContent = puzzle.prompt;

    const statusEl = document.getElementById('puzzle-status-msg');
    if (statusEl) {
        if (state.puzzleStatus === 'solved') {
            const label = state.puzzleHintLevel > 0 ? 'Solved with hint!' : 'Correct!';
            const altText = puzzle.solutions.length > 1
                ? `Accepted: ${puzzle.solutions.map(s => s.toUpperCase()).join(' / ')}`
                : `Best move: ${puzzle.solutions[0].toUpperCase()}`;
            statusEl.className = 'puzzle-status-msg success';
            statusEl.innerHTML = `<strong>${label}</strong> ${altText}`;
        } else if (state.puzzleStatus === 'revealed') {
            const altText = puzzle.solutions.length > 1
                ? puzzle.solutions.map(s => s.toUpperCase()).join(' / ')
                : puzzle.solutions[0].toUpperCase();
            statusEl.className = 'puzzle-status-msg revealed';
            statusEl.innerHTML = `<strong>Solution:</strong> ${altText}`;
        } else if (state.puzzleStatus === 'wrong') {
            statusEl.className = 'puzzle-status-msg error';
            statusEl.textContent = `Not quite — ${state.puzzleWrongMove.toUpperCase()} does not win here. Try another option!`;
        } else {
            statusEl.className = 'puzzle-status-msg';
            statusEl.textContent = state.puzzleAttempts > 0
                ? `Attempt ${state.puzzleAttempts + 1} — find the best option on the board.`
                : 'Make your best move on the board (pawn or wall).';
        }
    }

    const hintBox = document.getElementById('puzzle-hint-box');
    if (hintBox) {
        if (state.puzzleHintLevel > 0 && state.puzzleStatus !== 'solved' && state.puzzleStatus !== 'revealed') {
            hintBox.classList.remove('hidden');
            const lines = [];
            for (let i = 0; i < Math.min(state.puzzleHintLevel, puzzle.hints.length); i++) {
                lines.push(`<p class="puzzle-hint-line"><span class="puzzle-hint-num">Hint ${i + 1}:</span> ${puzzle.hints[i]}</p>`);
            }
            hintBox.innerHTML = lines.join('');
        } else {
            hintBox.classList.add('hidden');
            hintBox.innerHTML = '';
        }
    }

    const expBox = document.getElementById('puzzle-explanation-box');
    if (expBox) {
        const showExp = state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed';
        expBox.classList.toggle('hidden', !showExp);
        if (showExp) {
            expBox.innerHTML = `<h4>Why it works</h4><p>${puzzle.explanation}</p>`;
        }
    }

    const unsolvedActions = document.getElementById('puzzle-actions-unsolved');
    const doneActions = document.getElementById('puzzle-actions-done');
    const isDone = state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed';
    if (unsolvedActions) unsolvedActions.classList.toggle('hidden', isDone);
    if (doneActions) doneActions.classList.toggle('hidden', !isDone);

    const hintBtn = document.getElementById('puzzle-btn-hint');
    if (hintBtn) {
        const maxHints = puzzle.hints.length;
        if (state.puzzleHintLevel >= maxHints) {
            hintBtn.textContent = 'All Hints Shown';
            hintBtn.disabled = true;
        } else {
            hintBtn.textContent = state.puzzleHintLevel === 0 ? 'Hint' : `Next Hint (${state.puzzleHintLevel}/${maxHints})`;
            hintBtn.disabled = state.puzzleLocked;
        }
    }

    const revealBtn = document.getElementById('puzzle-btn-reveal');
    if (revealBtn) revealBtn.disabled = state.puzzleLocked;

    const nextDoneBtn = document.getElementById('puzzle-btn-next-done');
    if (nextDoneBtn) {
        nextDoneBtn.disabled = listIdx >= list.length - 1;
        nextDoneBtn.textContent = listIdx >= list.length - 1 ? 'All Done' : 'Next Puzzle';
    }

    renderPuzzleFocusHint(puzzle);
}

export function loadPuzzle(idOrIndex, options = {}) {
    clearPendingRevert();
    let list = getFilteredPuzzles();
    if (list.length === 0) {
        state.puzzleFilter = 'all';
        list = PUZZLE_DATA;
    }

    let puzzle = null;
    if (typeof idOrIndex === 'number') {
        const clamped = Math.max(0, Math.min(list.length - 1, idOrIndex));
        puzzle = list[clamped];
    } else if (typeof idOrIndex === 'string') {
        puzzle = PUZZLE_DATA.find(p => p.id === idOrIndex) || list[0];
    } else {
        puzzle = list[0];
    }
    if (!puzzle) return;

    // Exit any active playbook cleanly without flashing settings
    if (state.activePlaybook) {
        if (state.playbookAutoplayTimer) {
            clearInterval(state.playbookAutoplayTimer);
            state.playbookAutoplayTimer = null;
        }
        state.activePlaybook = null;
        state.playbookPracticeMode = false;
        state.playbookStep = 0;
    }

    state.activePuzzle = puzzle;
    state.puzzleIndex = Math.max(0, list.findIndex(p => p.id === puzzle.id));
    state.puzzleStatus = 'unsolved';
    state.puzzleHintLevel = options.preserveHint ? state.puzzleHintLevel : 0;
    state.puzzleAttempts = options.preserveAttempts ? state.puzzleAttempts : 0;
    state.puzzleWrongMove = '';
    state.puzzleLocked = false;
    state.gameMode = 'sandbox';
    state.sandboxPhase = 'play';
    state.sandboxOpponent = 'local';
    state.hintOn = false;

    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) {
        const hintLabel = hintBtn.querySelector('.hint-btn-label') || hintBtn;
        hintLabel.textContent = 'Hint: Off';
        hintBtn.classList.remove('btn-accent', 'btn-gold');
        hintBtn.classList.add('btn-secondary');
    }

    const snap = buildPuzzleSnapshot(puzzle);
    state.initialSnapshot = snap;
    applySnapshotToState(snap);

    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    state.interactionMode = 'move';

    resetMCTSTree();
    resetWorkerMCTS();
    clearHints();
    clearCustomArrows();
    clearPuzzleOverlays();

    showPuzzlesView();

    if (boardActions) {
        boardActions.renderPlacedWalls();
        boardActions.updatePawnPositions();
        boardActions.updateUI();
        if (boardActions.renderMatchHistoryUI) boardActions.renderMatchHistoryUI();
    }

    updatePuzzleUI();
}

export function retryCurrentPuzzle() {
    if (!state.activePuzzle) return;
    loadPuzzle(state.activePuzzle.id);
}

export function stepPuzzle(delta) {
    if (!state.activePuzzle) return;
    const list = getFilteredPuzzles();
    const idx = list.findIndex(p => p.id === state.activePuzzle.id);
    const nextIdx = Math.max(0, Math.min(list.length - 1, idx + delta));
    if (nextIdx !== idx && list[nextIdx]) {
        loadPuzzle(list[nextIdx].id);
    }
}

export function givePuzzleHint() {
    const puzzle = state.activePuzzle;
    if (!puzzle || state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed') return;
    if (state.puzzleHintLevel >= puzzle.hints.length) return;

    state.puzzleHintLevel++;
    playSound('move');
    updatePuzzleUI();
}

export function revealPuzzleSolution() {
    const puzzle = state.activePuzzle;
    if (!puzzle || state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed') return;

    clearPendingRevert();
    // Ensure board starts from the clean puzzle snapshot before applying the solution move
    const snap = buildPuzzleSnapshot(puzzle);
    applySnapshotToState(snap);
    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;

    const solNot = puzzle.solutions[0];
    const parsed = parseNotation(solNot);
    if (parsed) {
        const player = state.turn;
        const stateBefore = buildPuzzleSnapshot(puzzle);
        if (parsed.type === 'pawn') {
            const fromPos = player === 1 ? { ...state.p1Pos } : { ...state.p2Pos };
            if (player === 1) state.p1Pos = { x: parsed.x, y: parsed.y };
            else state.p2Pos = { x: parsed.x, y: parsed.y };
            const stateAfter = {
                p1Pos: { ...state.p1Pos },
                p2Pos: { ...state.p2Pos },
                p1Walls: state.p1Walls,
                p2Walls: state.p2Walls,
                hWalls: new Map(state.hWalls),
                vWalls: new Map(state.vWalls),
                turn: player === 1 ? 2 : 1
            };
            state.history.push({
                id: 1,
                type: 'move',
                player,
                from: fromPos,
                to: { x: parsed.x, y: parsed.y },
                notation: formatMoveNotation({ type: 'move', to: { x: parsed.x, y: parsed.y } }),
                stateBefore,
                stateAfter,
                moveQuality: null,
                nnEval: null,
                evalScore: null
            });
        } else {
            const key = `${parsed.x},${parsed.y}`;
            if (parsed.wallType === 'h') state.hWalls.set(key, player);
            else state.vWalls.set(key, player);
            if (player === 1) state.p1Walls--;
            else state.p2Walls--;
            const stateAfter = {
                p1Pos: { ...state.p1Pos },
                p2Pos: { ...state.p2Pos },
                p1Walls: state.p1Walls,
                p2Walls: state.p2Walls,
                hWalls: new Map(state.hWalls),
                vWalls: new Map(state.vWalls),
                turn: player === 1 ? 2 : 1
            };
            state.history.push({
                id: 1,
                type: 'wall',
                player,
                x: parsed.x,
                y: parsed.y,
                wallType: parsed.wallType,
                notation: formatMoveNotation({ type: 'wall', x: parsed.x, y: parsed.y, wallType: parsed.wallType }),
                stateBefore,
                stateAfter,
                moveQuality: null,
                nnEval: null,
                evalScore: null
            });
        }
        state.historyIndex = 1;
        state.turn = player === 1 ? 2 : 1;
    }

    state.puzzleStatus = 'revealed';
    state.puzzleLocked = true;
    progress.streak = 0;
    saveProgress();

    renderPuzzleSolutionVisuals(puzzle, solNot);
    playSound('move');

    if (boardActions) {
        boardActions.renderPlacedWalls();
        boardActions.updatePawnPositions();
        boardActions.updateUI();
        if (boardActions.renderMatchHistoryUI) boardActions.renderMatchHistoryUI();
    }
    updatePuzzleUI();
}

export function verifyPuzzleMove() {
    const puzzle = state.activePuzzle;
    if (!puzzle || state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed') return;
    if (state.history.length === 0) return;

    const lastPlayed = state.history[state.history.length - 1];
    const playedNot = (lastPlayed.notation || '').toLowerCase();
    const accepted = puzzle.solutions.map(s => s.toLowerCase());
    const isCorrect = accepted.includes(playedNot);

    if (isCorrect) {
        clearPendingRevert();
        state.puzzleStatus = 'solved';
        state.puzzleLocked = true;
        const solveType = state.puzzleHintLevel > 0 ? 'hinted' : 'clean';
        const prev = progress.solved[puzzle.id];
        if (!prev || (prev === 'hinted' && solveType === 'clean')) {
            progress.solved[puzzle.id] = solveType;
        }
        if (state.puzzleAttempts === 0 && state.puzzleHintLevel === 0) {
            progress.streak = (progress.streak || 0) + 1;
        } else if (state.puzzleAttempts > 0) {
            progress.streak = 0;
        }
        saveProgress();

        playSound('win');
        renderPuzzleSolutionVisuals(puzzle, playedNot);

        if (boardActions) {
            boardActions.updateUI();
        }
        updatePuzzleUI();
    } else {
        state.puzzleAttempts++;
        state.puzzleStatus = 'wrong';
        state.puzzleWrongMove = playedNot;
        state.puzzleLocked = true;
        progress.streak = 0;
        saveProgress();

        playSound('error');
        updatePuzzleUI();

        clearPendingRevert();
        state.puzzleRevertTimer = setTimeout(() => {
            state.puzzleRevertTimer = null;
            if (!state.activePuzzle || state.activePuzzle.id !== puzzle.id) return;
            const snap = buildPuzzleSnapshot(puzzle);
            applySnapshotToState(snap);
            state.history = [];
            state.historyIndex = 0;
            state.lastMoveQuality = null;
            state.previousPrecomputedEvaluations = null;
            state.precomputedEvaluations = null;
            state.puzzleStatus = 'unsolved';
            state.puzzleLocked = false;
            if (boardActions) {
                boardActions.renderPlacedWalls();
                boardActions.updatePawnPositions();
                boardActions.updateUI();
                if (boardActions.renderMatchHistoryUI) boardActions.renderMatchHistoryUI();
            }
            updatePuzzleUI();
        }, 1100);
    }
}

export function playFromCurrentPuzzle() {
    const puzzle = state.activePuzzle;
    if (!puzzle) return;
    clearPendingRevert();

    const snap = buildPuzzleSnapshot(puzzle);
    const aiColor = puzzle.turn === 1 ? 'p2' : 'p1';

    state.activePuzzle = null;
    state.puzzleStatus = 'unsolved';
    state.puzzleLocked = false;
    state.puzzleHintLevel = 0;
    clearPuzzleOverlays();
    setBoardPuzzleClass();

    state.gameMode = 'sandbox';
    state.sandboxPhase = 'play';
    state.sandboxOpponent = 'ai';
    state.aiSettings.color = aiColor;
    state.initialSnapshot = snap;
    applySnapshotToState(snap);
    state.interactionMode = 'move';
    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;

    document.querySelectorAll('.mode-btn').forEach(btn => btn.classList.remove('active'));
    const sandboxBtn = document.getElementById('mode-sandbox');
    if (sandboxBtn) sandboxBtn.classList.add('active');

    resetMCTSTree();
    resetWorkerMCTS();
    clearHints();
    clearCustomArrows();
    setLeftPanelView('settings');

    if (boardActions) {
        boardActions.renderPlacedWalls();
        boardActions.updatePawnPositions();
        boardActions.updateUI();
        if (boardActions.renderMatchHistoryUI) boardActions.renderMatchHistoryUI();
    }
}

export function exitPuzzleMode(options = {}) {
    if (!state.activePuzzle && !options.force) return;
    clearPendingRevert();
    state.activePuzzle = null;
    state.puzzleStatus = 'unsolved';
    state.puzzleHintLevel = 0;
    state.puzzleAttempts = 0;
    state.puzzleWrongMove = '';
    state.puzzleLocked = false;
    clearPuzzleOverlays();
    setBoardPuzzleClass();

    if (!options.keepView) {
        setLeftPanelView('settings');
    }
    if (!options.skipReset && boardActions && boardActions.updateUI) {
        boardActions.updateUI();
    }
}

export function setPuzzleFilter(filter) {
    state.puzzleFilter = filter || 'all';
    const list = getFilteredPuzzles();
    if (list.length === 0) {
        state.puzzleFilter = 'all';
    }
    const targetList = getFilteredPuzzles();
    if (!state.activePuzzle || !targetList.some(p => p.id === state.activePuzzle.id)) {
        // Jump to first unsolved in filter, or first overall
        const firstUnsolved = targetList.find(p => !progress.solved[p.id]) || targetList[0];
        if (firstUnsolved) loadPuzzle(firstUnsolved.id);
    } else {
        updatePuzzleUI();
    }
}

export function openPuzzlesFromSettings() {
    const list = getFilteredPuzzles();
    const firstUnsolved = list.find(p => !progress.solved[p.id]) || list[0];
    if (firstUnsolved) loadPuzzle(firstUnsolved.id);
    else showPuzzlesView();
}

export function initPuzzles(actions) {
    boardActions = actions;
    populatePuzzleSelector();
    updateSolvedCounts();

    const openBtn = document.getElementById('btn-open-puzzles');
    if (openBtn) openBtn.addEventListener('click', openPuzzlesFromSettings);

    const backBtn = document.getElementById('puzzle-back-to-settings');
    if (backBtn) {
        backBtn.addEventListener('click', () => {
            exitPuzzleMode({ skipReset: true });
            if (boardActions && boardActions.setGameMode) {
                boardActions.setGameMode('sandbox');
            }
        });
    }

    const selectEl = document.getElementById('puzzle-select');
    if (selectEl) {
        selectEl.addEventListener('change', (e) => {
            loadPuzzle(e.target.value);
        });
    }

    document.querySelectorAll('.puzzle-filter-chip[data-puzzle-filter]').forEach(chip => {
        chip.addEventListener('click', () => {
            setPuzzleFilter(chip.dataset.puzzleFilter);
        });
    });

    const prevBtn = document.getElementById('puzzle-prev');
    if (prevBtn) prevBtn.addEventListener('click', () => stepPuzzle(-1));

    const nextBtn = document.getElementById('puzzle-next');
    if (nextBtn) nextBtn.addEventListener('click', () => stepPuzzle(1));

    const hintBtn = document.getElementById('puzzle-btn-hint');
    if (hintBtn) hintBtn.addEventListener('click', givePuzzleHint);

    const revealBtn = document.getElementById('puzzle-btn-reveal');
    if (revealBtn) revealBtn.addEventListener('click', revealPuzzleSolution);

    const nextDoneBtn = document.getElementById('puzzle-btn-next-done');
    if (nextDoneBtn) nextDoneBtn.addEventListener('click', () => stepPuzzle(1));

    const retryBtn = document.getElementById('puzzle-btn-retry');
    if (retryBtn) retryBtn.addEventListener('click', retryCurrentPuzzle);

    const playHereBtn = document.getElementById('puzzle-btn-play-here');
    if (playHereBtn) playHereBtn.addEventListener('click', playFromCurrentPuzzle);
}

import { state, isSandboxSetup, isAITurn } from './state.js';
import { playSound } from './sfx.js';
import { getPawnNotation, getWallNotation, formatMoveNotation } from './notation.js';
import { makeAIMove, resetMCTSTree } from './ai.js';
import { resetWorkerMCTS } from './worker-manager.js';
import { verifyPlaybookPracticeMove, exitPlaybookMode, updatePlaybookUI } from './playbook.js';
import { verifyPuzzleMove, exitPuzzleMode, retryCurrentPuzzle } from './puzzles.js';
import { updatePawnPositions, renderPlacedWalls } from './ui-board.js';
import { updateUI, logAction, analyzePlacedWallEfficiency, hideWallAnalyzer, clearLogs, renderMatchHistoryUI } from './ui-diagnostics.js';
import { clearHints } from './ui-hints.js';
import { clearCustomArrows } from './board-arrows.js';

import { getValidPawnMoves, findShortestPath, validateWallPlacement } from './engine.js';
import { parseNotation } from './notation.js';
import { captureStateSnapshot, analyzeMoveQuality } from './move-analysis.js';
import { jumpToHistoryState, stepHistory } from './history-navigation.js';

export { analyzeMoveQuality, jumpToHistoryState, stepHistory };

// Process pawn movement
export function executePawnMove(x, y) {
    if (state.historyIndex < state.history.length) {
        state.history = state.history.slice(0, state.historyIndex);
    }

    const player = state.turn;
    const oldPos = player === 1 ? { ...state.p1Pos } : { ...state.p2Pos };
    const stateBefore = captureStateSnapshot();

    state.previousPrecomputedEvaluations = state.precomputedEvaluations;
    state.precomputedEvaluations = null;

    if (player === 1) state.p1Pos = { x, y };
    else state.p2Pos = { x, y };

    const stateAfter = captureStateSnapshot();
    const notation = formatMoveNotation({ type: 'move', to: { x, y } });

    const historyItem = {
        id: state.history.length + 1,
        type: 'move',
        player,
        from: oldPos,
        to: { x, y },
        notation,
        stateBefore,
        stateAfter,
        moveQuality: null,
        nnEval: null,
        evalScore: null
    };

    state.history.push(historyItem);
    state.historyIndex = state.history.length;

    if (!state.activePuzzle) {
        analyzeMoveQuality({ type: 'move', to: { x, y } }, player, historyItem, stateBefore);
    }

    clearHints();
    clearCustomArrows();
    hideWallAnalyzer();

    playSound('move');

    state.turn = state.turn === 1 ? 2 : 1;

    updatePawnPositions();
    updateUI();
    renderMatchHistoryUI();
    handlePostTurn();
}

// Process wall placement
export function executeWallPlacement(x, y, wallType) {
    if (state.historyIndex < state.history.length) {
        state.history = state.history.slice(0, state.historyIndex);
    }

    const player = state.turn;
    const wallKey = `${x},${y}`;
    const stateBefore = captureStateSnapshot();

    state.previousPrecomputedEvaluations = state.precomputedEvaluations;
    state.precomputedEvaluations = null;

    if (wallType === 'h') state.hWalls.set(wallKey, player);
    else state.vWalls.set(wallKey, player);

    if (player === 1) state.p1Walls--;
    else state.p2Walls--;

    const stateAfter = captureStateSnapshot();
    const notation = formatMoveNotation({ type: 'wall', x, y, wallType });

    const historyItem = {
        id: state.history.length + 1,
        type: 'wall',
        player,
        x,
        y,
        wallType,
        notation,
        stateBefore,
        stateAfter,
        moveQuality: null,
        nnEval: null,
        evalScore: null
    };

    state.history.push(historyItem);
    state.historyIndex = state.history.length;

    if (!state.activePuzzle) {
        analyzeMoveQuality({ type: 'wall', x, y, wallType }, player, historyItem, stateBefore);
    }

    clearHints();
    clearCustomArrows();

    playSound('wall');

    state.turn = state.turn === 1 ? 2 : 1;

    renderPlacedWalls();
    updateUI();
    renderMatchHistoryUI();
    handlePostTurn();
}

// Trigger AI if in vs-AI mode (including sandbox played vs AI)
export function handlePostTurn() {
    if (state.activePuzzle) {
        verifyPuzzleMove();
        return;
    }
    if (state.p1Pos.y === 8 || state.p2Pos.y === 0) {
        return;
    }
    if (state.gameMode === 'sandbox' && state.activePlaybook && state.playbookPracticeMode) {
        verifyPlaybookPracticeMove();
    } else if (isAITurn()) {
        makeAIMove(executePawnMove, executeWallPlacement);
    }
}

// Undo Move logic
export function undoMove() {
    if (isSandboxSetup() || state.activePuzzle) return;
    if (state.history.length === 0) return;

    state.history.pop();
    jumpToHistoryState(state.history.length);

    if (isAITurn() && state.history.length > 0) {
        undoMove();
    }
}

// Reset board representation state variables
export function resetBoardState() {
    resetMCTSTree();
    resetWorkerMCTS();
    if (state.initialSnapshot) {
        const snap = state.initialSnapshot;
        state.p1Pos = { ...snap.p1Pos };
        state.p2Pos = { ...snap.p2Pos };
        state.p1Walls = snap.p1Walls;
        state.p2Walls = snap.p2Walls;
        state.hWalls = new Map(snap.hWalls);
        state.vWalls = new Map(snap.vWalls);
        state.turn = snap.turn;
    } else {
        state.p1Pos = { x: 4, y: 0 };
        state.p2Pos = { x: 4, y: 8 };
        state.p1Walls = 10;
        state.p2Walls = 10;
        state.hWalls.clear();
        state.vWalls.clear();
        state.turn = 1;
    }
    state.interactionMode = isSandboxSetup() ? 'setup-p1' : 'move';
    state.setupError = '';
    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    
    clearHints();
    hideWallAnalyzer();
    
    renderPlacedWalls();
    updatePawnPositions();
    renderMatchHistoryUI();
}

// Reset Game flow
export function resetGame() {
    if (state.activePuzzle) {
        retryCurrentPuzzle();
        return;
    }
    clearLogs();
    if (isSandboxSetup()) {
        state.initialSnapshot = null;
    }
    resetBoardState();
    
    if (state.activePlaybook) {
        state.playbookStep = 0;
        updatePlaybookUI();
    }
    
    updateUI();
    
    if (isAITurn()) {
        makeAIMove(executePawnMove, executeWallPlacement);
    }
}

// Set active Game Mode
export function setGameMode(mode, options = {}) {
    state.gameMode = mode;
    state.initialSnapshot = null;
    state.setupError = '';

    if (mode === 'sandbox') {
        state.sandboxPhase = options.startInPlay ? 'play' : 'setup';
        if (!options.startInPlay) {
            state.sandboxOpponent = 'local';
            state.setupWallOwner = 1;
        }
    } else {
        state.sandboxPhase = 'play';
    }
    
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    const activeBtn = document.getElementById(`mode-${mode}`);
    if (activeBtn) activeBtn.classList.add('active');
    
    const aiPanel = document.getElementById('ai-settings');
    if (aiPanel) {
        if (mode === 'ai') aiPanel.classList.remove('hidden');
        else aiPanel.classList.add('hidden');
    }

    const modeLabel = mode === 'sandbox'
        ? (state.sandboxPhase === 'setup' ? 'Sandbox · Setup' : 'Sandbox')
        : mode === 'pvp'
            ? 'Pass & Play'
            : 'Vs AI';
    logAction(`Game mode changed to ${modeLabel}.`, "system");
    
    if (mode !== 'sandbox') {
        exitPuzzleMode({ skipReset: true });
        exitPlaybookMode();
    } else if (!options.startInPlay) {
        exitPuzzleMode({ skipReset: true });
    }
    
    resetGame();
}

// --- SANDBOX SCENARIO SETUP ACTIONS ---

export function validateSetupPawnPosition(player, x, y) {
    if (x < 0 || x > 8 || y < 0 || y > 8) {
        return { valid: false, reason: 'Out of bounds.' };
    }
    const other = player === 1 ? state.p2Pos : state.p1Pos;
    if (x === other.x && y === other.y) {
        return { valid: false, reason: 'Cannot place both pawns on the same square.' };
    }
    const goalY = player === 1 ? 8 : 0;
    if (y === goalY) {
        return { valid: false, reason: `Player ${player} cannot start on their goal row.` };
    }
    const path = findShortestPath(x, y, goalY, state.hWalls, state.vWalls);
    if (!path) {
        return { valid: false, reason: `Player ${player} has no path to their goal from there.` };
    }
    return { valid: true, reason: '' };
}

export function tryMoveSetupPawn(player, x, y) {
    if (!isSandboxSetup()) return false;
    const check = validateSetupPawnPosition(player, x, y);
    if (!check.valid) {
        state.setupError = check.reason;
        playSound('error');
        updateUI();
        return false;
    }

    if (player === 1) state.p1Pos = { x, y };
    else state.p2Pos = { x, y };

    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    clearCustomArrows();
    playSound('move');
    updatePawnPositions();
    updateUI();
    return true;
}

export function toggleSetupWall(x, y, wallType) {
    if (!isSandboxSetup()) return false;
    const key = `${x},${y}`;
    const map = wallType === 'h' ? state.hWalls : state.vWalls;

    if (map.has(key)) {
        map.delete(key);
        state.setupError = '';
        state.previousPrecomputedEvaluations = null;
        state.precomputedEvaluations = null;
        clearCustomArrows();
        playSound('move');
        renderPlacedWalls();
        updateUI();
        return true;
    }

    const isValid = validateWallPlacement(x, y, wallType, state.p1Pos, state.p2Pos, state.hWalls, state.vWalls);
    if (!isValid) {
        state.setupError = 'Wall overlaps another wall or blocks a player\'s path.';
        playSound('error');
        updateUI();
        return false;
    }

    map.set(key, state.setupWallOwner);
    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    clearCustomArrows();
    playSound('wall');
    renderPlacedWalls();
    updateUI();
    return true;
}

export function removeSetupWall(x, y, wallType) {
    if (!isSandboxSetup()) return false;
    const key = `${x},${y}`;
    const map = wallType === 'h' ? state.hWalls : state.vWalls;
    if (!map.has(key)) return false;

    map.delete(key);
    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    clearCustomArrows();
    playSound('move');
    renderPlacedWalls();
    updateUI();
    return true;
}

export function clearSetupWalls() {
    if (!isSandboxSetup()) return;
    if (state.hWalls.size === 0 && state.vWalls.size === 0) return;

    state.hWalls.clear();
    state.vWalls.clear();
    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    clearCustomArrows();
    playSound('move');
    renderPlacedWalls();
    updateUI();
}

export function setSandboxWallCount(player, value) {
    if (!isSandboxSetup()) return;
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed)) return;
    const clamped = Math.max(0, Math.min(10, parsed));
    if (player === 1) state.p1Walls = clamped;
    else if (player === 2) state.p2Walls = clamped;
    else {
        state.p1Walls = clamped;
        state.p2Walls = clamped;
    }
    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    updateUI();
}

export function setSandboxFirstTurn(turn) {
    if (!isSandboxSetup()) return;
    state.turn = turn === 2 ? 2 : 1;
    state.setupError = '';
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;
    updateUI();
}

export function setSandboxWallOwner(owner) {
    if (!isSandboxSetup()) return;
    state.setupWallOwner = owner === 2 ? 2 : 1;
    updateUI();
}

export function setSandboxOpponent(opponent) {
    state.sandboxOpponent = opponent === 'ai' ? 'ai' : 'local';
    state.setupError = '';
    updateUI();
}

export function startSandboxGame() {
    if (state.gameMode !== 'sandbox' || state.sandboxPhase !== 'setup') return false;

    const p1Check = validateSetupPawnPosition(1, state.p1Pos.x, state.p1Pos.y);
    if (!p1Check.valid) {
        state.setupError = p1Check.reason;
        playSound('error');
        updateUI();
        return false;
    }
    const p2Check = validateSetupPawnPosition(2, state.p2Pos.x, state.p2Pos.y);
    if (!p2Check.valid) {
        state.setupError = p2Check.reason;
        playSound('error');
        updateUI();
        return false;
    }

    state.setupError = '';
    state.initialSnapshot = captureStateSnapshot();
    state.sandboxPhase = 'play';
    state.interactionMode = 'move';
    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;

    resetMCTSTree();
    resetWorkerMCTS();
    clearHints();
    clearCustomArrows();
    hideWallAnalyzer();

    updatePawnPositions();
    renderPlacedWalls();
    updateUI();
    renderMatchHistoryUI();

    if (isAITurn()) {
        makeAIMove(executePawnMove, executeWallPlacement);
    }
    return true;
}

export function editSandboxBoard() {
    if (state.gameMode !== 'sandbox') return;
    state.sandboxPhase = 'setup';
    state.interactionMode = 'setup-p1';
    state.setupError = '';
    state.history = [];
    state.historyIndex = 0;
    state.lastMoveQuality = null;
    state.previousPrecomputedEvaluations = null;
    state.precomputedEvaluations = null;

    resetMCTSTree();
    resetWorkerMCTS();
    clearHints();
    clearCustomArrows();
    hideWallAnalyzer();

    updatePawnPositions();
    renderPlacedWalls();
    updateUI();
    renderMatchHistoryUI();
}

export function resetSandboxToDefault() {
    if (state.gameMode !== 'sandbox') return;
    state.initialSnapshot = null;
    state.sandboxPhase = 'setup';
    state.setupError = '';
    resetBoardState();
    updateUI();
}

if (typeof window !== 'undefined') {
    window.resetGameCallback = resetGame;
}

function normalizeMoveData(item) {
    if (typeof item === 'string') {
        const parsed = parseNotation(item);
        if (!parsed) throw new Error(`Invalid move notation string: "${item}"`);
        if (parsed.type === 'pawn') {
            return { type: 'move', to: { x: parsed.x, y: parsed.y } };
        } else {
            return { type: 'wall', x: parsed.x, y: parsed.y, wallType: parsed.wallType };
        }
    }
    
    if (item && typeof item === 'object') {
        if (item.notation) {
            const parsed = parseNotation(item.notation);
            if (parsed) {
                if (parsed.type === 'pawn') {
                    return { type: 'move', to: { x: parsed.x, y: parsed.y } };
                } else {
                    return { type: 'wall', x: parsed.x, y: parsed.y, wallType: parsed.wallType };
                }
            }
        }
        
        if (item.type === 'move' || item.type === 'pawn') {
            const x = item.to ? item.to.x : item.x;
            const y = item.to ? item.to.y : item.y;
            if (x === undefined || y === undefined || isNaN(x) || isNaN(y)) {
                throw new Error(`Invalid pawn move coordinates in object: ${JSON.stringify(item)}`);
            }
            return { type: 'move', to: { x: Number(x), y: Number(y) } };
        }
        
        if (item.type === 'wall') {
            const x = Number(item.x);
            const y = Number(item.y);
            const wallType = item.wallType || item.orientation;
            if (isNaN(x) || isNaN(y) || !wallType) {
                throw new Error(`Invalid wall placement parameters in object: ${JSON.stringify(item)}`);
            }
            return { type: 'wall', x, y, wallType: wallType.toLowerCase() };
        }
    }

    throw new Error(`Unrecognized move item format: ${JSON.stringify(item)}`);
}

export function importGameFromJSON(parsedData) {
    let movesList = [];
    if (Array.isArray(parsedData)) {
        movesList = parsedData;
    } else if (parsedData && Array.isArray(parsedData.history)) {
        movesList = parsedData.history;
    } else if (parsedData && Array.isArray(parsedData.moves)) {
        movesList = parsedData.moves;
    } else {
        throw new Error("Invalid JSON structure: Expected a game export object, or an array of moves in 'history' / 'moves'.");
    }

    if (movesList.length === 0) {
        throw new Error("No moves found in the provided JSON data.");
    }

    if (state.gameMode === 'sandbox') {
        state.sandboxPhase = 'play';
        state.sandboxOpponent = 'local';
    }
    state.initialSnapshot = null;
    resetBoardState();

    for (let i = 0; i < movesList.length; i++) {
        const rawMove = movesList[i];
        const normalized = normalizeMoveData(rawMove);
        const player = state.turn;
        const stateBefore = captureStateSnapshot();

        state.previousPrecomputedEvaluations = state.precomputedEvaluations;
        state.precomputedEvaluations = null;

        if (normalized.type === 'move') {
            const { x, y } = normalized.to;
            const active = player === 1 ? state.p1Pos : state.p2Pos;
            const passive = player === 1 ? state.p2Pos : state.p1Pos;
            
            const validMoves = getValidPawnMoves(active.x, active.y, passive.x, passive.y, state.hWalls, state.vWalls);
            const isValid = validMoves.some(m => m.x === x && m.y === y);
            if (!isValid) {
                const pawnNot = getPawnNotation(x, y);
                throw new Error(`Move ${i + 1} (P${player}): Move to ${pawnNot} from (${active.x},${active.y}) is illegal.`);
            }

            const oldPos = { ...active };
            if (player === 1) state.p1Pos = { x, y };
            else state.p2Pos = { x, y };

            const stateAfter = captureStateSnapshot();
            const notation = formatMoveNotation({ type: 'move', to: { x, y } });

            const historyItem = {
                id: state.history.length + 1,
                type: 'move',
                player,
                from: oldPos,
                to: { x, y },
                notation,
                stateBefore,
                stateAfter,
                moveQuality: null,
                nnEval: null,
                evalScore: null
            };

            state.history.push(historyItem);
            state.historyIndex = state.history.length;
            analyzeMoveQuality({ type: 'move', to: { x, y } }, player, historyItem, stateBefore, { sync: true, depth: 4 });
        } else if (normalized.type === 'wall') {
            const { x, y, wallType } = normalized;
            const wallsLeft = player === 1 ? state.p1Walls : state.p2Walls;
            if (wallsLeft <= 0) {
                throw new Error(`Move ${i + 1} (P${player}): P${player} has no remaining walls.`);
            }

            const key = `${x},${y}`;
            if (wallType === 'h') {
                if (state.hWalls.has(key) || state.vWalls.has(key)) {
                    throw new Error(`Move ${i + 1} (P${player}): Wall collision at ${getWallNotation(x, y, wallType)}.`);
                }
                if (state.hWalls.has(`${x - 1},${y}`) || state.hWalls.has(`${x + 1},${y}`)) {
                    throw new Error(`Move ${i + 1} (P${player}): Overlaps horizontal wall at ${getWallNotation(x, y, wallType)}.`);
                }
                state.hWalls.set(key, player);
            } else {
                if (state.hWalls.has(key) || state.vWalls.has(key)) {
                    throw new Error(`Move ${i + 1} (P${player}): Wall collision at ${getWallNotation(x, y, wallType)}.`);
                }
                if (state.vWalls.has(`${x},${y - 1}`) || state.vWalls.has(`${x},${y + 1}`)) {
                    throw new Error(`Move ${i + 1} (P${player}): Overlaps vertical wall at ${getWallNotation(x, y, wallType)}.`);
                }
                state.vWalls.set(key, player);
            }

            const p1Path = findShortestPath(state.p1Pos.x, state.p1Pos.y, 8, state.hWalls, state.vWalls);
            const p2Path = findShortestPath(state.p2Pos.x, state.p2Pos.y, 0, state.hWalls, state.vWalls);

            if (!p1Path || !p2Path) {
                if (wallType === 'h') state.hWalls.delete(key);
                else state.vWalls.delete(key);
                throw new Error(`Move ${i + 1} (P${player}): Wall at ${getWallNotation(x, y, wallType)} blocks a player's goal.`);
            }

            if (player === 1) state.p1Walls--;
            else state.p2Walls--;

            const stateAfter = captureStateSnapshot();
            const notation = formatMoveNotation({ type: 'wall', x, y, wallType });

            const historyItem = {
                id: state.history.length + 1,
                type: 'wall',
                player,
                x,
                y,
                wallType,
                notation,
                stateBefore,
                stateAfter,
                moveQuality: null,
                nnEval: null,
                evalScore: null
            };

            state.history.push(historyItem);
            state.historyIndex = state.history.length;
            analyzeMoveQuality({ type: 'wall', x, y, wallType }, player, historyItem, stateBefore, { sync: true, depth: 4 });
        }

        state.turn = state.turn === 1 ? 2 : 1;
    }

    renderPlacedWalls();
    updatePawnPositions();
    updateUI();
    renderMatchHistoryUI();
}

import { state, isSandboxSetup, isAITurn } from './state.js';
import { findShortestPath, getValidPawnMoves } from './engine.js';
import { getBestMoves, getBestMovesAndThreats } from './ai.js';
import { renderHints, clearHints } from './ui-hints.js';
import { getWallNotation } from './notation.js';
import { updateEvalBar } from './ui-eval-bar.js';
import { checkGameVictory } from './ui-modal.js';
import { setShortestPathArrows } from './board-arrows.js';
import { getHintsInWorker } from './worker-manager.js';
import { syncCustomDropdown } from './ui-dropdown.js';

export {
    getBoardStateKey,
    showEvalBarLoading,
    updateEvalBarUI,
    precomputeNextMoves,
    updateEvalBar
} from './ui-eval-bar.js';

export {
    setHistoryJumpCallback,
    renderMatchHistoryUI,
    logAction,
    clearLogs,
    removeLastLog
} from './ui-history.js';

export {
    triggerGameOver,
    checkGameVictory
} from './ui-modal.js';

export function updateActionBarUI() {
    const actionBar = document.getElementById('action-selection-bar');
    const setupBar = document.getElementById('setup-action-bar');
    const inSetup = isSandboxSetup();

    if (actionBar) {
        actionBar.classList.toggle('hidden', inSetup);
        actionBar.classList.remove('p1-turn', 'p2-turn');
        actionBar.classList.add('action-selection-bar', `p${state.turn}-turn`);
    }
    if (setupBar) {
        setupBar.classList.toggle('hidden', !inSetup);
    }

    const undoBtn = document.getElementById('btn-undo');
    if (undoBtn) {
        undoBtn.disabled = inSetup || Boolean(state.activePuzzle) || state.history.length === 0 || state.trainingWatchActive;
    }

    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) {
        const hintLabel = hintBtn.querySelector('.hint-btn-label') || hintBtn;
        if (state.activePuzzle) {
            hintLabel.textContent = 'Hint';
            hintBtn.disabled = state.puzzleLocked || state.puzzleStatus === 'solved' || state.puzzleStatus === 'revealed' || state.puzzleHintLevel >= state.activePuzzle.hints.length;
            hintBtn.classList.remove('btn-accent', 'btn-gold');
            hintBtn.classList.add('btn-secondary');
        } else {
            hintLabel.textContent = state.hintOn ? 'Hint: On' : 'Hint: Off';
            hintBtn.disabled = state.trainingWatchActive;
        }
    }

    if (inSetup) {
        const btnP1 = document.getElementById('btn-setup-p1');
        const btnP2 = document.getElementById('btn-setup-p2');
        const btnSH = document.getElementById('btn-setup-wall-h');
        const btnSV = document.getElementById('btn-setup-wall-v');
        const btnErase = document.getElementById('btn-setup-erase');
        const hasWalls = state.hWalls.size + state.vWalls.size > 0;
        if (!hasWalls && state.interactionMode === 'setup-erase') {
            state.interactionMode = 'setup-p1';
        }

        [btnP1, btnP2, btnSH, btnSV, btnErase].forEach(b => b && b.classList.remove('active'));
        if (state.interactionMode === 'setup-p1' && btnP1) btnP1.classList.add('active');
        else if (state.interactionMode === 'setup-p2' && btnP2) btnP2.classList.add('active');
        else if (state.interactionMode === 'wall-h' && btnSH) btnSH.classList.add('active');
        else if (state.interactionMode === 'wall-v' && btnSV) btnSV.classList.add('active');
        else if (state.interactionMode === 'setup-erase' && btnErase) btnErase.classList.add('active');

        if (btnErase) btnErase.disabled = !hasWalls || state.trainingWatchActive;
        return;
    }

    if (!actionBar) return;

    const btnMove = document.getElementById('btn-mode-move');
    const btnWallH = document.getElementById('btn-mode-wall-h');
    const btnWallV = document.getElementById('btn-mode-wall-v');

    if (!btnMove || !btnWallH || !btnWallV) return;

    const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
    if (wallsLeft <= 0 && state.interactionMode !== 'move') {
        state.interactionMode = 'move';
    }

    btnMove.classList.remove('active');
    btnWallH.classList.remove('active');
    btnWallV.classList.remove('active');

    if (state.interactionMode === 'move') {
        btnMove.classList.add('active');
    } else if (state.interactionMode === 'wall-h') {
        btnWallH.classList.add('active');
    } else if (state.interactionMode === 'wall-v') {
        btnWallV.classList.add('active');
    }

    const aiTurn = isAITurn();
    const isPlaybookViewing = state.activePlaybook !== null && !state.playbookPracticeMode;
    const isPuzzleLocked = state.activePuzzle !== null && (
        state.puzzleLocked ||
        state.puzzleStatus === 'solved' ||
        state.puzzleStatus === 'revealed'
    );
    const isLocked = aiTurn || isPlaybookViewing || isPuzzleLocked || state.trainingWatchActive;

    btnMove.disabled = isLocked;
    btnWallH.disabled = isLocked || (wallsLeft <= 0);
    btnWallV.disabled = isLocked || (wallsLeft <= 0);
}

export function updateSandboxPanelUI() {
    const hudMode = document.getElementById('hud-mode');
    if (hudMode) {
        if (state.activePuzzle) {
            hudMode.textContent = 'Mode: Puzzle';
        } else if (state.gameMode === 'sandbox') {
            if (state.activePlaybook) {
                hudMode.textContent = 'Mode: Sandbox · Playbook';
            } else if (state.sandboxPhase === 'setup') {
                hudMode.textContent = 'Mode: Sandbox · Setup';
            } else {
                hudMode.textContent = state.sandboxOpponent === 'ai'
                    ? 'Mode: Sandbox · Vs AI'
                    : 'Mode: Sandbox · Local';
            }
        } else if (state.gameMode === 'pvp') {
            hudMode.textContent = 'Mode: Pass & Play';
        } else {
            hudMode.textContent = 'Mode: Vs AI';
        }
    }

    const sandboxPanel = document.getElementById('sandbox-settings');
    if (!sandboxPanel) return;

    const showSandbox = state.gameMode === 'sandbox' && !state.activePlaybook && !state.activePuzzle;
    sandboxPanel.classList.toggle('hidden', !showSandbox);
    if (!showSandbox) return;

    const inSetup = state.sandboxPhase === 'setup';
    const setupControls = document.getElementById('sandbox-setup-controls');
    const playControls = document.getElementById('sandbox-play-controls');
    const phasePill = document.getElementById('sandbox-phase-pill');

    if (setupControls) setupControls.classList.toggle('hidden', !inSetup);
    if (playControls) playControls.classList.toggle('hidden', inSetup);
    if (phasePill) {
        phasePill.textContent = inSetup ? 'Editing' : 'Playing';
        phasePill.classList.toggle('playing', !inSetup);
    }

    const p1Input = document.getElementById('sandbox-p1-walls-input');
    const p2Input = document.getElementById('sandbox-p2-walls-input');
    const p1Dec = document.getElementById('sandbox-p1-walls-dec');
    const p1Inc = document.getElementById('sandbox-p1-walls-inc');
    const p2Dec = document.getElementById('sandbox-p2-walls-dec');
    const p2Inc = document.getElementById('sandbox-p2-walls-inc');

    if (p1Input && document.activeElement !== p1Input) p1Input.value = String(state.p1Walls);
    if (p2Input && document.activeElement !== p2Input) p2Input.value = String(state.p2Walls);
    if (p1Dec) p1Dec.disabled = state.p1Walls <= 0;
    if (p1Inc) p1Inc.disabled = state.p1Walls >= 10;
    if (p2Dec) p2Dec.disabled = state.p2Walls <= 0;
    if (p2Inc) p2Inc.disabled = state.p2Walls >= 10;

    document.querySelectorAll('.preset-chip[data-both-walls]').forEach(chip => {
        const val = parseInt(chip.dataset.bothWalls, 10);
        chip.classList.toggle('active', state.p1Walls === val && state.p2Walls === val);
    });

    const turnP1 = document.getElementById('sandbox-turn-p1');
    const turnP2 = document.getElementById('sandbox-turn-p2');
    if (turnP1) turnP1.classList.toggle('active', state.turn === 1);
    if (turnP2) turnP2.classList.toggle('active', state.turn === 2);

    const ownerP1 = document.getElementById('sandbox-wall-owner-p1');
    const ownerP2 = document.getElementById('sandbox-wall-owner-p2');
    if (ownerP1) ownerP1.classList.toggle('active', state.setupWallOwner === 1);
    if (ownerP2) ownerP2.classList.toggle('active', state.setupWallOwner === 2);

    const oppLocal = document.getElementById('sandbox-opp-local');
    const oppAI = document.getElementById('sandbox-opp-ai');
    const aiColorRow = document.getElementById('sandbox-ai-color-row');
    const sandboxAiColor = document.getElementById('sandbox-ai-color');
    const mainAiColor = document.getElementById('ai-color');

    if (oppLocal) oppLocal.classList.toggle('active', state.sandboxOpponent === 'local');
    if (oppAI) oppAI.classList.toggle('active', state.sandboxOpponent === 'ai');
    if (aiColorRow) aiColorRow.classList.toggle('hidden', state.sandboxOpponent !== 'ai');
    if (sandboxAiColor && sandboxAiColor.value !== state.aiSettings.color) {
        sandboxAiColor.value = state.aiSettings.color;
        syncCustomDropdown(sandboxAiColor);
    }
    if (mainAiColor && mainAiColor.value !== state.aiSettings.color) {
        mainAiColor.value = state.aiSettings.color;
        syncCustomDropdown(mainAiColor);
    }

    const totalPlacedWalls = state.hWalls.size + state.vWalls.size;
    const clearWallsBtn = document.getElementById('btn-sandbox-clear-walls');
    if (clearWallsBtn) {
        clearWallsBtn.textContent = totalPlacedWalls > 0 ? `Clear Walls (${totalPlacedWalls})` : 'Clear Walls';
        clearWallsBtn.disabled = totalPlacedWalls === 0;
    }

    const errorEl = document.getElementById('sandbox-setup-error');
    if (errorEl) {
        errorEl.textContent = state.setupError || '';
        errorEl.classList.toggle('hidden', !state.setupError);
    }

    const summaryEl = document.getElementById('sandbox-scenario-summary');
    if (summaryEl && !inSetup) {
        const snap = state.initialSnapshot;
        const oppLabel = state.sandboxOpponent === 'ai'
            ? `Vs AI (${state.aiSettings.color === 'p1' ? 'P1' : 'P2'})`
            : 'Local 2P';
        const startTurn = snap ? snap.turn : state.turn;
        const p1W = snap ? snap.p1Walls : state.p1Walls;
        const p2W = snap ? snap.p2Walls : state.p2Walls;
        const wallCount = snap ? (snap.hWalls.size + snap.vWalls.size) : totalPlacedWalls;
        summaryEl.textContent = `${oppLabel} · Started P${startTurn} · ${p1W}w / ${p2W}w · ${wallCount} wall${wallCount === 1 ? '' : 's'}`;
    }
}

export function updateUI() {
    state.keyboardSelectedCell = null;
    document.querySelectorAll('.board-cell.keyboard-highlight').forEach(c => c.classList.remove('keyboard-highlight'));

    const inSetup = isSandboxSetup();
    updateActionBarUI();
    updateSandboxPanelUI();

    const boardEl = document.getElementById('board');
    if (boardEl) {
        boardEl.classList.remove('mode-move', 'mode-wall-h', 'mode-wall-v', 'mode-setup-p1', 'mode-setup-p2', 'mode-setup-erase', 'sandbox-setup');
        boardEl.classList.add(`mode-${state.interactionMode}`);
        if (inSetup) {
            boardEl.classList.add('sandbox-setup');
        }
    }

    const turnHud = document.getElementById('hud-turn');
    const p1Card = document.getElementById('p1-card');
    const p2Card = document.getElementById('p2-card');

    p1Card.classList.remove('active');
    p2Card.classList.remove('active');

    if (state.turn === 1) {
        turnHud.textContent = inSetup ? "First: Player 1 (Blue)" : "Turn: Player 1 (Blue)";
        turnHud.dataset.turn = "1";
        turnHud.style.borderColor = "";
        turnHud.style.color = "";
        p1Card.classList.add('active');
    } else {
        turnHud.textContent = inSetup ? "First: Player 2 (Amber)" : "Turn: Player 2 (Amber)";
        turnHud.dataset.turn = "2";
        turnHud.style.borderColor = "";
        turnHud.style.color = "";
        p2Card.classList.add('active');
    }

    document.getElementById('p1-walls-count').textContent = state.p1Walls;
    document.getElementById('p2-walls-count').textContent = state.p2Walls;

    const p1Pips = document.getElementById('p1-wall-pips');
    if (p1Pips) {
        for (let i = 0; i < p1Pips.children.length; i++) {
            p1Pips.children[i].classList.toggle('used', i >= state.p1Walls);
        }
    }
    const p2Pips = document.getElementById('p2-wall-pips');
    if (p2Pips) {
        for (let i = 0; i < p2Pips.children.length; i++) {
            p2Pips.children[i].classList.toggle('used', i >= state.p2Walls);
        }
    }

    const p1Path = findShortestPath(state.p1Pos.x, state.p1Pos.y, 8, state.hWalls, state.vWalls);
    const p2Path = findShortestPath(state.p2Pos.x, state.p2Pos.y, 0, state.hWalls, state.vWalls);

    const p1Len = p1Path ? p1Path.length - 1 : Infinity;
    const p2Len = p2Path ? p2Path.length - 1 : Infinity;

    document.getElementById('p1-path-len').textContent = p1Len === Infinity ? 'Blocked' : p1Len;
    document.getElementById('p2-path-len').textContent = p2Len === Infinity ? 'Blocked' : p2Len;

    const diagP1 = document.getElementById('diag-p1-dist');
    if (diagP1) diagP1.textContent = p1Len;
    const diagP2 = document.getElementById('diag-p2-dist');
    if (diagP2) diagP2.textContent = p2Len;

    const tempoDiff = p2Len - p1Len;
    const tempoEl = document.getElementById('diag-tempo-diff');
    if (tempoEl) {
        tempoEl.textContent = tempoDiff > 0 ? `+${tempoDiff} P1` : tempoDiff < 0 ? `${tempoDiff} P2` : '0 (Equal)';
        tempoEl.style.color = tempoDiff > 0 ? 'var(--color-p1)' : tempoDiff < 0 ? 'var(--color-p2)' : 'var(--color-text-muted)';
    }

    document.querySelectorAll('.board-cell').forEach(cell => {
        cell.classList.remove('valid-move', 'p1-path', 'p2-path', 'setup-valid-target', 'setup-drop-hover', 'setup-drop-invalid', 'p2-drop');
    });

    setShortestPathArrows(p1Path, p2Path);

    const aiTurn = isAITurn();
    const isPlaybookViewing = state.activePlaybook !== null && !state.playbookPracticeMode;
    const isPuzzleLocked = state.activePuzzle !== null && (
        state.puzzleLocked ||
        state.puzzleStatus === 'solved' ||
        state.puzzleStatus === 'revealed'
    );

    if (inSetup) {
        if (state.interactionMode === 'setup-p1' || state.interactionMode === 'setup-p2') {
            const player = state.interactionMode === 'setup-p1' ? 1 : 2;
            const other = player === 1 ? state.p2Pos : state.p1Pos;
            const goalY = player === 1 ? 8 : 0;
            for (let y = 0; y < 9; y++) {
                if (y === goalY) continue;
                for (let x = 0; x < 9; x++) {
                    if (x === other.x && y === other.y) continue;
                    const path = findShortestPath(x, y, goalY, state.hWalls, state.vWalls);
                    if (path) {
                        const cell = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
                        if (cell) cell.classList.add('setup-valid-target');
                    }
                }
            }
        }
    } else if (!aiTurn && !isPlaybookViewing && !isPuzzleLocked && state.interactionMode === 'move') {
        const active = state.turn === 1 ? state.p1Pos : state.p2Pos;
        const passive = state.turn === 1 ? state.p2Pos : state.p1Pos;

        const moves = getValidPawnMoves(active.x, active.y, passive.x, passive.y, state.hWalls, state.vWalls);
        moves.forEach(m => {
            const cell = document.querySelector(`.board-cell[data-x="${m.x}"][data-y="${m.y}"]`);
            if (cell) cell.classList.add('valid-move');
        });
    }

    if (!inSetup && !state.activePuzzle) {
        checkGameVictory(p1Len, p2Len);
    }
    updateEvalBar();

    if (state.hintOn && !inSetup && !aiTurn && !isPlaybookViewing && !state.activePuzzle) {
        const turnSnapshot = state.turn;
        const historyIndexSnapshot = state.historyIndex;

        getHintsInWorker(state)
            .then(res => {
                if (state.hintOn && !isSandboxSetup() && state.turn === turnSnapshot && state.historyIndex === historyIndexSnapshot) {
                    renderHints(res.bestMoves || [], res.threatMoves || []);
                }
            })
            .catch(err => {
                console.warn('AlphaZero hints unavailable:', err);
                if (state.hintOn && state.turn === turnSnapshot && state.historyIndex === historyIndexSnapshot) {
                    clearHints();
                }
            });
    } else {
        clearHints();
    }
}

export function analyzePlacedWallEfficiency(x, y, type, playerWhoPlaced) {}

export function hideWallAnalyzer() {}

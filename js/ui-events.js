import { state, isSandboxSetup, isAITurn } from './state.js';
import { playSound } from './sfx.js';
import { updateUI, logAction, setHistoryJumpCallback } from './ui-diagnostics.js';
import { clearHints } from './ui-hints.js';
import { showExportModal, showImportModal } from './ui-modal.js';
import { givePuzzleHint } from './puzzles.js';
import {
    executeWallPlacement,
    undoMove,
    resetGame,
    setGameMode,
    jumpToHistoryState,
    stepHistory,
    setSandboxWallCount,
    setSandboxFirstTurn,
    setSandboxWallOwner,
    setSandboxOpponent,
    clearSetupWalls,
    startSandboxGame,
    editSandboxBoard,
    resetSandboxToDefault
} from './game.js';

export function setInteractionMode(mode) {
    if (state.trainingWatchActive) return;
    if (isAITurn()) return;

    state.interactionMode = mode;
    const preview = document.getElementById('preview-wall');
    if (preview) preview.classList.remove('visible');
    updateUI();
}

export function toggleHintMode() {
    if (state.trainingWatchActive) return;
    if (state.activePuzzle) {
        givePuzzleHint();
        return;
    }
    state.hintOn = !state.hintOn;
    const hintBtn = document.getElementById('btn-hint');
    const hintLabel = hintBtn ? (hintBtn.querySelector('.hint-btn-label') || hintBtn) : null;
    if (state.hintOn) {
        if (hintBtn) {
            hintLabel.textContent = 'Hint: On';
            hintBtn.classList.remove('btn-secondary', 'btn-accent');
            hintBtn.classList.add('btn-gold');
        }
    } else {
        if (hintBtn) {
            hintLabel.textContent = 'Hint: Off';
            hintBtn.classList.remove('btn-accent', 'btn-gold');
            hintBtn.classList.add('btn-secondary');
        }
        clearHints();
    }
    updateUI();
}

function setupHintWallDelegation() {
    const boardEl = document.getElementById('board');
    if (!boardEl) return;

    boardEl.addEventListener('mousemove', (e) => {
        if (state.trainingWatchActive || isSandboxSetup() || state.activePuzzle) return;
        if (e.target.classList.contains('hint-wall')) {
            if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
            const x = parseInt(e.target.dataset.x);
            const y = parseInt(e.target.dataset.y);
            const type = e.target.dataset.type;

            if (isAITurn()) return;

            const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
            if (wallsLeft <= 0) return;

            const preview = document.getElementById('preview-wall');
            if (preview) {
                preview.className = `preview-wall visible ${type === 'h' ? 'horizontal' : 'vertical'} ${state.turn === 1 ? 'p1-preview' : 'p2-preview'}`;
                if (type === 'h') {
                    preview.style.gridColumn = `${2 * x + 1} / span 3`;
                    preview.style.gridRow = `${16 - 2 * y}`;
                } else {
                    preview.style.gridColumn = `${2 * x + 2}`;
                    preview.style.gridRow = `${15 - 2 * y} / span 3`;
                }
            }
        }
    });

    boardEl.addEventListener('mouseout', (e) => {
        if (e.target.classList.contains('hint-wall')) {
            if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
            const preview = document.getElementById('preview-wall');
            if (preview) preview.classList.remove('visible');
        }
    });

    boardEl.addEventListener('click', (e) => {
        if (state.trainingWatchActive || isSandboxSetup() || state.activePuzzle) return;
        if (e.target.classList.contains('hint-wall')) {
            if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
            const x = parseInt(e.target.dataset.x);
            const y = parseInt(e.target.dataset.y);
            const type = e.target.dataset.type;

            if (isAITurn()) return;

            const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
            if (wallsLeft <= 0) {
                playSound('error');
                logAction("Error: No walls left!", "system");
                return;
            }

            executeWallPlacement(x, y, type);
        }
    });
}

function initSandboxEvents() {
    document.querySelectorAll('#setup-action-bar [data-setup-action]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isSandboxSetup()) return;
            setInteractionMode(btn.dataset.setupAction);
        });
    });

    const bindWallStepper = (player, decId, incId, inputId) => {
        const decBtn = document.getElementById(decId);
        const incBtn = document.getElementById(incId);
        const inputEl = document.getElementById(inputId);
        if (decBtn) {
            decBtn.addEventListener('click', () => {
                const curr = player === 1 ? state.p1Walls : state.p2Walls;
                setSandboxWallCount(player, curr - 1);
            });
        }
        if (incBtn) {
            incBtn.addEventListener('click', () => {
                const curr = player === 1 ? state.p1Walls : state.p2Walls;
                setSandboxWallCount(player, curr + 1);
            });
        }
        if (inputEl) {
            inputEl.addEventListener('input', () => {
                if (inputEl.value === '') return;
                setSandboxWallCount(player, inputEl.value);
            });
            inputEl.addEventListener('change', () => {
                const val = inputEl.value === '' ? (player === 1 ? state.p1Walls : state.p2Walls) : inputEl.value;
                setSandboxWallCount(player, val);
                inputEl.value = String(player === 1 ? state.p1Walls : state.p2Walls);
            });
            inputEl.addEventListener('blur', () => {
                inputEl.value = String(player === 1 ? state.p1Walls : state.p2Walls);
            });
        }
    };

    bindWallStepper(1, 'sandbox-p1-walls-dec', 'sandbox-p1-walls-inc', 'sandbox-p1-walls-input');
    bindWallStepper(2, 'sandbox-p2-walls-dec', 'sandbox-p2-walls-inc', 'sandbox-p2-walls-input');

    document.querySelectorAll('.preset-chip[data-both-walls]').forEach(chip => {
        chip.addEventListener('click', () => {
            setSandboxWallCount(0, chip.dataset.bothWalls);
        });
    });

    const turnP1 = document.getElementById('sandbox-turn-p1');
    const turnP2 = document.getElementById('sandbox-turn-p2');
    if (turnP1) turnP1.addEventListener('click', () => setSandboxFirstTurn(1));
    if (turnP2) turnP2.addEventListener('click', () => setSandboxFirstTurn(2));

    const ownerP1 = document.getElementById('sandbox-wall-owner-p1');
    const ownerP2 = document.getElementById('sandbox-wall-owner-p2');
    if (ownerP1) ownerP1.addEventListener('click', () => setSandboxWallOwner(1));
    if (ownerP2) ownerP2.addEventListener('click', () => setSandboxWallOwner(2));

    const oppLocal = document.getElementById('sandbox-opp-local');
    const oppAI = document.getElementById('sandbox-opp-ai');
    if (oppLocal) oppLocal.addEventListener('click', () => setSandboxOpponent('local'));
    if (oppAI) oppAI.addEventListener('click', () => setSandboxOpponent('ai'));

    const sandboxAiColor = document.getElementById('sandbox-ai-color');
    if (sandboxAiColor) {
        sandboxAiColor.addEventListener('change', (e) => {
            state.aiSettings.color = e.target.value;
            if (state.gameMode === 'sandbox' && state.sandboxPhase === 'play') {
                resetGame();
            } else {
                updateUI();
            }
        });
    }

    const startBtn = document.getElementById('btn-sandbox-start');
    if (startBtn) startBtn.addEventListener('click', () => startSandboxGame());

    const clearWallsBtn = document.getElementById('btn-sandbox-clear-walls');
    if (clearWallsBtn) clearWallsBtn.addEventListener('click', () => clearSetupWalls());

    const defaultBtn = document.getElementById('btn-sandbox-default');
    if (defaultBtn) defaultBtn.addEventListener('click', () => resetSandboxToDefault());

    const editBtn = document.getElementById('btn-sandbox-edit');
    if (editBtn) editBtn.addEventListener('click', () => editSandboxBoard());

    const newBtn = document.getElementById('btn-sandbox-new');
    if (newBtn) newBtn.addEventListener('click', () => resetSandboxToDefault());
}

export function initUIEvents() {
    // Mode buttons
    document.getElementById('btn-mode-move').addEventListener('click', () => setInteractionMode('move'));
    document.getElementById('btn-mode-wall-h').addEventListener('click', () => setInteractionMode('wall-h'));
    document.getElementById('btn-mode-wall-v').addEventListener('click', () => setInteractionMode('wall-v'));

    initSandboxEvents();
    setHistoryJumpCallback(jumpToHistoryState);

    // History controls
    const btnHistFirst = document.getElementById('btn-history-first');
    const btnHistPrev = document.getElementById('btn-history-prev');
    const btnHistNext = document.getElementById('btn-history-next');
    const btnHistLatest = document.getElementById('btn-history-latest');
    const btnExportState = document.getElementById('btn-export-state');
    const btnImportState = document.getElementById('btn-import-state');

    if (btnExportState) btnExportState.addEventListener('click', () => showExportModal());
    if (btnImportState) btnImportState.addEventListener('click', () => showImportModal());
    if (btnHistFirst) btnHistFirst.addEventListener('click', () => {
        if (!isSandboxSetup() && !state.activePuzzle) jumpToHistoryState(0);
    });
    if (btnHistPrev) btnHistPrev.addEventListener('click', () => {
        if (!isSandboxSetup() && !state.activePuzzle) stepHistory(-1);
    });
    if (btnHistNext) btnHistNext.addEventListener('click', () => {
        if (!isSandboxSetup() && !state.activePuzzle) stepHistory(1);
    });
    if (btnHistLatest) btnHistLatest.addEventListener('click', () => {
        if (!isSandboxSetup() && !state.activePuzzle) jumpToHistoryState(state.history.length);
    });

    // Undo & Reset controls
    document.getElementById('btn-undo').addEventListener('click', () => {
        if (state.trainingWatchActive || isSandboxSetup() || state.activePuzzle) return;
        undoMove();
    });
    document.getElementById('btn-reset-board').addEventListener('click', () => {
        if (state.trainingWatchActive) return;
        resetGame();
    });

    // Auto-hint toggle
    const hintBtn = document.getElementById('btn-hint');
    if (hintBtn) hintBtn.addEventListener('click', toggleHintMode);

    // Setup board mouse listeners for hint walls
    setupHintWallDelegation();

    // Checkbox binds
    const chkShowPaths = document.getElementById('chk-show-paths');
    if (chkShowPaths) {
        chkShowPaths.addEventListener('change', (e) => {
            state.showPaths = e.target.checked;
            updateUI();
        });
    }

    const chkSound = document.getElementById('chk-sound');
    if (chkSound) {
        chkSound.addEventListener('change', (e) => {
            state.soundEnabled = e.target.checked;
        });
    }

    // Game Mode buttons
    document.querySelectorAll('.mode-btn[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => setGameMode(btn.dataset.mode));
    });

    // AI Difficulty select
    document.getElementById('ai-difficulty').addEventListener('change', (e) => {
        state.aiSettings.difficulty = e.target.value;
        logAction(`AI difficulty set to ${e.target.value.toUpperCase()}.`, 'system');
    });

    document.getElementById('ai-color').addEventListener('change', (e) => {
        state.aiSettings.color = e.target.value;
        resetGame();
    });

    // Modal buttons + backdrop/Escape dismissal
    const modalContainer = document.getElementById('modal-container');
    document.getElementById('modal-btn-restart').addEventListener('click', () => {
        modalContainer.classList.add('hidden');
        resetGame();
    });
    document.getElementById('modal-btn-close').addEventListener('click', () => {
        modalContainer.classList.add('hidden');
    });
    if (modalContainer) {
        modalContainer.addEventListener('click', (e) => {
            if (e.target === modalContainer) {
                modalContainer.classList.add('hidden');
            }
        });
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !modalContainer.classList.contains('hidden')) {
                modalContainer.classList.add('hidden');
            }
        });
    }
}

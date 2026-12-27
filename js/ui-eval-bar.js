import { state } from './state.js';
import { getGuaranteedWinner } from './engine.js';
import { evaluatePositionInWorker } from './worker-manager.js';

export async function evaluatePositionWithNN(p1Pos, p2Pos, hWalls, vWalls, p1Walls, p2Walls, turn) {
    const gw = getGuaranteedWinner(p1Pos, p2Pos, p1Walls, p2Walls, turn === 1, hWalls, vWalls);
    if (gw === 1) return Infinity;
    if (gw === -1) return -Infinity;

    try {
        const res = await evaluatePositionInWorker({
            p1Pos, p2Pos, hWalls, vWalls, p1Walls, p2Walls, turn
        });
        if (res && res.score !== undefined && res.score !== null) {
            return res.score;
        }
    } catch (e) {
        // Fallback to minimax handled by caller
    }

    return null;
}

export function getBoardStateKey(st) {
    const hKeys = Array.from(st.hWalls.keys()).sort().join(';');
    const vKeys = Array.from(st.vWalls.keys()).sort().join(';');
    return `${st.p1Pos.x},${st.p1Pos.y}|${st.p2Pos.x},${st.p2Pos.y}|${st.p1Walls}|${st.p2Walls}|${st.turn}|${hKeys}|${vKeys}`;
}

export function showEvalBarLoading() {
    const valEl = document.getElementById('eval-score-value');
    const bubbleEl = document.getElementById('eval-score-bubble');
    if (valEl) {
        valEl.textContent = '...';
        valEl.style.color = 'var(--color-text-muted)';
    }
    if (bubbleEl) {
        bubbleEl.classList.add('loading');
    }
}

export function updateEvalBarUI(score) {
    const fillEl = document.getElementById('eval-bar-fill');
    const valEl = document.getElementById('eval-score-value');
    const bubbleEl = document.getElementById('eval-score-bubble');
    const badgeEl = document.getElementById('eval-move-badge');
    const badgeTextEl = document.getElementById('eval-move-badge-text');

    if (!fillEl || !valEl) return;

    if (bubbleEl) {
        bubbleEl.classList.remove('loading');
    }

    const unitEl = document.querySelector('.eval-score-unit');
    let percent;
    if (score === Infinity || score >= 500) {
        percent = 100;
        valEl.textContent = '#1';
        valEl.style.color = 'var(--color-p1)';
        if (unitEl) unitEl.style.display = 'none';
    } else if (score === -Infinity || score <= -500) {
        percent = 0;
        valEl.textContent = '#2';
        valEl.style.color = 'var(--color-p2)';
        if (unitEl) unitEl.style.display = 'none';
    } else {
        if (unitEl) unitEl.style.display = 'inline';
        const limit = 120;
        const clamped = Math.max(-limit, Math.min(limit, score));
        percent = 50 + (clamped / limit) * 50;

        const displayScore = score / 10;
        if (displayScore > 0) {
            valEl.textContent = `+${displayScore.toFixed(1)}`;
            valEl.style.color = 'var(--color-p1)';
        } else if (displayScore < 0) {
            valEl.textContent = `${displayScore.toFixed(1)}`;
            valEl.style.color = 'var(--color-p2)';
        } else {
            valEl.textContent = '0.0';
            valEl.style.color = 'var(--color-text-muted)';
        }
    }

    fillEl.style.height = `${percent}%`;

    if (state.lastMoveQuality && badgeEl && badgeTextEl) {
        badgeEl.className = `eval-move-badge ${state.lastMoveQuality.classification}`;
        badgeTextEl.textContent = state.lastMoveQuality.text;
        badgeEl.classList.remove('hidden');
    } else if (badgeEl) {
        badgeEl.classList.add('hidden');
    }
}

export function precomputeNextMoves() {
    const key = getBoardStateKey(state);

    if (state.precomputedEvaluations && state.precomputedEvaluations.key === key) {
        return;
    }

    const p1PosSnapshot = { ...state.p1Pos };
    const p2PosSnapshot = { ...state.p2Pos };
    const p1WallsSnapshot = state.p1Walls;
    const p2WallsSnapshot = state.p2Walls;
    const turnSnapshot = state.turn;
    const hWallsSnapshot = new Map(state.hWalls);
    const vWallsSnapshot = new Map(state.vWalls);

    state.precomputedEvaluations = {
        key: key,
        status: 'computing',
        scores: new Map(),
        bestScore: null,
        currentEval: null
    };

    evaluatePositionWithNN(p1PosSnapshot, p2PosSnapshot, hWallsSnapshot, vWallsSnapshot, p1WallsSnapshot, p2WallsSnapshot, turnSnapshot).then(nnScore => {
        if (nnScore !== null && getBoardStateKey(state) === key) {
            state.precomputedEvaluations.currentEval = nnScore;
            state.precomputedEvaluations.status = 'done';
            const currentItem = state.historyIndex > 0 ? state.history[state.historyIndex - 1] : null;
            if (currentItem && state.historyIndex === currentItem.id) {
                currentItem.nnEval = nnScore;
            }
            updateEvalBarUI(nnScore);
        }
    });
}

export function updateEvalBar() {
    if (state.trainingWatchActive) {
        const fillEl = document.getElementById('eval-bar-fill');
        const valEl = document.getElementById('eval-score-value');
        const bubbleEl = document.getElementById('eval-score-bubble');
        if (fillEl) fillEl.style.height = '50%';
        if (valEl) {
            valEl.textContent = 'Live';
            valEl.style.color = 'var(--color-text-muted)';
        }
        if (bubbleEl) {
            bubbleEl.classList.remove('loading');
        }
        return;
    }
    if (state.activePuzzle && state.puzzleStatus !== 'solved' && state.puzzleStatus !== 'revealed') {
        const fillEl = document.getElementById('eval-bar-fill');
        const valEl = document.getElementById('eval-score-value');
        const bubbleEl = document.getElementById('eval-score-bubble');
        const unitEl = document.querySelector('.eval-score-unit');
        const badgeEl = document.getElementById('eval-move-badge');
        if (fillEl) fillEl.style.height = '50%';
        if (valEl) {
            valEl.textContent = '?';
            valEl.style.color = 'var(--color-text-muted)';
        }
        if (unitEl) unitEl.style.display = 'none';
        if (bubbleEl) bubbleEl.classList.remove('loading');
        if (badgeEl) badgeEl.classList.add('hidden');
        return;
    }
    let scoreUpdated = false;

    if (state.historyIndex > 0 && state.historyIndex <= state.history.length) {
        const currentMoveItem = state.history[state.historyIndex - 1];
        if (currentMoveItem && currentMoveItem.nnEval !== undefined && currentMoveItem.nnEval !== null) {
            updateEvalBarUI(currentMoveItem.nnEval);
            scoreUpdated = true;
        }
    }

    if (!scoreUpdated && state.precomputedEvaluations && state.precomputedEvaluations.currentEval !== null) {
        updateEvalBarUI(state.precomputedEvaluations.currentEval);
        scoreUpdated = true;
    }

    if (!scoreUpdated) {
        showEvalBarLoading();
    }

    precomputeNextMoves();
}

import { state, isSandboxSetup, isAITurn } from './state.js';
import { playSound } from './sfx.js';
import { validateWallPlacement, findShortestPath } from './engine.js';
import { logAction, updateUI } from './ui-diagnostics.js';
import {
    executePawnMove,
    executeWallPlacement,
    validateSetupPawnPosition,
    tryMoveSetupPawn,
    toggleSetupWall,
    removeSetupWall
} from './game.js';
import { toggleCustomSketchWall } from './board-arrows.js';

let draggingPawn = null;

function highlightSetupTargetsForPlayer(player) {
    document.querySelectorAll('.board-cell').forEach(c => {
        c.classList.remove('setup-valid-target', 'setup-drop-hover', 'setup-drop-invalid', 'p2-drop');
    });
    const other = player === 1 ? state.p2Pos : state.p1Pos;
    const goalY = player === 1 ? 8 : 0;
    for (let y = 0; y < 9; y++) {
        if (y === goalY) continue;
        for (let x = 0; x < 9; x++) {
            if (x === other.x && y === other.y) continue;
            if (findShortestPath(x, y, goalY, state.hWalls, state.vWalls)) {
                const cell = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
                if (cell) cell.classList.add('setup-valid-target');
            }
        }
    }
}

export function initSetupBoardInteractions() {
    const boardEl = document.getElementById('board');
    if (!boardEl) return;

    // Delegated wall erase click in Sandbox Setup Erase mode
    boardEl.addEventListener('click', (e) => {
        if (state.trainingWatchActive) return;
        if (!isSandboxSetup() || state.interactionMode !== 'setup-erase') return;
        const wallEl = e.target.closest('.placed-wall:not(.hint-wall)');
        if (!wallEl) return;
        const wx = parseInt(wallEl.dataset.x, 10);
        const wy = parseInt(wallEl.dataset.y, 10);
        const wallType = wallEl.dataset.type;
        if (!Number.isNaN(wx) && !Number.isNaN(wy) && (wallType === 'h' || wallType === 'v')) {
            removeSetupWall(wx, wy, wallType);
        }
    });

    // Direct pawn drag-and-drop (and click-to-select) during Sandbox Setup
    boardEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        if (state.trainingWatchActive || !isSandboxSetup()) return;
        const pawnEl = e.target.closest('.pawn');
        if (!pawnEl) return;

        const player = pawnEl.id === 'pawn-p1' ? 1 : pawnEl.id === 'pawn-p2' ? 2 : null;
        if (!player) return;

        e.preventDefault();
        e.stopPropagation();

        const preview = document.getElementById('preview-wall');
        if (preview) preview.classList.remove('visible');

        const startX = e.clientX;
        const startY = e.clientY;
        let hasDragged = false;
        let hoveredCell = null;

        draggingPawn = { player, pawnEl };
        highlightSetupTargetsForPlayer(player);

        const clearHover = () => {
            if (hoveredCell) {
                hoveredCell.classList.remove('setup-drop-hover', 'setup-drop-invalid', 'p2-drop');
                hoveredCell = null;
            }
        };

        const onPointerMove = (moveEvent) => {
            const dx = moveEvent.clientX - startX;
            const dy = moveEvent.clientY - startY;
            if (!hasDragged && Math.hypot(dx, dy) > 4) {
                hasDragged = true;
                pawnEl.classList.add('dragging');
            }
            if (!hasDragged) return;

            pawnEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

            const elUnder = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
            const cell = elUnder ? elUnder.closest('.board-cell') : null;
            if (cell !== hoveredCell) {
                clearHover();
                hoveredCell = cell;
                if (hoveredCell) {
                    const cx = parseInt(hoveredCell.dataset.x, 10);
                    const cy = parseInt(hoveredCell.dataset.y, 10);
                    const currPos = player === 1 ? state.p1Pos : state.p2Pos;
                    if (cx === currPos.x && cy === currPos.y) {
                        hoveredCell.classList.add('setup-drop-hover');
                        if (player === 2) hoveredCell.classList.add('p2-drop');
                    } else if (validateSetupPawnPosition(player, cx, cy).valid) {
                        hoveredCell.classList.add('setup-drop-hover');
                        if (player === 2) hoveredCell.classList.add('p2-drop');
                    } else {
                        hoveredCell.classList.add('setup-drop-invalid');
                    }
                }
            }
        };

        const onPointerUp = (upEvent) => {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('pointercancel', onPointerUp);

            clearHover();
            pawnEl.classList.remove('dragging');
            pawnEl.style.transform = '';
            draggingPawn = null;

            if (!hasDragged) {
                state.interactionMode = player === 1 ? 'setup-p1' : 'setup-p2';
                updateUI();
                return;
            }

            const elUnder = document.elementFromPoint(upEvent.clientX, upEvent.clientY);
            const cell = elUnder ? elUnder.closest('.board-cell') : null;
            if (!cell) {
                updateUI();
                return;
            }
            const cx = parseInt(cell.dataset.x, 10);
            const cy = parseInt(cell.dataset.y, 10);
            const currPos = player === 1 ? state.p1Pos : state.p2Pos;
            if (cx === currPos.x && cy === currPos.y) {
                updateUI();
                return;
            }
            state.interactionMode = player === 1 ? 'setup-p1' : 'setup-p2';
            tryMoveSetupPawn(player, cx, cy);
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
    });
}

export function getWallFromEdge(e, x, y, edgeType) {
    if (edgeType === 'h') {
        let wx;
        if (x === 0) {
            wx = 0;
        } else if (x === 8) {
            wx = 7;
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            wx = mouseX < rect.width / 2 ? x - 1 : x;
        }
        return { wx, wy: y, type: 'h' };
    } else {
        let wy;
        if (y === 0) {
            wy = 0;
        } else if (y === 8) {
            wy = 7;
        } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const mouseY = e.clientY - rect.top;
            wy = mouseY < rect.height / 2 ? y : y - 1;
        }
        return { wx: x, wy, type: 'v' };
    }
}

function isPuzzleInputBlocked() {
    return Boolean(state.activePuzzle) && (
        state.puzzleLocked ||
        state.puzzleStatus === 'solved' ||
        state.puzzleStatus === 'revealed'
    );
}

export function handleCellClick(x, y) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isPuzzleInputBlocked()) return;

    if (isSandboxSetup()) {
        if (state.interactionMode === 'setup-p1' || state.interactionMode === 'setup-p2') {
            const player = state.interactionMode === 'setup-p1' ? 1 : 2;
            const currPos = player === 1 ? state.p1Pos : state.p2Pos;
            if (x === currPos.x && y === currPos.y) return;
            tryMoveSetupPawn(player, x, y);
        }
        return;
    }

    if (state.interactionMode !== 'move') return;
    const cell = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
    if (!cell || !cell.classList.contains('valid-move')) return;
    executePawnMove(x, y);
}

export function handleCellMouseEnter(x, y) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (isSandboxSetup()) return;
    if (state.interactionMode !== 'move') return;
    const cell = document.querySelector(`.board-cell[data-x="${x}"][data-y="${y}"]`);
    if (cell && cell.classList.contains('valid-move')) {
        state.keyboardSelectedCell = { x, y };
        document.querySelectorAll('.board-cell.keyboard-highlight').forEach(c => c.classList.remove('keyboard-highlight'));
        cell.classList.add('keyboard-highlight');
    }
}

function showWallPreview(wx, wy, type) {
    const inSetup = isSandboxSetup();
    const exists = inSetup && (type === 'h' ? state.hWalls : state.vWalls).has(`${wx},${wy}`);
    const isValid = exists || validateWallPlacement(wx, wy, type, state.p1Pos, state.p2Pos, state.hWalls, state.vWalls);
    const owner = inSetup ? state.setupWallOwner : state.turn;

    const preview = document.getElementById('preview-wall');
    if (preview) {
        preview.className = `preview-wall visible ${type === 'h' ? 'horizontal' : 'vertical'} ${owner === 1 ? 'p1-preview' : 'p2-preview'}`;
        if (!isValid || exists) preview.classList.add('invalid');

        if (type === 'h') {
            preview.style.gridColumn = `${2 * wx + 1} / span 3`;
            preview.style.gridRow = `${16 - 2 * wy}`;
        } else {
            preview.style.gridColumn = `${2 * wx + 2}`;
            preview.style.gridRow = `${15 - 2 * wy} / span 3`;
        }
    }
}

export function handleEdgeMouseMove(e, x, y, edgeType) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isPuzzleInputBlocked()) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;
    if (state.interactionMode === 'wall-h' && edgeType !== 'h') return;
    if (state.interactionMode === 'wall-v' && edgeType !== 'v') return;

    if (!isSandboxSetup()) {
        const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
        if (wallsLeft <= 0) return;
    }

    const { wx, wy, type } = getWallFromEdge(e, x, y, edgeType);
    state.keyboardJoint = { x: wx, y: wy };
    showWallPreview(wx, wy, type);
}

export function handleEdgeMouseLeave(e, x, y, edgeType) {
    const preview = document.getElementById('preview-wall');
    if (preview) preview.classList.remove('visible');
}

export function handleEdgeClick(e, x, y, edgeType) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isPuzzleInputBlocked()) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;
    if (state.interactionMode === 'wall-h' && edgeType !== 'h') return;
    if (state.interactionMode === 'wall-v' && edgeType !== 'v') return;

    const { wx, wy, type } = getWallFromEdge(e, x, y, edgeType);

    if (isSandboxSetup()) {
        toggleSetupWall(wx, wy, type);
        return;
    }

    const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
    if (wallsLeft <= 0) {
        playSound('error');
        logAction("Error: No walls left!", "system");
        return;
    }

    const isValid = validateWallPlacement(wx, wy, type, state.p1Pos, state.p2Pos, state.hWalls, state.vWalls);
    if (!isValid) {
        playSound('error');
        logAction("Error: Invalid wall placement (overlaps or blocks path)", "system");
        return;
    }

    executeWallPlacement(wx, wy, type);
}

export function handleJointMouseMove(e, x, y) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isPuzzleInputBlocked()) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;
    const type = state.interactionMode === 'wall-h' ? 'h' : 'v';

    if (!isSandboxSetup()) {
        const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
        if (wallsLeft <= 0) return;
    }

    state.keyboardJoint = { x, y };
    showWallPreview(x, y, type);
}

export function handleJointMouseLeave(e, x, y) {
    const preview = document.getElementById('preview-wall');
    if (preview) preview.classList.remove('visible');
}

export function handleJointClick(e, x, y) {
    if (state.trainingWatchActive || draggingPawn) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isPuzzleInputBlocked()) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;
    const type = state.interactionMode === 'wall-h' ? 'h' : 'v';

    if (isSandboxSetup()) {
        toggleSetupWall(x, y, type);
        return;
    }

    const wallsLeft = state.turn === 1 ? state.p1Walls : state.p2Walls;
    if (wallsLeft <= 0) {
        playSound('error');
        logAction("Error: No walls left!", "system");
        return;
    }

    const isValid = validateWallPlacement(x, y, type, state.p1Pos, state.p2Pos, state.hWalls, state.vWalls);
    if (!isValid) {
        playSound('error');
        logAction("Error: Invalid wall placement (overlaps or blocks path)", "system");
        return;
    }

    executeWallPlacement(x, y, type);
}

export function handleEdgeContextMenu(e, x, y, edgeType) {
    if (state.trainingWatchActive) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;
    if (state.interactionMode === 'wall-h' && edgeType !== 'h') return;
    if (state.interactionMode === 'wall-v' && edgeType !== 'v') return;

    e.preventDefault();
    e.stopPropagation();

    const { wx, wy, type } = getWallFromEdge(e, x, y, edgeType);
    toggleCustomSketchWall(wx, wy, type, 'orange');
}

export function handleJointContextMenu(e, x, y) {
    if (state.trainingWatchActive) return;
    if (state.activePlaybook !== null && !state.playbookPracticeMode) return;
    if (isAITurn()) return;

    if (state.interactionMode !== 'wall-h' && state.interactionMode !== 'wall-v') return;

    e.preventDefault();
    e.stopPropagation();

    const type = state.interactionMode === 'wall-h' ? 'h' : 'v';
    toggleCustomSketchWall(x, y, type, 'orange');
}

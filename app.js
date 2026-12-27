/**
 * Quoridor Playbook & Trainer
 * Modular Mediator and Entry Point
 */

// Import HTML Templates
import headerHtml from './components/header.html?raw';
import playbookHtml from './components/playbook-panel.html?raw';
import boardHtml from './components/board-container.html?raw';
import diagnosticsHtml from './components/diagnostics-panel.html?raw';
import modalHtml from './components/modal.html?raw';
import trainingWatchHtml from './components/training-watch.html?raw';
import trainingStatsPanelHtml from './components/training-stats-panel.html?raw';

// Import Core Modules
import { renderBoard, updatePawnPositions, renderPlacedWalls } from './js/ui-board.js';
import { updateUI, logAction, clearLogs } from './js/ui-diagnostics.js';
import { initTrainingWatch, showTrainingWatch } from './js/training-watch.js';
import { initPlaybook } from './js/playbook.js';
import { initPuzzles } from './js/puzzles.js';
import { loadONNXModel } from './js/model-loader.js';
import { initUIEvents, toggleHintMode, setInteractionMode } from './js/ui-events.js';
import { initKeyboardControls } from './js/keyboard-controls.js';
import { initCustomDropdowns } from './js/ui-dropdown.js';
import { initBoardArrows, clearCustomArrows } from './js/board-arrows.js';
import {
    initSetupBoardInteractions,
    handleCellClick,
    handleCellMouseEnter,
    handleEdgeMouseMove,
    handleEdgeMouseLeave,
    handleEdgeClick,
    handleEdgeContextMenu,
    handleJointMouseMove,
    handleJointMouseLeave,
    handleJointClick,
    handleJointContextMenu
} from './js/board-interaction.js';
import {
    executePawnMove,
    executeWallPlacement,
    undoMove,
    resetBoardState,
    setGameMode,
    jumpToHistoryState
} from './js/game.js';
import { renderMatchHistoryUI } from './js/ui-history.js';

function injectTemplates() {
    const headerEl = document.querySelector('.app-header');
    if (headerEl) headerEl.innerHTML = headerHtml;

    const playbookEl = document.querySelector('.left-panel');
    if (playbookEl) playbookEl.innerHTML = playbookHtml;

    const boardContainerEl = document.querySelector('.board-container');
    if (boardContainerEl) boardContainerEl.innerHTML = boardHtml;

    const diagnosticsEl = document.querySelector('.right-panel');
    if (diagnosticsEl) diagnosticsEl.innerHTML = diagnosticsHtml;

    const modalEl = document.getElementById('modal-container');
    if (modalEl) modalEl.innerHTML = modalHtml;

    const twMount = document.createElement('div');
    twMount.innerHTML = trainingWatchHtml;
    document.body.appendChild(twMount.firstElementChild);
    initTrainingWatch(trainingStatsPanelHtml);

    const headerRight = document.querySelector('.header-right');
    if (headerRight) {
        const watchBtn = document.createElement('button');
        watchBtn.id = 'btn-watch-training';
        watchBtn.className = 'btn-watch-training';
        watchBtn.type = 'button';
        watchBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg><span>Watch Training</span>`;
        watchBtn.addEventListener('click', () => showTrainingWatch());
        headerRight.prepend(watchBtn);
    }
}

function init() {
    injectTemplates();

    renderBoard({
        onCellClick: handleCellClick,
        onCellMouseEnter: handleCellMouseEnter,
        onEdgeMouseMove: handleEdgeMouseMove,
        onEdgeMouseLeave: handleEdgeMouseLeave,
        onEdgeClick: handleEdgeClick,
        onEdgeContextMenu: handleEdgeContextMenu,
        onJointMouseMove: handleJointMouseMove,
        onJointMouseLeave: handleJointMouseLeave,
        onJointClick: handleJointClick,
        onJointContextMenu: handleJointContextMenu
    });

    initSetupBoardInteractions();
    initBoardArrows();

    const clearArrowsBtn = document.getElementById('btn-clear-arrows');
    if (clearArrowsBtn) {
        clearArrowsBtn.addEventListener('click', clearCustomArrows);
    }

    const boardActions = {
        executePawnMove,
        executeWallPlacement,
        undoMove,
        updateUI,
        setGameMode,
        resetBoardState,
        renderPlacedWalls,
        updatePawnPositions,
        logAction,
        clearLogs,
        jumpToHistoryState,
        renderMatchHistoryUI
    };
    initPlaybook(boardActions);
    initPuzzles(boardActions);

    initUIEvents();
    initKeyboardControls({ toggleHintMode, setInteractionMode });
    initCustomDropdowns();
    setGameMode('sandbox');
}

window.addEventListener('DOMContentLoaded', () => {
    loadONNXModel().finally(init);
});

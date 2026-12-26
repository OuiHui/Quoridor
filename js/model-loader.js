import { initWorkerONNX } from './worker-manager.js';
import { state } from './state.js';

export function updateEngineStatusUI(statusClass, label) {
    const el = document.getElementById('ai-engine-status');
    if (!el) return;
    el.className = `engine-status-pill ${statusClass}`;
    const textEl = el.querySelector('.engine-status-text');
    if (textEl) {
        textEl.textContent = label;
    } else {
        el.textContent = label;
    }
}

export async function loadONNXModel() {
    updateEngineStatusUI('loading', 'Loading...');
    try {
        const timestamp = Date.now();
        const modelRes = await fetch(`./quoridor_model.onnx?t=${timestamp}`);
        if (!modelRes.ok) throw new Error(`HTTP error status: ${modelRes.status}`);
        const modelBuffer = await modelRes.arrayBuffer();

        // Initialize Web Worker session for AI, hints, and off-thread eval bar
        const workerOk = await initWorkerONNX(modelBuffer);

        if (workerOk) {
            state.isAlphaZeroReady = true;
            updateEngineStatusUI('ready', 'Active');
            console.log("AlphaZero MCTS engine verified and active in worker.");
            return true;
        } else {
            throw new Error("Web Worker failed to initialize ONNX session.");
        }
    } catch (e) {
        state.isAlphaZeroReady = false;
        updateEngineStatusUI('error', 'Offline');
        console.error("AlphaZero ONNX model could not be loaded:", e);
        return false;
    }
}

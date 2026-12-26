import { state } from './state.js';

let historyJumpCallback = null;
let lastScrolledHistoryIndex = -1;
let lastScrolledHistoryLength = -1;

export function setHistoryJumpCallback(cb) {
    historyJumpCallback = cb;
}

export function renderMatchHistoryUI() {
    const logsContainer = document.getElementById('game-logs');
    const counterEl = document.getElementById('history-counter');
    const blunderDetailEl = document.getElementById('history-blunder-detail');
    if (!logsContainer) return;

    if (counterEl) {
        counterEl.textContent = `Move ${state.historyIndex} / ${state.history.length}`;
    }

    const btnFirst = document.getElementById('btn-history-first');
    const btnPrev = document.getElementById('btn-history-prev');
    const btnNext = document.getElementById('btn-history-next');
    const btnLatest = document.getElementById('btn-history-latest');

    if (btnFirst) btnFirst.disabled = state.historyIndex <= 0;
    if (btnPrev) btnPrev.disabled = state.historyIndex <= 0;
    if (btnNext) btnNext.disabled = state.historyIndex >= state.history.length;
    if (btnLatest) btnLatest.disabled = state.historyIndex >= state.history.length;

    if (state.history.length === 0) {
        logsContainer.innerHTML = '<div class="muted">No moves recorded yet.</div>';
        if (blunderDetailEl) blunderDetailEl.classList.add('hidden');
        lastScrolledHistoryIndex = 0;
        lastScrolledHistoryLength = 0;
        return;
    }

    let html = '';
    state.history.forEach((item, idx) => {
        const moveNum = idx + 1;
        const turnNum = Math.ceil(moveNum / 2);
        const isP1 = item.player === 1;
        const prefix = isP1 ? `${turnNum}.` : `${turnNum}...`;
        const isActive = state.historyIndex === moveNum;

        let evalTagHtml = '';
        const tagScore = (item.nnEval !== undefined && item.nnEval !== null) ? item.nnEval : item.evalScore;
        if (tagScore !== undefined && tagScore !== null) {
            let scoreStr = '';
            let favorClass = 'neutral';
            if (tagScore === Infinity) {
                scoreStr = '#1';
                favorClass = 'p1-win';
            } else if (tagScore === -Infinity) {
                scoreStr = '#2';
                favorClass = 'p2-win';
            } else {
                const displayVal = tagScore / 10;
                if (displayVal > 0) {
                    scoreStr = `+${displayVal.toFixed(1)}`;
                    favorClass = 'p1-fav';
                } else if (displayVal < 0) {
                    scoreStr = `${displayVal.toFixed(1)}`;
                    favorClass = 'p2-fav';
                } else {
                    scoreStr = '0.0';
                    favorClass = 'neutral';
                }
            }
            evalTagHtml = `<span class="hist-eval-tag ${favorClass}">${scoreStr}</span>`;
        }

        let qualityBadgeHtml = '';
        if (item.moveQuality) {
            const q = item.moveQuality;
            const badgeText = q.symbol ? `${q.symbol} ${q.text}` : q.text;
            qualityBadgeHtml = `<span class="hist-quality-tag ${q.classification}">${badgeText}</span>`;
        }

        html += `
            <div class="hist-move-item p${item.player} ${isActive ? 'active' : ''}" data-index="${moveNum}" role="listitem">
                <div class="hist-move-header">
                    <span class="hist-turn-prefix">${prefix}</span>
                    <span class="hist-player-dot p${item.player}" title="Player ${item.player}"></span>
                    <span class="hist-notation">${item.notation}</span>
                </div>
                <div class="hist-move-meta">
                    ${evalTagHtml}
                    ${qualityBadgeHtml}
                </div>
            </div>
        `;
    });

    const prevScrollTop = logsContainer.scrollTop;
    logsContainer.innerHTML = html;
    logsContainer.scrollTop = prevScrollTop;

    logsContainer.querySelectorAll('.hist-move-item').forEach(el => {
        el.addEventListener('click', () => {
            const idx = parseInt(el.dataset.index);
            if (historyJumpCallback && !isNaN(idx)) {
                historyJumpCallback(idx);
            }
        });
    });

    if (blunderDetailEl) {
        const currentItem = state.historyIndex > 0 ? state.history[state.historyIndex - 1] : null;
        const nonBestTiers = ['inaccuracy', 'mistake', 'miss', 'blunder'];
        if (currentItem && currentItem.moveQuality && nonBestTiers.includes(currentItem.moveQuality.classification)) {
            const q = currentItem.moveQuality;
            const badgeLabel = q.symbol ? `${q.symbol} ${q.text.toUpperCase()}` : q.text.toUpperCase();
            let lossText = '';
            if (q.loss !== undefined && q.loss !== null && isFinite(q.loss)) {
                lossText = `(-${(q.loss / 10).toFixed(1)} pts)`;
            }

            blunderDetailEl.innerHTML = `
                <div class="blunder-card ${q.classification}">
                    <div class="blunder-card-header">
                        <span class="blunder-badge ${q.classification}">${badgeLabel}</span>
                        <span class="blunder-move-num">Move #${state.historyIndex}</span>
                    </div>
                    <div class="blunder-card-body">
                        <div class="blunder-row">
                            <span class="blunder-label">Played:</span>
                            <span class="blunder-val played">${currentItem.notation} ${lossText}</span>
                        </div>
                        ${q.bestMoveNotation ? `
                        <div class="blunder-row">
                            <span class="blunder-label">Best Move:</span>
                            <span class="blunder-val recommended">${q.bestMoveNotation}</span>
                        </div>
                        ` : ''}
                    </div>
                </div>
            `;
            blunderDetailEl.classList.remove('hidden');
        } else {
            blunderDetailEl.classList.add('hidden');
        }
    }

    // Scroll only the move list container, never the page viewport.
    const activeEl = logsContainer.querySelector('.hist-move-item.active');
    const selectionChanged =
        state.historyIndex !== lastScrolledHistoryIndex ||
        state.history.length !== lastScrolledHistoryLength;
    if (activeEl && selectionChanged) {
        const containerRect = logsContainer.getBoundingClientRect();
        if (containerRect.height > 0) {
            const itemRect = activeEl.getBoundingClientRect();
            const visibleTop = containerRect.top + logsContainer.clientTop;
            const visibleBottom = visibleTop + logsContainer.clientHeight;
            if (itemRect.top < visibleTop) {
                logsContainer.scrollTop -= (visibleTop - itemRect.top);
            } else if (itemRect.bottom > visibleBottom) {
                logsContainer.scrollTop += (itemRect.bottom - visibleBottom);
            }
            lastScrolledHistoryIndex = state.historyIndex;
            lastScrolledHistoryLength = state.history.length;
        }
    } else if (!activeEl) {
        lastScrolledHistoryIndex = state.historyIndex;
        lastScrolledHistoryLength = state.history.length;
    }
}

export function logAction(text, type) {
    renderMatchHistoryUI();
}

export function clearLogs() {
    const logsContainer = document.getElementById('game-logs');
    if (logsContainer) {
        logsContainer.innerHTML = '';
    }
    lastScrolledHistoryIndex = -1;
    lastScrolledHistoryLength = -1;
}

export function removeLastLog() {
    const logsContainer = document.getElementById('game-logs');
    if (logsContainer && logsContainer.lastElementChild) {
        logsContainer.removeChild(logsContainer.lastElementChild);
    }
}

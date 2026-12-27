// Global Game State
export const state = {
    // Player positions (0-indexed: x is col 0..8, y is row 0..8)
    p1Pos: { x: 4, y: 0 },
    p2Pos: { x: 4, y: 8 },
    p1Walls: 10,
    p2Walls: 10,
    
    // Maps storing placed walls as "x,y" => player
    hWalls: new Map(),
    vWalls: new Map(),
    
    turn: 1, // 1 for Player 1, 2 for Player 2
    gameMode: 'sandbox', // 'sandbox', 'pvp', 'ai'
    sandboxPhase: 'setup', // 'setup', 'play' (only applies when gameMode === 'sandbox')
    sandboxOpponent: 'local', // 'local', 'ai' (when playing from sandbox)
    setupWallOwner: 1, // 1 or 2 (color tag for walls placed during sandbox setup)
    initialSnapshot: null, // Custom starting state snapshot when a sandbox game begins
    setupError: '', // Inline validation error shown in sandbox setup panel
    aiSettings: {
        difficulty: 'alphazero', // 'alphazero' (Neural Net MCTS)
        color: 'p2'              // 'p1' or 'p2'
    },
    isAlphaZeroReady: false,
    
    // History for undo stack & time-travel navigation
    history: [],
    historyIndex: 0,
    
    // Playbook Training State
    activePlaybook: null,
    playbookStep: 0,
    playbookPracticeMode: false,
    playbookAutoplayTimer: null,

    // Tactical Puzzles State
    activePuzzle: null,
    puzzleIndex: 0,
    puzzleFilter: 'all',
    puzzleStatus: 'unsolved', // 'unsolved', 'wrong', 'solved', 'revealed'
    puzzleHintLevel: 0, // 0 = none, 1 = concept clue, 2 = move-type clue
    puzzleAttempts: 0,
    puzzleWrongMove: '',
    puzzleLocked: false,
    puzzleRevertTimer: null,
    
    // Path display state
    showPaths: false,
    soundEnabled: true,
    hintOn: false,

    // Interaction selection mode
    // Play: 'move', 'wall-h', 'wall-v'
    // Sandbox setup: 'setup-p1', 'setup-p2', 'wall-h', 'wall-v', 'setup-erase'
    interactionMode: 'setup-p1',

    // Training Live Watch State
    trainingWatchActive: false,

    // Precomputed evaluations caching
    precomputedEvaluations: null,
    previousPrecomputedEvaluations: null
};

export function isPuzzleActive() {
    return state.activePuzzle !== null;
}

export function isSandboxSetup() {
    return state.gameMode === 'sandbox' && state.sandboxPhase === 'setup' && !state.activePlaybook && !state.activePuzzle;
}

export function isAITurn() {
    if (isSandboxSetup() || state.activePuzzle) return false;
    const playingAI = state.gameMode === 'ai' ||
        (state.gameMode === 'sandbox' && state.sandboxPhase === 'play' && state.sandboxOpponent === 'ai');
    if (!playingAI) return false;
    return (state.turn === 1 && state.aiSettings.color === 'p1') ||
        (state.turn === 2 && state.aiSettings.color === 'p2');
}

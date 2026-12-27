// Curated Tactical Puzzles Database
// Every position and winning solution has been verified with an exact Quoridor solver.
// Coordinates use standard notation: a1-i9 for pawns, a1h-h8h / a1v-h8v for walls.
export const PUZZLE_DATA = [
    {
        id: 'straight-jump-win',
        title: 'Leap to Victory',
        difficulty: 'easy',
        category: 'Winning Jump',
        turn: 1,
        p1: 'e7',
        p2: 'e8',
        p1Walls: 0,
        p2Walls: 4,
        walls: [],
        solutions: ['e9'],
        prompt: 'Player 1 to move. Win the game in one move.',
        hints: [
            'You can move farther than one square when your opponent stands directly in front of you.',
            'Pawn move: jump straight over Player 2 to reach row 9.'
        ],
        explanation: 'Jumping straight over Player 2 on e8 lands directly on the goal row at e9 for an immediate win — before Player 2 can spend any of their 4 walls.',
        solutionArrows: [
            { from: 'e7', to: 'e9', color: 'green' }
        ],
        focusHintCell: 'e8'
    },
    {
        id: 'diagonal-jump-win',
        title: 'Edge Diagonal Jump',
        difficulty: 'easy',
        category: 'Winning Jump',
        turn: 1,
        p1: 'e8',
        p2: 'e9',
        p1Walls: 0,
        p2Walls: 3,
        walls: [['d8v', 2]],
        solutions: ['f9'],
        prompt: 'Player 1 to move. Find the immediate winning jump.',
        hints: [
            'When a straight jump is blocked by the board edge, you may jump diagonally beside the opponent.',
            'Pawn move: check which side of Player 2 is not cut off by the vertical wall.'
        ],
        explanation: 'Player 2 is on the edge of the board and d8v blocks the left diagonal to d9. Jumping diagonally right to f9 wins on the spot.',
        solutionArrows: [
            { from: 'e8', to: 'f9', color: 'green' }
        ],
        focusHintCell: 'f9'
    },
    {
        id: 'p2-diagonal-jump-win',
        title: 'Amber Diagonal Finish',
        difficulty: 'easy',
        category: 'Winning Jump',
        turn: 2,
        p1: 'e1',
        p2: 'e2',
        p1Walls: 3,
        p2Walls: 0,
        walls: [['e1v', 1]],
        solutions: ['d1'],
        prompt: 'Player 2 (Amber) to move. Finish the game right now.',
        hints: [
            'Use Player 1 as a stepping stone along the bottom row.',
            'Pawn move: e1v blocks the right diagonal, so look left beside Player 1.'
        ],
        explanation: 'Because e1v blocks the jump to f1, jumping diagonally left to d1 reaches row 1 immediately before Player 1 can build a defense.',
        solutionArrows: [
            { from: 'e2', to: 'd1', color: 'orange' }
        ],
        focusHintCell: 'd1'
    },
    {
        id: 'goal-line-save',
        title: 'Goal-Line Save',
        difficulty: 'easy',
        category: 'Defense',
        turn: 1,
        p1: 'e7',
        p2: 'e2',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['c1h', 2]],
        solutions: ['e1h'],
        prompt: 'Player 1 to move. Stop Player 2 from winning and clinch the race.',
        hints: [
            'Racing with your pawn loses immediately — Player 2 is one step from row 1.',
            'Horizontal wall: only one legal wall stops e2 → e1 without overlapping c1h.'
        ],
        explanation: 'd1h is illegal because it overlaps c1h. Placing e1h blocks Player 2\'s winning step and forces a 3-step detour (e2→f2→g2→g1) while you win in 2 moves.',
        solutionArrows: [
            { from: 'e2', to: 'g2', color: 'red' },
            { from: 'g2', to: 'g1', color: 'red' },
            { from: 'e7', to: 'e9', color: 'green' }
        ],
        focusHintCell: 'e2'
    },
    {
        id: 'p2-goal-line-save',
        title: 'Amber Goal-Line Block',
        difficulty: 'easy',
        category: 'Defense',
        turn: 2,
        p1: 'e8',
        p2: 'e3',
        p1Walls: 0,
        p2Walls: 1,
        walls: [['f8h', 1]],
        solutions: ['d8h'],
        prompt: 'Player 2 (Amber) to move. Halt Player 1\'s breakthrough and win.',
        hints: [
            'Player 1 wins on the very next turn unless you block row 8.',
            'Horizontal wall: f8h prevents e8h, leaving one winning wall directly in front of e8.'
        ],
        explanation: 'e8h overlaps f8h, so d8h is the sole winning block. It forces Player 1 around c8 (3 steps) while Amber races straight down e3→e2→e1 in 2 moves.',
        solutionArrows: [
            { from: 'e8', to: 'c8', color: 'red' },
            { from: 'c8', to: 'c9', color: 'red' },
            { from: 'e3', to: 'e1', color: 'orange' }
        ],
        focusHintCell: 'e8'
    },
    {
        id: 'funnel-right-trap',
        title: 'Backtrack Trap',
        difficulty: 'medium',
        category: 'Defense',
        turn: 1,
        p1: 'e4',
        p2: 'g2',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['a1h', 1], ['c1h', 1], ['e1h', 1], ['g2v', 1]],
        solutions: ['g1h'],
        prompt: 'Player 1 to move. You are 5 steps away while P2 is 1 step away — find the only win.',
        hints: [
            'Use the existing vertical wall at g2v to trap Player 2 into climbing backward.',
            'Horizontal wall: block the bottom exit directly beneath Player 2 on row 1.'
        ],
        explanation: 'g1h shuts the exit right below g2 while g2v seals the right side. Player 2 must backtrack all the way up and around (g2→g3→g4→h4→h3→h2→i2→i1, 7 steps) while you win in 5.',
        solutionArrows: [
            { from: 'g2', to: 'g4', color: 'red' },
            { from: 'g4', to: 'h4', color: 'red' },
            { from: 'h4', to: 'i2', color: 'red' },
            { from: 'e4', to: 'e9', color: 'green' }
        ],
        focusHintCell: 'g2'
    },
    {
        id: 'chain-closer-p1',
        title: 'Seal the Wall Chain',
        difficulty: 'medium',
        category: 'Wall Trap',
        turn: 1,
        p1: 'b5',
        p2: 'e4',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['a3h', 1], ['c3h', 1], ['g3h', 1]],
        solutions: ['e3h'],
        prompt: 'Player 1 to move. Racing loses — find the single winning move.',
        hints: [
            'Look at the gap in the horizontal barrier along row 3.',
            'Horizontal wall: join c3h and g3h so Player 2 has to walk all the way to the i-file.'
        ],
        explanation: 'If you advance to b6, Player 2 reaches row 1 in 3 moves and wins. Connecting the chain with e3h forces a 7-step detour around the i-file while you finish in 4 moves.',
        solutionArrows: [
            { from: 'e4', to: 'i4', color: 'red' },
            { from: 'i4', to: 'i1', color: 'red' },
            { from: 'b5', to: 'b9', color: 'green' }
        ],
        focusHintCell: 'e4'
    },
    {
        id: 'chain-closer-p2',
        title: 'Amber Chain Closer',
        difficulty: 'medium',
        category: 'Wall Trap',
        turn: 2,
        p1: 'e6',
        p2: 'h5',
        p1Walls: 0,
        p2Walls: 1,
        walls: [['h6h', 2], ['f6h', 2], ['b6h', 2]],
        solutions: ['d6h'],
        prompt: 'Player 2 (Amber) to move. Turn a losing race into a forced win.',
        hints: [
            'Player 1 is only 3 steps from row 9 — you must extend their path past 4 steps.',
            'Horizontal wall: close the opening between f6h and b6h along row 6.'
        ],
        explanation: 'Placing d6h completes the wall chain from b to i, forcing Player 1 on a 7-step detour around the a-file while Amber runs down h5→h1 in 4 moves.',
        solutionArrows: [
            { from: 'e6', to: 'a6', color: 'red' },
            { from: 'a6', to: 'a9', color: 'red' },
            { from: 'h5', to: 'h1', color: 'orange' }
        ],
        focusHintCell: 'e6'
    },
    {
        id: 'vertical-seal-p1',
        title: 'Shut the Side Door',
        difficulty: 'medium',
        category: 'Wall Trap',
        turn: 1,
        p1: 'b5',
        p2: 'b2',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['b1h', 1], ['b2h', 1], ['d1h', 1], ['f1h', 1]],
        solutions: ['a1v', 'a2v'],
        prompt: 'Player 1 to move. Horizontal walls cannot stop P2 — find the winning seal.',
        hints: [
            'b1h prevents placing a1h. How else can you stop Player 2 from escaping through the a-file?',
            'Vertical wall: seal off column a right beside Player 2 (either a1v or a2v works).'
        ],
        explanation: 'With b1h blocking a1h and b2h capping b2 above, a vertical wall at a1v or a2v seals the left exit completely. Player 2 must trek all the way right to h1 (7 steps) while you win in 4.',
        solutionArrows: [
            { from: 'b2', to: 'h2', color: 'red' },
            { from: 'h2', to: 'h1', color: 'red' },
            { from: 'b5', to: 'b9', color: 'green' }
        ],
        focusHintCell: 'a2'
    },
    {
        id: 'corner-funnel-p2',
        title: 'Seal the Corner Funnel',
        difficulty: 'medium',
        category: 'Wall Trap',
        turn: 2,
        p1: 'h7',
        p2: 'h5',
        p1Walls: 0,
        p2Walls: 1,
        walls: [['g6h', 2], ['f7h', 2], ['d7h', 2], ['b7h', 2]],
        solutions: ['h7h'],
        prompt: 'Player 2 (Amber) to move. Beware the tempting row-8 block!',
        hints: [
            'Check what happens if you play h8h: can Player 1 slip left to g8 and win on g9?',
            'Horizontal wall: seal the wall chain on row 7 right next to f7h.'
        ],
        explanation: 'h8h loses because Player 1 slips past to g8→g9 in 3 steps (beating your 4). h7h connects cleanly with f7h to lock out columns b–i, forcing a 9-step detour across the entire board to column a.',
        solutionArrows: [
            { from: 'h7', to: 'a7', color: 'red' },
            { from: 'a7', to: 'a9', color: 'red' },
            { from: 'h5', to: 'h1', color: 'orange' }
        ],
        focusHintCell: 'h7'
    },
    {
        id: 'jump-beats-wall',
        title: 'Jump Over Spending',
        difficulty: 'hard',
        category: 'Tempo',
        turn: 1,
        p1: 'e4',
        p2: 'e5',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['c3h', 2], ['f3h', 2]],
        solutions: ['e6'],
        prompt: 'Player 1 to move. You look 1 step behind and hold a wall — find the only win.',
        hints: [
            'Every single wall loses here — blocking Player 2 with e4h also slows your own path!',
            'Pawn move: take the face-to-face jump to reverse the race instantly.'
        ],
        explanation: 'All 120 legal walls lose (for example, e4h stretches both players to 6 steps with Player 2 moving next). Jumping directly over P2 to e6 flips the race from 5 vs 4 to 3 vs 4 — a guaranteed win.',
        solutionArrows: [
            { from: 'e4', to: 'e6', color: 'green' },
            { from: 'e6', to: 'e9', color: 'green' }
        ],
        focusHintCell: 'e5'
    },
    {
        id: 'wait-dont-wall',
        title: 'Save Your Last Wall',
        difficulty: 'hard',
        category: 'Tempo',
        turn: 1,
        p1: 'b4',
        p2: 'e3',
        p1Walls: 1,
        p2Walls: 0,
        walls: [['b1h', 1], ['c1v', 1], ['f1h', 1], ['e1v', 1]],
        solutions: ['b5', 'a4', 'c4'],
        prompt: 'Player 1 to move. Dropping your wall right now fails — find a winning move.',
        hints: [
            'Immediate d2h lets P2 detour in 5 steps (matching your 5 on P2\'s turn). What if you wait with your wall ready?',
            'Pawn move: keep your wall in reserve and let P2 step closer into the trap (b5 is cleanest).'
        ],
        explanation: 'Every immediate wall loses (d2h gives P2 a 5-step detour and e2h gives 3). Keeping the wall and advancing to b5 (or waiting on a4/c4) threatens a devastating d1h trap if P2 steps to e2 — forcing a 6-step backtrack while you win in 4.',
        solutionArrows: [
            { from: 'b4', to: 'b5', color: 'green' },
            { from: 'b5', to: 'b9', color: 'green' }
        ],
        focusHintCell: 'b5'
    },
    {
        id: 'zero-wall-escape',
        title: 'Race Through the Gap',
        difficulty: 'hard',
        category: 'Endgame',
        turn: 1,
        p1: 'd4',
        p2: 'd6',
        p1Walls: 0,
        p2Walls: 0,
        walls: [['c5h', 2], ['e4h', 1], ['b4v', 1]],
        solutions: ['d5'],
        prompt: 'Player 1 to move. Zero walls left — only one of your 4 pawn moves wins.',
        hints: [
            'Compare the shortest path AND the jump opportunity when the two pawns collide around d5.',
            'Pawn move: step aggressively forward into the central gap rather than flanking.'
        ],
        explanation: 'Stepping straight to d5 wins the collision race by forcing Player 2 into a tempo-losing position around the gap (all three alternatives — e4, c4, and d3 — allow Player 2 to win).',
        solutionArrows: [
            { from: 'd4', to: 'd5', color: 'green' },
            { from: 'd5', to: 'e5', color: 'green' },
            { from: 'e5', to: 'e9', color: 'green' }
        ],
        focusHintCell: 'd5'
    },
    {
        id: 'zero-wall-parity',
        title: 'Win From Behind',
        difficulty: 'hard',
        category: 'Endgame',
        turn: 1,
        p1: 'e3',
        p2: 'e6',
        p1Walls: 0,
        p2Walls: 0,
        walls: [['d4h', 1], ['f4h', 2]],
        solutions: ['e4', 'd3'],
        prompt: 'Player 1 to move. Your path reads 8 vs 7 — yet you have a forced win!',
        hints: [
            'Because both paths share the narrow gap around c5/c4, whoever arrives with jump parity wins a free tempo.',
            'Pawn move: steer left toward the c-file collision (e4 or d3). Stepping right to f3 loses.'
        ],
        explanation: 'Even though Player 1 starts 1 step behind on the raw path counter (8 vs 7), moving e4 or d3 cuts the distance to 7 vs 7 and heads straight into the c4/c5 meeting square where jump parity wins the race. f3 and e2 both lose.',
        solutionArrows: [
            { from: 'e3', to: 'e4', color: 'green' },
            { from: 'e4', to: 'c4', color: 'green' },
            { from: 'c4', to: 'c9', color: 'green' }
        ],
        focusHintCell: 'e4'
    }
];

export const PUZZLE_CATEGORIES = ['Winning Jump', 'Defense', 'Wall Trap', 'Tempo', 'Endgame'];

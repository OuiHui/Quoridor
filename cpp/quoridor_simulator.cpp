#include "quoridor_simulator.h"
#include <queue>
#include <cmath>
#include <algorithm>
#include <cstring>
#include <sstream>

QuoridorGame::QuoridorGame() {
    p1_pos = {4, 0};
    p2_pos = {4, 8};
    
    std::memset(h_walls, 0, sizeof(h_walls));
    std::memset(v_walls, 0, sizeof(v_walls));
    std::memset(h_wall_owners, 0, sizeof(h_wall_owners));
    std::memset(v_wall_owners, 0, sizeof(v_wall_owners));
    
    h_bitboard = 0;
    v_bitboard = 0;

    p1_walls_left = 10;
    p2_walls_left = 10;
    is_p1_turn = true;
    move_count = 0;
}

void QuoridorGame::update_bitboards() {
    h_bitboard = 0;
    v_bitboard = 0;
    for (int wy = 0; wy < 8; ++wy) {
        for (int wx = 0; wx < 8; ++wx) {
            if (h_walls[wx][wy]) h_bitboard |= (1ULL << (wy * 8 + wx));
            if (v_walls[wx][wy]) v_bitboard |= (1ULL << (wy * 8 + wx));
        }
    }
}

uint64_t QuoridorGame::mirror_bitboard_horizontal(uint64_t b) {
    b = ((b & 0x5555555555555555ULL) << 1) | ((b >> 1) & 0x5555555555555555ULL);
    b = ((b & 0x3333333333333333ULL) << 2) | ((b >> 2) & 0x3333333333333333ULL);
    b = ((b & 0x0F0F0F0F0F0F0F0FULL) << 4) | ((b >> 4) & 0x0F0F0F0F0F0F0F0FULL);
    return b;
}

uint64_t QuoridorGame::get_canonical_hash(bool* out_is_mirrored) const {
    int p1_x = p1_pos.first;
    int p1_y = p1_pos.second;
    int p2_x = p2_pos.first;
    int p2_y = p2_pos.second;

    int m_p1_x = 8 - p1_x;
    int m_p2_x = 8 - p2_x;

    uint64_t m_h_bits = mirror_bitboard_horizontal(h_bitboard);
    uint64_t m_v_bits = mirror_bitboard_horizontal(v_bitboard);

    int act_x = is_p1_turn ? p1_x : p2_x;
    int m_act_x = 8 - act_x;
    int opp_x = is_p1_turn ? p2_x : p1_x;
    int m_opp_x = 8 - opp_x;

    bool is_mirrored = false;
    if (act_x != m_act_x) {
        is_mirrored = (act_x > m_act_x);
    } else if (opp_x != m_opp_x) {
        is_mirrored = (opp_x > m_opp_x);
    } else if (h_bitboard != m_h_bits) {
        is_mirrored = (h_bitboard > m_h_bits);
    } else if (v_bitboard != m_v_bits) {
        is_mirrored = (v_bitboard > m_v_bits);
    }

    if (out_is_mirrored) {
        *out_is_mirrored = is_mirrored;
    }

    int c_p1_x = is_mirrored ? m_p1_x : p1_x;
    int c_p2_x = is_mirrored ? m_p2_x : p2_x;
    uint64_t c_h = is_mirrored ? m_h_bits : h_bitboard;
    uint64_t c_v = is_mirrored ? m_v_bits : v_bitboard;

    uint64_t meta = (uint64_t(c_p1_x) << 20) | (uint64_t(p1_y) << 16)
                  | (uint64_t(c_p2_x) << 12) | (uint64_t(p2_y) << 8)
                  | (uint64_t(p1_walls_left) << 4) | uint64_t(p2_walls_left);
    if (is_p1_turn) meta |= (1ULL << 24);

    auto splitmix64 = [](uint64_t x) -> uint64_t {
        x += 0x9e3779b97f4a7c15ULL;
        x = (x ^ (x >> 30)) * 0xbf58476d1ce4e5b9ULL;
        x = (x ^ (x >> 27)) * 0x94d049bb133111ebULL;
        return x ^ (x >> 31);
    };

    return splitmix64(c_h ^ splitmix64(c_v) ^ splitmix64(meta));
}

QuoridorGame QuoridorGame::clone() const {
    QuoridorGame g;
    g.p1_pos = p1_pos;
    g.p2_pos = p2_pos;
    g.p1_walls_left = p1_walls_left;
    g.p2_walls_left = p2_walls_left;
    g.is_p1_turn = is_p1_turn;
    g.move_count = move_count;
    g.h_bitboard = h_bitboard;
    g.v_bitboard = v_bitboard;
    
    std::memcpy(g.h_walls, h_walls, sizeof(h_walls));
    std::memcpy(g.v_walls, v_walls, sizeof(v_walls));
    std::memcpy(g.h_wall_owners, h_wall_owners, sizeof(h_wall_owners));
    std::memcpy(g.v_wall_owners, v_wall_owners, sizeof(v_wall_owners));
    return g;
}

QuoridorGame QuoridorGame::clone_and_step(const Action& action) const {
    QuoridorGame g = clone();
    g.step(action);
    return g;
}

bool QuoridorGame::is_move_blocked(int x1, int y1, int x2, int y2) const {
    if (x1 == x2) {
        // Vertical move
        int ymin = std::min(y1, y2);
        if (std::abs(y1 - y2) == 1) {
            // Check if vertical move is blocked by horizontal walls
            if (x1 >= 0 && x1 < 9 && ymin >= 0 && ymin < 8) {
                if (x1 < 8 && h_walls[x1][ymin]) return true;
                if (x1 > 0 && h_walls[x1 - 1][ymin]) return true;
            }
            return false;
        }
    } else if (y1 == y2) {
        // Horizontal move
        int xmin = std::min(x1, x2);
        if (std::abs(x1 - x2) == 1) {
            // Check if horizontal move is blocked by vertical walls
            if (xmin >= 0 && xmin < 8 && y1 >= 0 && y1 < 9) {
                if (y1 < 8 && v_walls[xmin][y1]) return true;
                if (y1 > 0 && v_walls[xmin][y1 - 1]) return true;
            }
            return false;
        }
    }
    return true;
}

std::vector<std::pair<int, int>> QuoridorGame::get_shortest_path(std::pair<int, int> start, int target_y, std::pair<int, int> opp_pos) const {
    // BFS queue storing paths (lists of coordinates)
    std::queue<std::vector<std::pair<int, int>>> q;
    q.push({start});
    
    // Visited set
    std::set<std::pair<int, int>> visited;
    visited.insert(start);
    
    while (!q.empty()) {
        std::vector<std::pair<int, int>> path = q.front();
        q.pop();
        
        std::pair<int, int> curr = path.back();
        int x = curr.first;
        int y = curr.second;
        
        if (y == target_y) {
            return path;
        }
        
        const std::pair<int, int> moves[4] = {{0, 1}, {0, -1}, {1, 0}, {-1, 0}};
        for (const auto& m : moves) {
            int dx = m.first;
            int dy = m.second;
            int nx = x + dx;
            int ny = y + dy;
            
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && !is_move_blocked(x, y, nx, ny)) {
                if (opp_pos.first != -1 && nx == opp_pos.first && ny == opp_pos.second) {
                    // Cell occupied by opponent — resolve jump destinations
                    int jx = nx + dx;
                    int jy = ny + dy;
                    bool straight_in_bounds = (jx >= 0 && jx < 9 && jy >= 0 && jy < 9);
                    bool straight_blocked_by_wall = straight_in_bounds && is_move_blocked(nx, ny, jx, jy);
                    
                    if (straight_in_bounds && !straight_blocked_by_wall) {
                        std::pair<int, int> jump_dest = {jx, jy};
                        if (visited.find(jump_dest) == visited.end()) {
                            visited.insert(jump_dest);
                            std::vector<std::pair<int, int>> next_path = path;
                            next_path.push_back(jump_dest);
                            q.push(next_path);
                        }
                    } else if (straight_blocked_by_wall || !straight_in_bounds) {
                        // Diagonal jumps when straight is blocked by a wall or board boundary
                        std::vector<std::pair<int, int>> sides;
                        if (dx == 0) { // moving vertically, sides are horizontal
                            sides = {{-1, 0}, {1, 0}};
                        } else { // moving horizontally, sides are vertical
                            sides = {{0, -1}, {0, 1}};
                        }
                        
                        for (const auto& s : sides) {
                            int dix = nx + s.first;
                            int diy = ny + s.second;
                            if (dix >= 0 && dix < 9 && diy >= 0 && diy < 9 && !is_move_blocked(nx, ny, dix, diy)) {
                                std::pair<int, int> diag_dest = {dix, diy};
                                if (visited.find(diag_dest) == visited.end()) {
                                    visited.insert(diag_dest);
                                    std::vector<std::pair<int, int>> next_path = path;
                                    next_path.push_back(diag_dest);
                                    q.push(next_path);
                                }
                            }
                        }
                    }
                } else {
                    std::pair<int, int> dest = {nx, ny};
                    if (visited.find(dest) == visited.end()) {
                        visited.insert(dest);
                        std::vector<std::pair<int, int>> next_path = path;
                        next_path.push_back(dest);
                        q.push(next_path);
                    }
                }
            }
        }
    }
    if (opp_pos.first != -1) {
        return get_shortest_path(start, target_y, {-1, -1});
    }
    return {};
}

bool QuoridorGame::has_path_to_row(std::pair<int, int> start, int target_y) const {
    // Fast BFS just checking reachability, no path storage
    std::queue<std::pair<int, int>> q;
    q.push(start);
    
    bool visited_arr[9][9];
    std::memset(visited_arr, 0, sizeof(visited_arr));
    visited_arr[start.first][start.second] = true;
    
    while (!q.empty()) {
        std::pair<int, int> curr = q.front();
        q.pop();
        
        int x = curr.first;
        int y = curr.second;
        
        if (y == target_y) {
            return true;
        }
        
        const std::pair<int, int> moves[4] = {{0, 1}, {0, -1}, {1, 0}, {-1, 0}};
        for (const auto& m : moves) {
            int nx = x + m.first;
            int ny = y + m.second;
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && !is_move_blocked(x, y, nx, ny)) {
                if (!visited_arr[nx][ny]) {
                    visited_arr[nx][ny] = true;
                    q.push({nx, ny});
                }
            }
        }
    }
    return false;
}

std::vector<Action> QuoridorGame::get_valid_pawn_moves(bool is_p1) const {
    std::pair<int, int> my_pos = is_p1 ? p1_pos : p2_pos;
    std::pair<int, int> opp_pos = is_p1 ? p2_pos : p1_pos;
    
    int px = my_pos.first;
    int py = my_pos.second;
    int ox = opp_pos.first;
    int oy = opp_pos.second;
    
    std::vector<Action> valid;
    const std::pair<int, int> dirs[4] = {{0, 1}, {0, -1}, {1, 0}, {-1, 0}};
    const std::string dir_names[4] = {"N", "S", "E", "W"};
    
    for (int i = 0; i < 4; ++i) {
        int dx = dirs[i].first;
        int dy = dirs[i].second;
        int nx = px + dx;
        int ny = py + dy;
        
        if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9) {
            if (!is_move_blocked(px, py, nx, ny)) {
                if (nx == ox && ny == oy) {
                    // Jump over opponent
                    int jx = nx + dx;
                    int jy = ny + dy;
                    bool is_straight_in_bounds = (jx >= 0 && jx < 9 && jy >= 0 && jy < 9);
                    bool is_straight_blocked_by_wall = is_straight_in_bounds && is_move_blocked(nx, ny, jx, jy);
                    
                    if (is_straight_in_bounds && !is_straight_blocked_by_wall) {
                        valid.push_back(Action::Move("jump_" + dir_names[i], jx, jy));
                    } else if (is_straight_blocked_by_wall || !is_straight_in_bounds) {
                        // Diagonal jump if straight is blocked by a wall or board boundary
                        if (dx == 0) { // moving vertically, check horizontal diagonals
                            std::string base_dir = (dir_names[i] == "N") ? "jump_N" : "jump_S";
                            if (nx - 1 >= 0 && !is_move_blocked(nx, ny, nx - 1, ny)) {
                                valid.push_back(Action::Move(base_dir + "W", nx - 1, ny));
                            }
                            if (nx + 1 < 9 && !is_move_blocked(nx, ny, nx + 1, ny)) {
                                valid.push_back(Action::Move(base_dir + "E", nx + 1, ny));
                            }
                        } else { // moving horizontally, check vertical diagonals
                            if (ny - 1 >= 0 && !is_move_blocked(nx, ny, nx, ny - 1)) {
                                std::string dest_dir = (dir_names[i] == "E") ? "jump_SE" : "jump_SW";
                                valid.push_back(Action::Move(dest_dir, nx, ny - 1));
                            }
                            if (ny + 1 < 9 && !is_move_blocked(nx, ny, nx, ny + 1)) {
                                std::string dest_dir = (dir_names[i] == "E") ? "jump_NE" : "jump_NW";
                                valid.push_back(Action::Move(dest_dir, nx, ny + 1));
                            }
                        }
                    }
                } else {
                    valid.push_back(Action::Move(dir_names[i], nx, ny));
                }
            }
        }
    }
    return valid;
}

int QuoridorGame::count_wall_contacts(int wx, int wy, char wall_type) const {
    if (wall_type == 'h') {
        bool c0 = (wx == 0);
        if (!c0 && wx >= 2 && h_walls[wx - 2][wy]) c0 = true;
        if (!c0 && wy >= 1 && v_walls[wx][wy - 1]) c0 = true;
        if (!c0 && wy + 1 < 8 && v_walls[wx][wy + 1]) c0 = true;

        bool c1 = false;
        if (wy >= 1 && v_walls[wx + 1][wy - 1]) c1 = true;
        if (!c1 && wy + 1 < 8 && v_walls[wx + 1][wy + 1]) c1 = true;

        bool c2 = (wx == 7);
        if (!c2 && wx + 2 < 8 && h_walls[wx + 2][wy]) c2 = true;
        if (!c2 && wy >= 1 && v_walls[wx + 2][wy - 1]) c2 = true;
        if (!c2 && wy + 1 < 8 && v_walls[wx + 2][wy + 1]) c2 = true;

        return (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0);
    } else {
        bool c0 = (wy == 0);
        if (!c0 && wy >= 2 && v_walls[wx][wy - 2]) c0 = true;
        if (!c0 && wx >= 1 && h_walls[wx - 1][wy]) c0 = true;
        if (!c0 && wx + 1 < 8 && h_walls[wx + 1][wy]) c0 = true;

        bool c1 = false;
        if (wx >= 1 && h_walls[wx - 1][wy + 1]) c1 = true;
        if (!c1 && wx + 1 < 8 && h_walls[wx + 1][wy + 1]) c1 = true;

        bool c2 = (wy == 7);
        if (!c2 && wy + 2 < 8 && v_walls[wx][wy + 2]) c2 = true;
        if (!c2 && wx >= 1 && h_walls[wx - 1][wy + 2]) c2 = true;
        if (!c2 && wx + 1 < 8 && h_walls[wx + 1][wy + 2]) c2 = true;

        return (c0 ? 1 : 0) + (c1 ? 1 : 0) + (c2 ? 1 : 0);
    }
}

bool QuoridorGame::does_wall_intersect_path(int wx, int wy, char wall_type, const std::vector<std::pair<int, int>>& path) const {
    if (path.size() < 2) return false;
    for (size_t i = 0; i < path.size() - 1; ++i) {
        int x1 = path[i].first;
        int y1 = path[i].second;
        int x2 = path[i + 1].first;
        int y2 = path[i + 1].second;

        if (x1 == x2) {
            int ymin = std::min(y1, y2);
            int ymax = std::max(y1, y2);
            if (wall_type == 'h' && (wx == x1 || wx == x1 - 1)) {
                if (ymax - ymin == 1) {
                    if (ymin == wy) return true;
                } else if (ymin <= wy && wy < ymax) {
                    return true;
                }
            }
        } else if (y1 == y2) {
            int xmin = std::min(x1, x2);
            int xmax = std::max(x1, x2);
            if (wall_type == 'v' && (wy == y1 || wy == y1 - 1)) {
                if (xmax - xmin == 1) {
                    if (xmin == wx) return true;
                } else if (xmin <= wx && wx < xmax) {
                    return true;
                }
            }
        } else {
            // Diagonal jump step: if wall is incident on either cell
            if (wall_type == 'h') {
                if ((wy == y1 || wy == y2 || wy == std::min(y1, y2)) &&
                    (wx >= std::min(x1, x2) - 1 && wx <= std::max(x1, x2))) {
                    return true;
                }
            } else {
                if ((wx == x1 || wx == x2 || wx == std::min(x1, x2)) &&
                    (wy >= std::min(y1, y2) - 1 && wy <= std::max(y1, y2))) {
                    return true;
                }
            }
        }
    }
    return false;
}

bool QuoridorGame::validate_wall_placement(int wx, int wy, char wall_type) const {
    // Tier 1: Bounds & Overlap checks
    if (wx < 0 || wx > 7 || wy < 0 || wy > 7) {
        return false;
    }
    if (wall_type == 'h') {
        if (h_walls[wx][wy] || (wx > 0 && h_walls[wx - 1][wy]) || (wx < 7 && h_walls[wx + 1][wy])) {
            return false;
        }
        if (v_walls[wx][wy]) {
            return false;
        }
    } else {
        if (v_walls[wx][wy] || (wy > 0 && v_walls[wx][wy - 1]) || (wy < 7 && v_walls[wx][wy + 1])) {
            return false;
        }
        if (h_walls[wx][wy]) {
            return false;
        }
    }

    // Full BFS connectivity check
    QuoridorGame* mutable_this = const_cast<QuoridorGame*>(this);
    if (wall_type == 'h') {
        mutable_this->h_walls[wx][wy] = true;
    } else {
        mutable_this->v_walls[wx][wy] = true;
    }

    bool p1_path_exists = has_path_to_row(p1_pos, 8);
    bool p2_path_exists = has_path_to_row(p2_pos, 0);

    if (wall_type == 'h') {
        mutable_this->h_walls[wx][wy] = false;
    } else {
        mutable_this->v_walls[wx][wy] = false;
    }

    return p1_path_exists && p2_path_exists;
}

bool QuoridorGame::validate_wall_placement_cached(int wx, int wy, char wall_type,
                                                 const std::vector<std::pair<int, int>>& p1_path,
                                                 const std::vector<std::pair<int, int>>& p2_path) const {
    // Tier 1: Bounds & Overlap checks
    if (wx < 0 || wx > 7 || wy < 0 || wy > 7) {
        return false;
    }
    if (wall_type == 'h') {
        if (h_walls[wx][wy] || (wx > 0 && h_walls[wx - 1][wy]) || (wx < 7 && h_walls[wx + 1][wy])) {
            return false;
        }
        if (v_walls[wx][wy]) {
            return false;
        }
    } else {
        if (v_walls[wx][wy] || (wy > 0 && v_walls[wx][wy - 1]) || (wy < 7 && v_walls[wx][wy + 1])) {
            return false;
        }
        if (h_walls[wx][wy]) {
            return false;
        }
    }

    // Tier 2a: Cached Shortest-Path Intersection Check
    if (!p1_path.empty() && !p2_path.empty() &&
        !does_wall_intersect_path(wx, wy, wall_type, p1_path) &&
        !does_wall_intersect_path(wx, wy, wall_type, p2_path)) {
        return true;
    }

    // Full BFS connectivity check
    QuoridorGame* mutable_this = const_cast<QuoridorGame*>(this);
    if (wall_type == 'h') {
        mutable_this->h_walls[wx][wy] = true;
    } else {
        mutable_this->v_walls[wx][wy] = true;
    }

    bool p1_path_exists = has_path_to_row(p1_pos, 8);
    bool p2_path_exists = has_path_to_row(p2_pos, 0);

    if (wall_type == 'h') {
        mutable_this->h_walls[wx][wy] = false;
    } else {
        mutable_this->v_walls[wx][wy] = false;
    }

    return p1_path_exists && p2_path_exists;
}

std::vector<std::tuple<int, int, char>> QuoridorGame::get_candidate_walls() const {
    std::vector<std::tuple<int, int, char>> candidates;
    
    // Simple lookup to avoid adding duplicates
    bool added_h[8][8];
    bool added_v[8][8];
    std::memset(added_h, 0, sizeof(added_h));
    std::memset(added_v, 0, sizeof(added_v));
    
    // 1. Add walls around both players (radius of 5)
    std::pair<int, int> positions[2] = {p1_pos, p2_pos};
    for (const auto& pos : positions) {
        int px = pos.first;
        int py = pos.second;
        for (int wx = std::max(0, px - 5); wx < std::min(8, px + 6); ++wx) {
            for (int wy = std::max(0, py - 5); wy < std::min(8, py + 6); ++wy) {
                if (!added_h[wx][wy]) {
                    candidates.push_back({wx, wy, 'h'});
                    added_h[wx][wy] = true;
                }
                if (!added_v[wx][wy]) {
                    candidates.push_back({wx, wy, 'v'});
                    added_v[wx][wy] = true;
                }
            }
        }
    }
    
    // 2. Add walls that intersect the shortest paths of both players
    std::vector<std::pair<int, int>> p1_path = get_shortest_path(p1_pos, 8, p2_pos);
    std::vector<std::pair<int, int>> p2_path = get_shortest_path(p2_pos, 0, p1_pos);
    
    std::vector<std::vector<std::pair<int, int>>> paths = {p1_path, p2_path};
    for (const auto& path : paths) {
        if (path.empty()) continue;
        for (size_t i = 0; i < path.size() - 1; ++i) {
            int x1 = path[i].first;
            int y1 = path[i].second;
            int x2 = path[i+1].first;
            int y2 = path[i+1].second;
            
            if (x1 == x2) { // vertical step, place horizontal wall blocking it
                int ymin = std::min(y1, y2);
                int wx_choices[2] = {x1, x1 - 1};
                for (int wx : wx_choices) {
                    if (wx >= 0 && wx < 8 && ymin >= 0 && ymin < 8) {
                        if (!added_h[wx][ymin]) {
                            candidates.push_back({wx, ymin, 'h'});
                            added_h[wx][ymin] = true;
                        }
                    }
                }
            } else { // horizontal step, place vertical wall blocking it
                int xmin = std::min(x1, x2);
                int wy_choices[2] = {y1, y1 - 1};
                for (int wy : wy_choices) {
                    if (xmin >= 0 && xmin < 8 && wy >= 0 && wy < 8) {
                        if (!added_v[xmin][wy]) {
                            candidates.push_back({xmin, wy, 'v'});
                            added_v[xmin][wy] = true;
                        }
                    }
                }
            }
        }
    }
    return candidates;
}

std::vector<Action> QuoridorGame::get_valid_actions() const {
    std::vector<Action> actions;
    
    // 1. Pawn moves
    std::vector<Action> pawn_moves = get_valid_pawn_moves(is_p1_turn);
    actions.insert(actions.end(), pawn_moves.begin(), pawn_moves.end());
    
    // 2. Wall placements
    int walls_left = is_p1_turn ? p1_walls_left : p2_walls_left;
    if (walls_left > 0) {
        std::vector<std::pair<int, int>> p1_path = get_shortest_path(p1_pos, 8, p2_pos);
        std::vector<std::pair<int, int>> p2_path = get_shortest_path(p2_pos, 0, p1_pos);
        std::vector<std::tuple<int, int, char>> candidates = get_candidate_walls();
        for (const auto& c : candidates) {
            int wx = std::get<0>(c);
            int wy = std::get<1>(c);
            char wtype = std::get<2>(c);
            
            if (validate_wall_placement_cached(wx, wy, wtype, p1_path, p2_path)) {
                actions.push_back(Action::Wall(wtype, wx, wy));
            }
        }
    }
    return actions;
}

void QuoridorGame::step(const Action& action) {
    if (action.type == "move") {
        if (is_p1_turn) {
            p1_pos = {action.to_x, action.to_y};
        } else {
            p2_pos = {action.to_x, action.to_y};
        }
    } else if (action.type == "wall") {
        int wx = action.wall_x;
        int wy = action.wall_y;
        int owner = is_p1_turn ? 1 : 2;
        int idx = wy * 8 + wx;
        if (action.wall_type == 'h') {
            h_walls[wx][wy] = true;
            h_wall_owners[wx][wy] = owner;
            h_bitboard |= (1ULL << idx);
            if (is_p1_turn) p1_walls_left--;
            else p2_walls_left--;
        } else {
            v_walls[wx][wy] = true;
            v_wall_owners[wx][wy] = owner;
            v_bitboard |= (1ULL << idx);
            if (is_p1_turn) p1_walls_left--;
            else p2_walls_left--;
        }
    }
    is_p1_turn = !is_p1_turn;
    move_count++;
}

int QuoridorGame::is_game_over() const {
    if (p1_pos.second == 8) {
        return 1; // P1 wins
    }
    if (p2_pos.second == 0) {
        return -1; // P2 wins
    }
    return 0; // still playing
}

bool QuoridorGame::are_shortest_path_dags_disjoint(int& l1_out, int& l2_out) const {
    const std::pair<int, int> dirs[4] = {{0, 1}, {0, -1}, {1, 0}, {-1, 0}};

    // 1. P1 forward BFS from p1_pos
    int d1[9][9];
    std::memset(d1, -1, sizeof(d1));
    std::queue<std::pair<int, int>> q;
    d1[p1_pos.first][p1_pos.second] = 0;
    q.push(p1_pos);
    while (!q.empty()) {
        std::pair<int, int> curr = q.front();
        q.pop();
        int cx = curr.first;
        int cy = curr.second;
        for (const auto& d : dirs) {
            int nx = cx + d.first;
            int ny = cy + d.second;
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && d1[nx][ny] == -1 && !is_move_blocked(cx, cy, nx, ny)) {
                d1[nx][ny] = d1[cx][cy] + 1;
                q.push({nx, ny});
            }
        }
    }

    // 2. P1 reverse BFS from target row 8
    int r1[9][9];
    std::memset(r1, -1, sizeof(r1));
    for (int x = 0; x < 9; ++x) {
        r1[x][8] = 0;
        q.push({x, 8});
    }
    while (!q.empty()) {
        std::pair<int, int> curr = q.front();
        q.pop();
        int cx = curr.first;
        int cy = curr.second;
        for (const auto& d : dirs) {
            int nx = cx + d.first;
            int ny = cy + d.second;
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && r1[nx][ny] == -1 && !is_move_blocked(cx, cy, nx, ny)) {
                r1[nx][ny] = r1[cx][cy] + 1;
                q.push({nx, ny});
            }
        }
    }

    int l1 = r1[p1_pos.first][p1_pos.second];
    l1_out = l1;
    if (l1 <= 0 || l1 > 100) return false;

    // 3. P2 forward BFS from p2_pos
    int d2[9][9];
    std::memset(d2, -1, sizeof(d2));
    d2[p2_pos.first][p2_pos.second] = 0;
    q.push(p2_pos);
    while (!q.empty()) {
        std::pair<int, int> curr = q.front();
        q.pop();
        int cx = curr.first;
        int cy = curr.second;
        for (const auto& d : dirs) {
            int nx = cx + d.first;
            int ny = cy + d.second;
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && d2[nx][ny] == -1 && !is_move_blocked(cx, cy, nx, ny)) {
                d2[nx][ny] = d2[cx][cy] + 1;
                q.push({nx, ny});
            }
        }
    }

    // 4. P2 reverse BFS from target row 0
    int r2[9][9];
    std::memset(r2, -1, sizeof(r2));
    for (int x = 0; x < 9; ++x) {
        r2[x][0] = 0;
        q.push({x, 0});
    }
    while (!q.empty()) {
        std::pair<int, int> curr = q.front();
        q.pop();
        int cx = curr.first;
        int cy = curr.second;
        for (const auto& d : dirs) {
            int nx = cx + d.first;
            int ny = cy + d.second;
            if (nx >= 0 && nx < 9 && ny >= 0 && ny < 9 && r2[nx][ny] == -1 && !is_move_blocked(cx, cy, nx, ny)) {
                r2[nx][ny] = r2[cx][cy] + 1;
                q.push({nx, ny});
            }
        }
    }

    int l2 = r2[p2_pos.first][p2_pos.second];
    l2_out = l2;
    if (l2 <= 0 || l2 > 100) return false;

    // 5. Check if any cell (x, y) belongs to BOTH shortest-path DAGs
    for (int x = 0; x < 9; ++x) {
        for (int y = 0; y < 9; ++y) {
            bool in_dag1 = (d1[x][y] >= 0 && r1[x][y] >= 0 && d1[x][y] + r1[x][y] == l1);
            bool in_dag2 = (d2[x][y] >= 0 && r2[x][y] >= 0 && d2[x][y] + r2[x][y] == l2);
            if (in_dag1 && in_dag2) {
                return false;
            }
        }
    }

    return true;
}

namespace {

struct Cell {
    uint8_t x;
    uint8_t y;
};

struct WallCand {
    int wx;
    int wy;
    int idx;
    bool is_h;
};

struct WallMask {
    uint64_t h;
    uint64_t v;
};

inline bool is_blocked_fast(int x1, int y1, int x2, int y2,
                            const uint8_t h_arr[64], const uint8_t v_arr[64]) {
    if (x1 == x2) {
        if (y1 - y2 == 1 || y2 - y1 == 1) {
            int y_min = std::min(y1, y2);
            if (x1 >= 0 && x1 <= 7 && h_arr[y_min * 8 + x1]) return true;
            if (x1 - 1 >= 0 && x1 - 1 <= 7 && h_arr[y_min * 8 + (x1 - 1)]) return true;
            return false;
        }
    } else if (y1 == y2) {
        if (x1 - x2 == 1 || x2 - x1 == 1) {
            int x_min = std::min(x1, x2);
            if (y1 >= 0 && y1 <= 7 && v_arr[y1 * 8 + x_min]) return true;
            if (y1 - 1 >= 0 && y1 - 1 <= 7 && v_arr[(y1 - 1) * 8 + x_min]) return true;
            return false;
        }
    }
    return true;
}

inline bool is_overlap_fast(int wx, int wy, bool is_h,
                            const uint8_t h_arr[64], const uint8_t v_arr[64]) {
    if (wx < 0 || wx > 7 || wy < 0 || wy > 7) return true;
    int idx = wy * 8 + wx;
    if (is_h) {
        if (h_arr[idx] || (wx - 1 >= 0 && h_arr[idx - 1]) || (wx + 1 <= 7 && h_arr[idx + 1])) return true;
        if (v_arr[idx]) return true;
    } else {
        if (v_arr[idx] || (wy - 1 >= 0 && v_arr[idx - 8]) || (wy + 1 <= 7 && v_arr[idx + 8])) return true;
        if (h_arr[idx]) return true;
    }
    return false;
}

void reverse_dist_from_goal(int goal_y, const uint8_t h_arr[64], const uint8_t v_arr[64], int16_t r_out[81]) {
    for (int i = 0; i < 81; ++i) r_out[i] = -1;
    uint8_t q[81];
    int head = 0;
    int tail = 0;
    for (int x = 0; x < 9; ++x) {
        int idx = goal_y * 9 + x;
        r_out[idx] = 0;
        q[tail++] = static_cast<uint8_t>(idx);
    }
    while (head < tail) {
        int curr = q[head++];
        int cx = curr % 9;
        int cy = curr / 9;
        int16_t next_dist = static_cast<int16_t>(r_out[curr] + 1);
        if (cy + 1 < 9 && r_out[curr + 9] == -1 && !is_blocked_fast(cx, cy, cx, cy + 1, h_arr, v_arr)) {
            r_out[curr + 9] = next_dist;
            q[tail++] = static_cast<uint8_t>(curr + 9);
        }
        if (cy - 1 >= 0 && r_out[curr - 9] == -1 && !is_blocked_fast(cx, cy, cx, cy - 1, h_arr, v_arr)) {
            r_out[curr - 9] = next_dist;
            q[tail++] = static_cast<uint8_t>(curr - 9);
        }
        if (cx + 1 < 9 && r_out[curr + 1] == -1 && !is_blocked_fast(cx, cy, cx + 1, cy, h_arr, v_arr)) {
            r_out[curr + 1] = next_dist;
            q[tail++] = static_cast<uint8_t>(curr + 1);
        }
        if (cx - 1 >= 0 && r_out[curr - 1] == -1 && !is_blocked_fast(cx, cy, cx - 1, cy, h_arr, v_arr)) {
            r_out[curr - 1] = next_dist;
            q[tail++] = static_cast<uint8_t>(curr - 1);
        }
    }
}

void reachable_before_goal(int start_x, int start_y, int goal_y,
                           const uint8_t h_arr[64], const uint8_t v_arr[64], uint8_t vis_out[81]) {
    std::memset(vis_out, 0, 81);
    uint8_t q[81];
    int start_idx = start_y * 9 + start_x;
    int head = 0;
    int tail = 0;
    vis_out[start_idx] = 1;
    if (start_y == goal_y) return;
    q[tail++] = static_cast<uint8_t>(start_idx);
    while (head < tail) {
        int curr = q[head++];
        int cx = curr % 9;
        int cy = curr / 9;
        if (cy + 1 < 9 && !vis_out[curr + 9] && !is_blocked_fast(cx, cy, cx, cy + 1, h_arr, v_arr)) {
            vis_out[curr + 9] = 1;
            if (cy + 1 != goal_y) q[tail++] = static_cast<uint8_t>(curr + 9);
        }
        if (cy - 1 >= 0 && !vis_out[curr - 9] && !is_blocked_fast(cx, cy, cx, cy - 1, h_arr, v_arr)) {
            vis_out[curr - 9] = 1;
            if (cy - 1 != goal_y) q[tail++] = static_cast<uint8_t>(curr - 9);
        }
        if (cx + 1 < 9 && !vis_out[curr + 1] && !is_blocked_fast(cx, cy, cx + 1, cy, h_arr, v_arr)) {
            vis_out[curr + 1] = 1;
            q[tail++] = static_cast<uint8_t>(curr + 1);
        }
        if (cx - 1 >= 0 && !vis_out[curr - 1] && !is_blocked_fast(cx, cy, cx - 1, cy, h_arr, v_arr)) {
            vis_out[curr - 1] = 1;
            q[tail++] = static_cast<uint8_t>(curr - 1);
        }
    }
}

int reconstruct_path(int start_x, int start_y, const int16_t r[81],
                     const uint8_t h_arr[64], const uint8_t v_arr[64], Cell path_out[81]) {
    int cx = start_x;
    int cy = start_y;
    int d = r[cy * 9 + cx];
    if (d < 0) return 0;
    int len = 0;
    path_out[len++] = {static_cast<uint8_t>(cx), static_cast<uint8_t>(cy)};
    while (d > 0 && len < 81) {
        int target = d - 1;
        if (cy + 1 < 9 && r[(cy + 1) * 9 + cx] == target && !is_blocked_fast(cx, cy, cx, cy + 1, h_arr, v_arr)) {
            cy++;
        } else if (cy - 1 >= 0 && r[(cy - 1) * 9 + cx] == target && !is_blocked_fast(cx, cy, cx, cy - 1, h_arr, v_arr)) {
            cy--;
        } else if (cx + 1 < 9 && r[cy * 9 + (cx + 1)] == target && !is_blocked_fast(cx, cy, cx + 1, cy, h_arr, v_arr)) {
            cx++;
        } else if (cx - 1 >= 0 && r[cy * 9 + (cx - 1)] == target && !is_blocked_fast(cx, cy, cx - 1, cy, h_arr, v_arr)) {
            cx--;
        } else {
            return 0;
        }
        path_out[len++] = {static_cast<uint8_t>(cx), static_cast<uint8_t>(cy)};
        d = target;
    }
    return (d == 0) ? len : 0;
}

bool is_disconnecting_wall_harmless(int wx, int wy, bool is_h,
                                    const uint8_t pre_reach[81], const int16_t r_new[81]) {
    int a1, b1, a2, b2;
    if (is_h) {
        a1 = wy * 9 + wx;
        b1 = (wy + 1) * 9 + wx;
        a2 = wy * 9 + (wx + 1);
        b2 = (wy + 1) * 9 + (wx + 1);
    } else {
        a1 = wy * 9 + wx;
        b1 = wy * 9 + (wx + 1);
        a2 = (wy + 1) * 9 + wx;
        b2 = (wy + 1) * 9 + (wx + 1);
    }
    bool g_a1 = (pre_reach[a1] == 1 && r_new[a1] >= 0);
    bool g_b1 = (pre_reach[b1] == 1 && r_new[b1] >= 0);
    bool g_a2 = (pre_reach[a2] == 1 && r_new[a2] >= 0);
    bool g_b2 = (pre_reach[b2] == 1 && r_new[b2] >= 0);
    if ((g_a1 && g_b1) || (g_a2 && g_b2)) return false;
    int non_goal_count =
        ((g_a1 && r_new[a1] > 0) ? 1 : 0) +
        ((g_b1 && r_new[b1] > 0) ? 1 : 0) +
        ((g_a2 && r_new[a2] > 0) ? 1 : 0) +
        ((g_b2 && r_new[b2] > 0) ? 1 : 0);
    return non_goal_count <= 1;
}

int last_cut_edge_index(int wx, int wy, bool is_h, const Cell path[81], int path_len) {
    int last = -1;
    for (int i = 0; i < path_len - 1; ++i) {
        int x1 = path[i].x;
        int y1 = path[i].y;
        int x2 = path[i + 1].x;
        int y2 = path[i + 1].y;
        if (is_h && x1 == x2) {
            int ym = std::min(y1, y2);
            if (ym == wy && (wx == x1 || wx == x1 - 1)) last = i;
        } else if (!is_h && y1 == y2) {
            int xm = std::min(x1, x2);
            if (xm == wx && (wy == y1 || wy == y1 - 1)) last = i;
        }
    }
    return last;
}

struct NextState {
    WallCand w;
    uint64_t next_h;
    uint64_t next_v;
    int16_t r_new[81];
    Cell q_new[81];
    int q_len;
};

struct WallSolverCtx {
    uint8_t h_arr[64];
    uint8_t v_arr[64];
    int start_x;
    int start_y;
    int start_idx;
    int goal_y;
    int max_allowed_dist;
    int max_nodes;
    int nodes;
    uint64_t add_h;
    uint64_t add_v;
    std::vector<WallMask> seen;

    bool has_seen(uint64_t h, uint64_t v) const {
        for (size_t i = 0; i < seen.size(); ++i) {
            if (seen[i].h == h && seen[i].v == v) return true;
        }
        return false;
    }

    bool dfs(int rem, const int16_t r_curr[81], const Cell path[81], int path_len) {
        if (++nodes > max_nodes) return false;
        int curr_dist = r_curr[start_idx];
        if (curr_dist < 0 || curr_dist > max_allowed_dist) return false;
        if (rem == 0) return true;
        if (path_len <= 0) return false;

        uint8_t cand_seen[128];
        std::memset(cand_seen, 0, sizeof(cand_seen));
        std::vector<WallCand> candidates;
        candidates.reserve(24);

        for (int i = 0; i < path_len - 1; ++i) {
            int x1 = path[i].x;
            int y1 = path[i].y;
            int x2 = path[i + 1].x;
            int y2 = path[i + 1].y;
            if (x1 == x2) {
                int wy = std::min(y1, y2);
                for (int wx = x1 - 1; wx <= x1; ++wx) {
                    if (wx < 0 || wx > 7) continue;
                    int cid = wy * 8 + wx;
                    if (cand_seen[cid]) continue;
                    cand_seen[cid] = 1;
                    if (!is_overlap_fast(wx, wy, true, h_arr, v_arr)) {
                        candidates.push_back({wx, wy, cid, true});
                    }
                }
            } else {
                int wx = std::min(x1, x2);
                for (int wy = y1 - 1; wy <= y1; ++wy) {
                    if (wy < 0 || wy > 7) continue;
                    int idx = wy * 8 + wx;
                    int cid = 64 + idx;
                    if (cand_seen[cid]) continue;
                    cand_seen[cid] = 1;
                    if (!is_overlap_fast(wx, wy, false, h_arr, v_arr)) {
                        candidates.push_back({wx, wy, idx, false});
                    }
                }
            }
        }

        bool has_pre_reach = false;
        uint8_t pre_reach[81];
        std::vector<NextState> next_states;

        for (size_t i = 0; i < candidates.size(); ++i) {
            const WallCand& w = candidates[i];
            uint64_t bit = (1ULL << w.idx);
            uint64_t next_h = w.is_h ? (add_h | bit) : add_h;
            uint64_t next_v = w.is_h ? add_v : (add_v | bit);
            if (has_seen(next_h, next_v)) continue;

            if (w.is_h) h_arr[w.idx] = 1;
            else v_arr[w.idx] = 1;

            int16_t r_new[81];
            reverse_dist_from_goal(goal_y, h_arr, v_arr, r_new);
            int s_last = last_cut_edge_index(w.wx, w.wy, w.is_h, path, path_len);
            Cell q_new[81];
            int q_len = 0;
            if (rem > 1 && r_new[start_idx] >= 0) {
                q_len = reconstruct_path(start_x, start_y, r_new, h_arr, v_arr, q_new);
            }

            if (w.is_h) h_arr[w.idx] = 0;
            else v_arr[w.idx] = 0;

            int new_dist = r_new[start_idx];
            if (new_dist < 0) {
                if (!has_pre_reach) {
                    reachable_before_goal(start_x, start_y, goal_y, h_arr, v_arr, pre_reach);
                    has_pre_reach = true;
                }
                if (!is_disconnecting_wall_harmless(w.wx, w.wy, w.is_h, pre_reach, r_new)) {
                    return false;
                }
                continue;
            }

            if (new_dist > max_allowed_dist) {
                return false;
            }

            // Guard against wait-and-slam cul-de-sac traps along path[0..s_last].
            for (int s = 0; s <= s_last; ++s) {
                int d_s = r_new[path[s].y * 9 + path[s].x];
                if (d_s < 0) continue;
                if (s + d_s > max_allowed_dist) return false;
                if (rem > 1 && s + d_s > new_dist) return false;
            }

            if (seen.size() >= 1024) return false;

            if (rem > 1) {
                if (q_len <= 0) return false;
                for (int s = 0; s <= s_last; ++s) {
                    if (s >= q_len || q_new[s].x != path[s].x || q_new[s].y != path[s].y) {
                        return false;
                    }
                }
                seen.push_back({next_h, next_v});
                NextState st;
                st.w = w;
                st.next_h = next_h;
                st.next_v = next_v;
                std::memcpy(st.r_new, r_new, sizeof(r_new));
                std::memcpy(st.q_new, q_new, sizeof(q_new));
                st.q_len = q_len;
                next_states.push_back(st);
            } else {
                seen.push_back({next_h, next_v});
            }
        }

        for (size_t i = 0; i < next_states.size(); ++i) {
            const NextState& st = next_states[i];
            uint64_t prev_h = add_h;
            uint64_t prev_v = add_v;
            add_h = st.next_h;
            add_v = st.next_v;
            if (st.w.is_h) h_arr[st.w.idx] = 1;
            else v_arr[st.w.idx] = 1;

            bool ok = dfs(rem - 1, st.r_new, st.q_new, st.q_len);

            if (st.w.is_h) h_arr[st.w.idx] = 0;
            else v_arr[st.w.idx] = 0;
            add_h = prev_h;
            add_v = prev_v;

            if (!ok) return false;
        }

        return true;
    }
};

bool is_attacker_win_unstoppable(const std::pair<int, int>& att_pos, int goal_y,
                                 int defender_walls, int max_allowed_dist,
                                 const bool h_walls[8][8], const bool v_walls[8][8],
                                 int max_nodes = 64) {
    if (max_allowed_dist < 0) return false;
    WallSolverCtx ctx;
    for (int wy = 0; wy < 8; ++wy) {
        for (int wx = 0; wx < 8; ++wx) {
            int idx = wy * 8 + wx;
            ctx.h_arr[idx] = h_walls[wx][wy] ? 1 : 0;
            ctx.v_arr[idx] = v_walls[wx][wy] ? 1 : 0;
        }
    }
    ctx.start_x = att_pos.first;
    ctx.start_y = att_pos.second;
    ctx.start_idx = ctx.start_y * 9 + ctx.start_x;
    ctx.goal_y = goal_y;
    ctx.max_allowed_dist = max_allowed_dist;
    ctx.max_nodes = max_nodes;
    ctx.nodes = 0;
    ctx.add_h = 0ULL;
    ctx.add_v = 0ULL;
    ctx.seen.reserve(128);

    int16_t r_init[81];
    reverse_dist_from_goal(goal_y, ctx.h_arr, ctx.v_arr, r_init);
    Cell p_init[81];
    int p_len = reconstruct_path(ctx.start_x, ctx.start_y, r_init, ctx.h_arr, ctx.v_arr, p_init);
    return ctx.dfs(defender_walls, r_init, p_init, p_len);
}

} // namespace

int QuoridorGame::get_guaranteed_winner(bool check_walls) const {
    if (is_game_over() != 0) return is_game_over();

    int l1 = 999, l2 = 999;
    bool disjoint = are_shortest_path_dags_disjoint(l1, l2);
    if (l1 >= 999 || l2 >= 999) return 0;

    // P1 guaranteed win check (only if P2 has 0 walls left to block P1)
    if (p2_walls_left == 0) {
        if (disjoint) {
            if (l1 < l2 || (l1 == l2 && is_p1_turn)) return 1;
        } else {
            if (l1 <= l2 - 3 || (l1 == l2 - 2 && is_p1_turn)) return 1;
        }
    }

    // P2 guaranteed win check (only if P1 has 0 walls left to block P2)
    if (p1_walls_left == 0) {
        if (disjoint) {
            if (l2 < l1 || (l2 == l1 && !is_p1_turn)) return -1;
        } else {
            if (l2 <= l1 - 3 || (l2 == l1 - 2 && !is_p1_turn)) return -1;
        }
    }

    if (!check_walls) return 0;

    // Conservative non-zero-wall bottleneck proof (mirrors JS getGuaranteedWinner()).
    if (p2_walls_left > 0) {
        int p1_max_allowed = is_p1_turn ? (l2 - 2) : (l2 - 3);
        if (l1 <= p1_max_allowed &&
            is_attacker_win_unstoppable(p1_pos, 8, p2_walls_left, p1_max_allowed, h_walls, v_walls)) {
            return 1;
        }
    }

    if (p1_walls_left > 0) {
        int p2_max_allowed = !is_p1_turn ? (l1 - 2) : (l1 - 3);
        if (l2 <= p2_max_allowed &&
            is_attacker_win_unstoppable(p2_pos, 0, p1_walls_left, p2_max_allowed, h_walls, v_walls)) {
            return -1;
        }
    }

    return 0;
}

double QuoridorGame::evaluate_heuristic() const {
    std::vector<std::pair<int, int>> p1_path = get_shortest_path(p1_pos, 8, p2_pos);
    std::vector<std::pair<int, int>> p2_path = get_shortest_path(p2_pos, 0, p1_pos);
    
    int p1_len = p1_path.empty() ? 20 : (static_cast<int>(p1_path.size()) - 1);
    int p2_len = p2_path.empty() ? 20 : (static_cast<int>(p2_path.size()) - 1);
    
    int diff = p2_len - p1_len;
    int wall_diff = p1_walls_left - p2_walls_left;
    
    double score = diff + 0.1 * wall_diff;
    return std::max(-1.0, std::min(1.0, score / 10.0));
}

std::set<std::pair<int, int>> QuoridorGame::get_h_walls_set() const {
    std::set<std::pair<int, int>> s;
    for (int x = 0; x < 8; ++x) {
        for (int y = 0; y < 8; ++y) {
            if (h_walls[x][y]) s.insert({x, y});
        }
    }
    return s;
}

std::set<std::pair<int, int>> QuoridorGame::get_v_walls_set() const {
    std::set<std::pair<int, int>> s;
    for (int x = 0; x < 8; ++x) {
        for (int y = 0; y < 8; ++y) {
            if (v_walls[x][y]) s.insert({x, y});
        }
    }
    return s;
}

std::map<std::string, int> QuoridorGame::get_h_wall_owners_map() const {
    std::map<std::string, int> m;
    for (int x = 0; x < 8; ++x) {
        for (int y = 0; y < 8; ++y) {
            if (h_wall_owners[x][y] != 0) {
                std::stringstream ss;
                ss << x << "," << y;
                m[ss.str()] = h_wall_owners[x][y];
            }
        }
    }
    return m;
}

std::map<std::string, int> QuoridorGame::get_v_wall_owners_map() const {
    std::map<std::string, int> m;
    for (int x = 0; x < 8; ++x) {
        for (int y = 0; y < 8; ++y) {
            if (v_wall_owners[x][y] != 0) {
                std::stringstream ss;
                ss << x << "," << y;
                m[ss.str()] = v_wall_owners[x][y];
            }
        }
    }
    return m;
}

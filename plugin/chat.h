// Is the team quick chat in use (the story's own, or RLCareer Overhaul's)? A 3v3, switched on, with at least one of its
// groups ticked. Then the D-pad is all its own. From the two files written for the bots: inventory-quick-chat.tsv ("<session> <enabled> <calls>
// <until>", then a line per menu entry) and inventory-cameras.tsv ("<match> <until> <other cars> ...").
#pragma once
#include <istream>
#include <sstream>
#include <string>

namespace chat {
inline bool inUse(std::istream& menu, std::istream& match) {
    std::string line, id, until, others, session;
    int enabled = 0;
    if (!(match >> id >> until >> others) || others != "5" || !std::getline(menu, line)) return false;
    if (!(std::istringstream(line) >> session >> enabled) || enabled != 1) return false;
    while (std::getline(menu, line)) if (line.find_first_not_of(" \t\r") != std::string::npos) return true;
    return false;
}
}  // namespace chat

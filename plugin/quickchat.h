// The team quick chat in the game: which lines there are, who is playing, and the D-pad menu. No game calls in here, so
// it can be tested without Rocket League (plugin-test.cpp); rlcstorymoments.cpp reads the pad and draws it.
// Only used when RLCareer Overhaul's own plugin (rlcareercameras) is not there.
// Adapted from RLCareer Overhaul 0.10.57 (src/cameras.cpp), Copyright (c) 2026 Ettyg99, MIT License:
// licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt
#pragma once
#include <algorithm>
#include <array>
#include <istream>
#include <optional>
#include <sstream>
#include <string>
#include <vector>

namespace quick {
using Ms = long long;
constexpr Ms kMenuMs = 2300, kShowMs = 2900, kBetweenCallsMs = 1300, kSamePressMs = 175, kOrderMs = 4500;
constexpr std::array<const char*, 4> kKeys{"XboxTypeS_DPad_Up", "XboxTypeS_DPad_Left", "XboxTypeS_DPad_Right", "XboxTypeS_DPad_Down"};
constexpr std::array<const char*, 4> kGroups{"ORDERS", "KICK-OFF", "REQUESTS", "SUPPORT"};
constexpr std::array<int, 4> kOpens{0, 2, 3, 1};  // up, left, right, down
constexpr int kKickoff = 1;

// A name as it is compared: lower case, without the spaces around it.
inline std::string key(std::string name) {
    std::transform(name.begin(), name.end(), name.begin(), [](unsigned char c) {
        if (c == ';' || c == '"') return ' ';
        return c >= 'A' && c <= 'Z' ? static_cast<char>(c + ('a' - 'A')) : static_cast<char>(c);
    });
    const auto first = name.find_first_not_of(" \t\r\n");
    if (first == std::string::npos) return {};
    return name.substr(first, name.find_last_not_of(" \t\r\n") - first + 1);
}

struct Line { std::string id, words; };
// inventory-quick-chat.tsv: "<session> <on> <team-mates talk> <until>", then 16 lines "<id>\t<words>" (empty: group off).
struct Menu {
    std::string session;
    bool on = false, calls = false;
    std::array<Line, 16> lines;
    bool group(int g) const { return g >= 0 && g < 4 && !lines[size_t(g) * 4].id.empty(); }
    bool any() const { return on && (group(0) || group(1) || group(2) || group(3)); }
};
inline Menu readMenu(std::istream& in, Ms now) {
    Menu m;
    Ms until = 0;
    if (!(in >> m.session >> m.on >> m.calls >> until) || until < now) return {};
    std::string line;
    std::getline(in, line);
    for (auto& entry : m.lines) {
        if (!std::getline(in, line)) break;
        while (!line.empty() && line.back() == '\r') line.pop_back();
        const auto tab = line.find('\t');
        if (tab == std::string::npos) continue;
        entry = {line.substr(0, tab), line.substr(tab + 1, 64)};
    }
    return m;
}

// inventory-cameras.tsv: "<match> <until> <how many others> ...", then their names. Five others: a 3v3 you play yourself.
struct Match {
    std::string token;
    Ms until = 0;
    std::vector<std::string> others;
    bool mine(const Menu& m) const { return others.size() == 5 && !m.session.empty() && token.starts_with(m.session + "-"); }
};
inline Match readMatch(std::istream& in, Ms now) {
    Match m;
    unsigned count = 0;
    if (!(in >> m.token >> m.until >> count) || count != 5 || m.token.size() > 100 || m.until <= now) return {};
    std::string line;
    std::getline(in, line);
    while (m.others.size() < count && std::getline(in, line)) {
        const auto name = key(line.substr(0, line.find('\t')));
        if (name.empty() || name.size() > 100 || std::find(m.others.begin(), m.others.end(), name) != m.others.end()) return {};
        m.others.push_back(name);
    }
    return m.others.size() == count ? m : Match{};
}

// inventory-quick-bot.txt: "<match> <when>", the team-mate's name, what it says.
struct Call { std::string who, words; Ms at = 0; };
inline std::optional<Call> readCall(std::istream& in, const std::string& match, Ms now) {
    std::string token, rest;
    Call c;
    if (!(in >> token >> c.at) || token != match || c.at > now || now - c.at >= 3000) return std::nullopt;
    std::getline(in, rest);
    std::getline(in, c.who);
    std::getline(in, c.words);
    for (auto* s : {&c.who, &c.words}) while (!s->empty() && s->back() == '\r') s->pop_back();
    if (c.who.empty() || c.who.size() > 48 || c.words.empty() || c.words.size() > 48) return std::nullopt;
    return c;
}

// The D-pad: one press opens a group, the next one picks a line.
class Pad {
public:
    enum class Did { nothing, opened, sent, passed };  // passed: that group is off, so the button does what it did before
    struct Press { Did did = Did::nothing; int group = -1; Line line; };
    Press press(int dir, const Menu& menu, bool ballHit, Ms now) {
        if (dir < 0 || dir > 3 || !menu.on) return {};
        if (lastDir_ == dir && now - lastPress_ < kSamePressMs) return {};
        lastDir_ = dir;
        lastPress_ = now;
        if (open(now)) {
            const int g = group_;
            group_ = -1;
            const Line& line = menu.lines[size_t(g) * 4 + size_t(dir)];
            if ((g == kKickoff && ballHit) || now - lastSent_ < kBetweenCallsMs || line.id.empty()) return {};
            lastSent_ = now;
            return {Did::sent, g, line};
        }
        const int g = kOpens[size_t(dir)];
        if (!menu.group(g)) return {Did::passed, g, {}};
        if (g == kKickoff && ballHit) return {};
        group_ = g;
        until_ = now + kMenuMs;
        return {Did::opened, g, {}};
    }
    bool open(Ms now) const { return group_ >= 0 && until_ >= now; }
    int group() const { return group_; }
    float left(Ms now) const { return open(now) ? float(until_ - now) / float(kMenuMs) : 0.0f; }
    void reset() { *this = Pad{}; }

private:
    int group_ = -1, lastDir_ = -1;
    Ms until_ = 0, lastPress_ = -100000, lastSent_ = -100000;
};
// inventory-quick-command.txt, what the bots read.
inline std::string order(const std::string& match, const Pad::Press& p, Ms now) {
    return match + " " + std::to_string(now + kOrderMs) + " " + std::to_string(p.group) + " " + p.line.id + "\n";
}
}  // namespace quick

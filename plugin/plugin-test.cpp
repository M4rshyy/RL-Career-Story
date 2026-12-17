// Tests for titles.h (the scoreboard titles) on a pretend game, and quickchat.h (the team quick chat). Build and run: plugin\test-plugin.cmd
#include "chat.h"
#include "quickchat.h"
#include "titles.h"
#include <cstdio>
#include <memory>
#include <sstream>

static int failures = 0;
#define CHECK(cond, ...) do { if (!(cond)) { failures++; std::printf("  FAIL: " __VA_ARGS__); std::printf("\n"); } } while (0)

// A pretend game for titles.h: a program image with the code it looks for, names, objects, and a title list.
struct PretendGame {
    std::vector<unsigned char> image = std::vector<unsigned char>(0x300000);
    std::vector<std::unique_ptr<std::vector<unsigned char>>> blocks;
    std::vector<titles::Address> names, objects;
    std::vector<unsigned char> rows;
    titles::Address list = 0;
    template <class T> static void set(titles::Address at, T v) { std::memcpy(reinterpret_cast<void*>(at), &v, sizeof v); }
    titles::Address block(size_t size) { blocks.push_back(std::make_unique<std::vector<unsigned char>>(size)); return reinterpret_cast<titles::Address>(blocks.back()->data()); }
    int name(const std::string& text) {
        auto at = block(0x18 + 200);
        set(at + 8, int(names.size()));
        for (size_t i = 0; i < text.size(); i++) set(at + 0x18 + 2 * i, wchar_t(text[i]));
        names.push_back(at);
        return int(names.size()) - 1;
    }
    titles::Address object(int named, titles::Address type) {
        auto at = block(0x200);
        set(at + 0x48, named); set(at + 0x50, type);
        objects.push_back(at);
        return at;
    }
    void text(titles::Address at, const std::wstring& s, int room) {
        auto data = block(room * 2 + 8);
        std::memcpy(reinterpret_cast<void*>(data), s.c_str(), (s.size() + 1) * 2);
        set(at, titles::Array{data, int(s.size()) + 1, room});
    }
    titles::Address row(int i) { return reinterpret_cast<titles::Address>(rows.data()) + i * 88; }
    std::wstring words(int i) { titles::Memory m; return m.text(row(i) + 8).value_or(L"(broken)"); }
    PretendGame() {
        IMAGE_DOS_HEADER dos{}; dos.e_magic = IMAGE_DOS_SIGNATURE; dos.e_lfanew = 0x100;
        IMAGE_NT_HEADERS64 head{}; head.Signature = IMAGE_NT_SIGNATURE; head.OptionalHeader.SizeOfImage = DWORD(image.size());
        std::memcpy(&image[0], &dos, sizeof dos); std::memcpy(&image[0x100], &head, sizeof head);
        const unsigned char code[] = {0x49, 0x63, 0x4E, 0x08, 0x48, 0x8B, 0x05, 0, 0, 0, 0, 0x4C, 0x89, 0x34, 0xC8, 0xEB, 0x08};
        const size_t at = 0x100000 - 5, table = 0x280000;     // across the edge of two reads
        std::memcpy(&image[at], code, sizeof code);
        int relative = int(table - (at + 11)); std::memcpy(&image[at + 7], &relative, 4);
        name("None");
        auto meta = object(name("Class"), 0);
        auto type = object(name("TitleConfig_X"), meta), field = object(name("Titles"), meta), inner = object(name("Inner"), meta);
        set(type + 0x88, field); set(field + 0x98, 0x88); set(field + 0xC8, inner); set(inner + 0x74, 88);
        object(name("Default__TitleConfig_X"), type);
        int config = name("PlayerTitleConfig");
        auto little = object(config, type); set(little + 0x88, titles::Array{block(176), 2, 2});
        list = object(config, type);
        rows.resize(150 * 88);
        for (int i = 0; i < 150; i++) {
            set(row(i), i == 10 ? name("RLCS_2026_Contender") : i == 11 ? name("RLCS_2026_Major_1_Contender") : i == 12 ? name("RLCS_2025_Challenger") : name("Title_" + std::to_string(i)));
            text(row(i) + 8, i == 10 ? L"RLCS 2026 Contender" : i == 11 ? L"RLCS 2026 Boston Major Contender" : i == 12 ? L"RLCS 2025 Challenger" : L"Some title", i == 11 ? 33 : i == 10 ? 20 : 21);
        }
        set(list + 0x88, titles::Array{row(0), 150, 150});
        while (objects.size() < 12000) objects.push_back(meta);
        titles::Array n{reinterpret_cast<titles::Address>(names.data()), int(names.size()), int(names.size())}, o{reinterpret_cast<titles::Address>(objects.data()), int(objects.size()), int(objects.size())};
        std::memcpy(&image[table], &n, sizeof n); std::memcpy(&image[table + 0x48], &o, sizeof o);
    }
};

int main() {
    // The titles: the game's own words change for the match and come back exactly.
    {
        std::istringstream file("// key\ttitle id\ttext\n" "stizzy\tRLCS_2026_World_Championship_Contender\t\n" "@you\tRLCS_2026_Major_1_Contender\tRLCS 2027 Boston Major Contender\r\n"
            "nuqqet\tRLCS_2026_Contender\tRLCS 2027 Contender\n" "a\tRLCS_2025_Challenger\t\n" "b\tRLCS_2025_Challenger\tRLCS 2027 Challenger\n" "c\tSomething\tOwn words\n" "broken line\n");
        auto wanted = titles::readWanted(file);
        CHECK(wanted.size() == 2, "two titles to change: not the real ones, not one someone else has for real (got %zu)", wanted.size());
        PretendGame game;
        std::string why;
        auto place = titles::locate(titles::Memory(), reinterpret_cast<titles::Address>(game.image.data()), &why);
        CHECK(place && place->list == game.list, "finds the full title list (%s)", why.c_str());
        if (place) {
            const auto before = game.rows;
            titles::Words words;
            CHECK(words.apply(*place, wanted) == 2, "both changed");
            CHECK(game.words(10) == L"RLCS 2027 Contender" && game.words(11) == L"RLCS 2027 Boston Major Contender", "with the career's words");
            CHECK(game.words(12) == L"RLCS 2025 Challenger" && game.words(13) == L"Some title", "the others untouched");
            CHECK(words.apply(*place, wanted) == 2 && game.words(10) == L"RLCS 2027 Contender", "a second time is the same");
            words.restore(*place);
            CHECK(!words.any() && game.rows == before && game.words(10) == L"RLCS 2026 Contender" && game.words(11) == L"RLCS 2026 Boston Major Contender", "and back, to the byte");
            CHECK(words.apply(*place, {{"RLCS_2026_Contender", L"RLCS 2027 Contender of the World"}}) == 0 && game.rows == before, "words that do not fit: left alone");
            CHECK(words.apply(*place, {{"RLCS_2026_Major_1_Contender", L"RLCS 2028 Contender"}}) == 1 && game.words(11) == L"RLCS 2028 Contender", "shorter words fit");
            words.restore(*place);
            CHECK(game.rows == before && game.words(11) == L"RLCS 2026 Boston Major Contender", "and back again");
            words.apply(*place, wanted);
            game.text(game.row(10) + 8, L"New from the game", 30);
            words.restore(*place);
            CHECK(game.words(10) == L"New from the game" && game.words(11) == L"RLCS 2026 Boston Major Contender", "a title the game replaced meanwhile is the game's");
            PretendGame::set(game.list + 0x50, titles::Address(0));
            CHECK(words.apply(*place, wanted) == 0, "a list that is gone: hands off");
        }
        std::vector<unsigned char> empty(0x200000);
        CHECK(!titles::locate(titles::Memory(), reinterpret_cast<titles::Address>(empty.data()), &why), "no game there: nothing found");
    }
    {
        auto uses = [](const char* menu, const char* match) { std::istringstream a(menu), b(match); return chat::inUse(a, b); };
        const std::string none(16, '\n');
        const std::string off = "tok 1 1 99\n\t\n\t\r\n\t\n", on = "tok 1 1 99\n\t\n0\tgot\tI got it!\n\t\n", disabled = "tok 0 1 99\n0\tgot\tI got it!\n";
        CHECK(uses(on.c_str(), "tok-1-1 99 5 1 5 0 0\n"), "a 3v3 with a category ticked: the D-pad is the quick chat's");
        CHECK(!uses(off.c_str(), "tok-1-1 99 5 1 5 0 0\n"), "no category ticked: the D-pad does the Hub's team talk");
        CHECK(!uses(disabled.c_str(), "tok-1-1 99 5 1 5 0 0\n"), "quick chat off");
        CHECK(!uses(on.c_str(), "tok-1-1 99 3 1 5 0 0\n"), "a 2v2");
        CHECK(!uses("", "") && !uses(on.c_str(), "") && !uses("", "tok-1-1 99 5 1 5 0 0\n") && !uses(none.c_str(), "tok-1-1 99 5\n"), "files that are not there");
    }
    {
        using Did = quick::Pad::Did;
        const std::string rows = "got\tI got it!\ngo\tGo for it!\ncenter\tGo center!\nleave\tLeave it!\ngot\tI got it!\ngo\tGo for it!\nhold\tStay back!\nfollow\tCheat up!\n"
                                 "\t\n\t\n\t\n\t\nrotate\tRotate back?\nreceive\tCenter?\npass\tPass?\ndefend\tDefend?\n";
        auto menuOf = [&](const std::string& head, quick::Ms at) { std::istringstream in(head + "\n" + rows); return quick::readMenu(in, at); };
        const auto menu = menuOf("tok 1 1 5000", 1000);
        CHECK(menu.any() && menu.calls && menu.lines[3].words == "Leave it!" && menu.lines[15].id == "defend", "the menu is read");
        CHECK(menu.group(0) && menu.group(1) && !menu.group(2) && menu.group(3), "a group that is off");
        CHECK(!menuOf("tok 1 1 5000", 6000).any() && !menuOf("tok 0 1 5000", 1000).any(), "an old menu, or one that is switched off");
        auto matchOf = [](const std::string& text, quick::Ms at) { std::istringstream in(text); return quick::readMatch(in, at); };
        const auto match = matchOf("tok-12-0 9000 5 1 5 0 0\nNuqqet\nTox \tx\nMech\r\nNico\nsnipjz.\n\n", 1000);
        CHECK(match.mine(menu) && match.others[1] == "tox" && match.others[2] == "mech", "the match is read");
        CHECK(!matchOf("tok-12-0 9000 6 1 5 0 0\na\nb\nc\nd\ne\nf\n", 1000).mine(menu), "a match you watch");
        CHECK(!matchOf("tok-12-0 9000 5 1 5 0 0\na\nb\nc\nd\n", 1000).mine(menu) && !matchOf("tok-12-0 9000 5 1 5 0 0\na\na\nc\nd\ne\n", 1000).mine(menu), "a name short, or twice the same");
        CHECK(!matchOf("other-12-0 9000 5 1 5 0 0\na\nb\nc\nd\ne\n", 1000).mine(menu) && !matchOf("tok-12-0 900 5\na\nb\nc\nd\ne\n", 1000).mine(menu), "another start of the Hub, or an old match");
        quick::Pad pad;
        auto p = pad.press(0, menu, true, 10000);
        CHECK(p.did == Did::opened && p.group == 0 && pad.open(10001), "up opens the orders");
        CHECK(pad.press(0, menu, true, 10100).did == Did::nothing && pad.open(10101), "the same press again (a bounce) does nothing");
        p = pad.press(1, menu, true, 10300);
        CHECK(p.did == Did::sent && p.line.id == "go" && !pad.open(10301), "left picks the second line");
        CHECK(quick::order("tok-12-0", p, 10300) == "tok-12-0 14800 0 go\n", "what the bots get");
        CHECK(pad.press(2, menu, true, 10600).did == Did::opened && pad.press(3, menu, true, 10900).did == Did::nothing, "two orders right after each other: the second one waits");
        CHECK(pad.press(1, menu, true, 12000).did == Did::passed && !pad.open(12001), "a group that is off leaves the button alone");
        CHECK(pad.press(3, menu, true, 12500).did == Did::nothing, "no kick-off lines after the first touch");
        CHECK(pad.press(3, menu, false, 13000).did == Did::opened && pad.press(2, menu, true, 13300).did == Did::nothing, "and none when the ball is hit while you choose");
        CHECK(pad.press(0, menu, false, 14000).did == Did::opened && !pad.open(17000) && pad.press(0, menu, false, 17000).did == Did::opened, "the menu closes by itself");
        auto callOf = [](const std::string& text) { std::istringstream in(text); return quick::readCall(in, "tok-12-0", 5000); };
        CHECK(callOf("tok-12-0 4000\nNuqqet\nI got it!\n") && callOf("tok-12-0 4000\nNuqqet\nI got it!\n")->words == "I got it!", "a team-mate talks");
        CHECK(!callOf("tok-11-0 4000\nNuqqet\nI got it!\n") && !callOf("tok-12-0 1000\nNuqqet\nI got it!\n") && !callOf(""), "another match, too old, or nothing");
    }
    std::printf(failures ? "FAILED: %d\n" : "OK plugin test\n", failures);
    return failures ? 1 : 0;
}

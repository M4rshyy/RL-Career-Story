// The titles under the names on the scoreboard, without the flicker.
// A title your career gives out ("RLCS 2027 Contender") does not exist in the game, so the Hub's plugin puts the
// nearest real one on the row ("RLCS 2026 Contender") and writes its own words over it. The game refreshes the rows
// three or four times a second, and each time the real title showed for a moment. Here the game's own copy of that
// title gets the Hub's words for as long as the match lasts, so both write the same thing.
// Only letters inside text the game already holds are changed, nothing is made, moved or freed, and they are put back.
// The layout is the one the Hub's and the Overhaul's plugins use too. Anything that looks different: hands off.
// It works through a process handle, so it can be tested outside the game (titles-test.cpp).
#pragma once
#include <Windows.h>
#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <istream>
#include <map>
#include <optional>
#include <string>
#include <unordered_map>
#include <vector>

namespace titles {
using Address = std::uintptr_t;
struct Array { Address data; int count, capacity; };
struct Name { int index, number; };
constexpr int kEntry = 88;       // one title: name +0, text +8
constexpr int kTextAt = 8;
struct Wanted { std::string id; std::wstring text; };

// The Hub's titles.txt: "<player>\t<title>\t<words>", no words for a title that shows as it is.
// A title that someone else in the match has as it is, or with other words, is left alone.
inline std::vector<Wanted> readWanted(std::istream& in) {
    std::map<std::string, std::string> words;
    std::map<std::string, bool> clash;
    std::string line;
    while (std::getline(in, line)) {
        while (!line.empty() && (line.back() == '\r' || line.back() == '\n')) line.pop_back();
        if (line.empty() || line.starts_with("//")) continue;
        auto a = line.find('\t');
        auto b = a == std::string::npos ? a : line.find('\t', a + 1);
        if (b == std::string::npos) continue;
        std::string id = line.substr(a + 1, b - a - 1), text = line.substr(b + 1);
        if (id.empty()) continue;
        auto [at, first] = words.try_emplace(id, text);
        if (!first && at->second != text) clash[id] = true;
    }
    std::vector<Wanted> out;
    for (auto& [id, text] : words) {
        if (text.empty() || text.size() > 100 || clash.count(id) || !id.starts_with("RLCS_")) continue;
        int n = MultiByteToWideChar(CP_UTF8, 0, text.data(), int(text.size()), nullptr, 0);
        std::wstring wide(n > 0 ? n : 0, L'\0');
        if (n > 0) MultiByteToWideChar(CP_UTF8, 0, text.data(), int(text.size()), wide.data(), n);
        if (!wide.empty()) out.push_back({id, wide});
    }
    return out;
}

struct Place { Address names = 0, list = 0; int offset = 0; };  // the game's names, its title list, where in it the titles are

class Memory {
    HANDLE process_;
public:
    explicit Memory(HANDLE process = GetCurrentProcess()) : process_(process) {}
    bool bytes(Address from, void* to, std::size_t size) const {
        SIZE_T n = 0;
        return from >= 0x10000 && ReadProcessMemory(process_, reinterpret_cast<const void*>(from), to, size, &n) && n == size;
    }
    bool write(Address to, const void* from, std::size_t size) const {
        SIZE_T n = 0;
        return to >= 0x10000 && WriteProcessMemory(process_, reinterpret_cast<void*>(to), from, size, &n) && n == size;
    }
    template <class T> std::optional<T> read(Address from) const {
        T v{};
        if (!bytes(from, &v, sizeof v)) return {};
        return v;
    }
    std::optional<Array> array(Address at, int most) const {
        auto a = read<Array>(at);
        if (!a || a->count < 0 || a->count > most || a->capacity < a->count || (a->count && !a->data)) return {};
        return a;
    }
    std::string name(Address names, int index) const {
        auto table = array(names, 10000000);
        if (!table || index < 0 || index >= table->count) return {};
        Address entry = read<Address>(table->data + 8ull * index).value_or(0);
        wchar_t text[96]{};
        if (!entry || read<int>(entry + 8) != index) return {};
        if (!bytes(entry + 0x18, text, sizeof text - sizeof *text))
            for (int i = 0; i < 95; i++) { auto c = read<wchar_t>(entry + 0x18 + 2ull * i); if (!c || !*c) break; text[i] = *c; }
        std::string out;
        for (const wchar_t* c = text; *c; c++) { if (*c > 126 || *c < 32) return {}; out += char(*c); }
        return out;
    }
    std::string objectName(Address names, Address object) const {
        auto n = object ? read<Name>(object + 0x48) : std::nullopt;
        return n ? name(names, n->index) : std::string();
    }
    std::optional<std::wstring> text(Address at) const {
        auto a = array(at, 512);
        if (!a || a->count < 2) return {};
        std::wstring s(a->count, L'\0');
        if (!bytes(a->data, s.data(), s.size() * sizeof(wchar_t)) || s.back() != L'\0') return {};
        s.pop_back();
        if (s.find(L'\0') != std::wstring::npos) return {};
        return s;
    }
};

// Where things are. Slow (a quarter of a second): not on the game's own thread. Only reads.
inline std::optional<Place> locate(const Memory& memory, Address module, std::string* why = nullptr) {
    auto no = [&](const char* text) { if (why) *why = text; return std::optional<Place>(); };
    auto dos = memory.read<IMAGE_DOS_HEADER>(module);
    if (!dos || dos->e_magic != IMAGE_DOS_SIGNATURE) return no("no program header");
    auto head = memory.read<IMAGE_NT_HEADERS64>(module + dos->e_lfanew);
    if (!head || head->Signature != IMAGE_NT_SIGNATURE) return no("no program header");
    // The game adds a name to its table: movsxd rcx,[r14+8] / mov rax,[table] / mov [rax+rcx*8],r14 / jmp
    static constexpr int kCode[] = {0x49, 0x63, 0x4E, 0x08, 0x48, 0x8B, 0x05, -1, -1, -1, -1, 0x4C, 0x89, 0x34, 0xC8, 0xEB, 0x08};
    constexpr int kSize = int(std::size(kCode));
    const std::size_t size = head->OptionalHeader.SizeOfImage, step = 1 << 20;
    Place place;
    std::vector<unsigned char> part(step + kSize);
    for (std::size_t from = 0; from < size && !place.names; from += step) {
        const std::size_t want = std::min(part.size(), size - from);
        if (!memory.bytes(module + from, part.data(), want))
            for (std::size_t page = 0; page < want; page += 4096)
                if (!memory.bytes(module + from + page, part.data() + page, std::min<std::size_t>(4096, want - page)))
                    std::fill_n(part.begin() + page, std::min<std::size_t>(4096, want - page), static_cast<unsigned char>(0));
        for (std::size_t i = 0; i + kSize <= want; i++) {
            if (part[i] != kCode[0] || part[i + 1] != kCode[1]) continue;
            int k = 2;
            while (k < kSize && (kCode[k] < 0 || part[i + k] == kCode[k])) k++;
            if (k < kSize) continue;
            int relative;
            std::memcpy(&relative, &part[i + 7], 4);
            place.names = module + from + i + 11 + relative;
            break;
        }
    }
    if (!place.names) return no("the name table was not found");
    if (memory.name(place.names, 0) != "None") return no("the name table does not read right");
    auto objects = memory.array(place.names + 0x48, 5000000);
    if (!objects || objects->count < 10000) return no("the object table was not found");
    std::vector<Address> all(objects->count);
    for (std::size_t i = 0; i < all.size(); i += 4096)
        memory.bytes(objects->data + 8ull * i, all.data() + i, 8 * std::min<std::size_t>(4096, all.size() - i));
    std::unordered_map<Address, bool> classes;
    int most = 100;
    for (Address object : all) {
        if (!object) continue;
        Address type = memory.read<Address>(object + 0x50).value_or(0);
        if (!type) continue;
        auto [at, first] = classes.try_emplace(type, false);
        if (first) at->second = memory.objectName(place.names, type) == "TitleConfig_X";
        if (!at->second || memory.objectName(place.names, object).starts_with("Default__")) continue;
        // Its "Titles" field: where it is, and that one title is the size we know.
        Address field = memory.read<Address>(type + 0x88).value_or(0);
        for (int i = 0; field && i < 256 && memory.objectName(place.names, field) != "Titles"; i++) field = memory.read<Address>(field + 0x60).value_or(0);
        if (!field) continue;
        const int offset = memory.read<int>(field + 0x98).value_or(-1);
        const Address inner = memory.read<Address>(field + 0xC8).value_or(0);
        if (offset < 0x60 || offset > 4096 || memory.read<int>(inner + 0x74) != kEntry) continue;
        auto list = memory.array(object + offset, 20000);
        if (list && list->count > most) { most = list->count; place.list = object; place.offset = offset; }  // the one with all the titles
    }
    if (!place.list) return no("the title list is not there");
    return place;
}

class Words {
    struct Changed { std::string id; std::wstring before, after; };
    std::vector<Changed> changed_;
    Memory memory_;

    std::vector<std::pair<int, Address>> rows(const Place& place) const {
        std::vector<std::pair<int, Address>> out;
        if (memory_.objectName(place.names, memory_.read<Address>(place.list + 0x50).value_or(0)) != "TitleConfig_X") return out;
        auto list = memory_.array(place.list + place.offset, 20000);
        if (!list || !list->count) return out;
        std::vector<unsigned char> all(std::size_t(list->count) * kEntry);
        if (!memory_.bytes(list->data, all.data(), all.size())) return out;
        for (int i = 0; i < list->count; i++) {
            int index;
            std::memcpy(&index, all.data() + std::size_t(i) * kEntry, 4);
            out.push_back({index, list->data + Address(i) * kEntry});
        }
        return out;
    }
    bool put(Address row, const std::wstring& text) const {
        auto now = memory_.array(row + kTextAt, 512);
        const int count = int(text.size()) + 1;
        if (!now || count > now->capacity) return false;
        return memory_.write(now->data, text.c_str(), count * sizeof(wchar_t)) &&
               memory_.write(row + kTextAt + offsetof(Array, count), &count, sizeof count);
    }
    std::map<std::string, Address> find(const Place& place, const std::vector<std::string>& ids) const {
        std::map<std::string, Address> out;
        std::unordered_map<int, std::string> seen;
        for (auto& [index, row] : rows(place)) {
            auto [at, first] = seen.try_emplace(index);
            if (first) at->second = memory_.name(place.names, index);
            for (auto& id : ids) if (at->second == id) out.try_emplace(id, row);
        }
        return out;
    }
public:
    explicit Words(Memory memory = Memory()) : memory_(memory) {}
    bool any() const { return !changed_.empty(); }

    // Gives the game's titles these words. Returns how many now have them; the others stay as they were.
    int apply(const Place& place, const std::vector<Wanted>& wanted) {
        restore(place);
        std::vector<std::string> ids;
        for (auto& w : wanted) ids.push_back(w.id);
        if (ids.empty()) return 0;
        auto found = find(place, ids);
        int n = 0;
        for (auto& w : wanted) {
            auto at = found.find(w.id);
            if (at == found.end()) continue;
            auto before = memory_.text(at->second + kTextAt);
            if (!before || !before->starts_with(L"RLCS")) continue;
            if (*before == w.text) { n++; continue; }
            if (!put(at->second, w.text)) continue;
            changed_.push_back({w.id, *before, w.text});
            n++;
        }
        return n;
    }
    // Puts the game's own words back, where ours still are.
    void restore(const Place& place) {
        if (changed_.empty()) return;
        std::vector<std::string> ids;
        for (auto& c : changed_) ids.push_back(c.id);
        auto found = find(place, ids);
        for (auto& c : changed_) {
            auto at = found.find(c.id);
            if (at != found.end() && memory_.text(at->second + kTextAt) == c.after) put(at->second, c.before);
        }
        changed_.clear();
    }
};
}  // namespace titles

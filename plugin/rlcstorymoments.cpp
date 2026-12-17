// RL Career Story: in-game moments + career name. Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// The team quick chat (stepQuick and drawQuick below, quickchat.h) is adapted from RLCareer Overhaul 0.10.57,
// Copyright (c) 2026 Ettyg99, MIT License: licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt
// A BakkesMod plugin that, during offline matches only:
//   * records match moments (goals and how they were scored, conceded goals and whose fault, saves, demos)
//     to <bakkesmod data>/rlcstory/moments.jsonl so the Hub add-on can react on social media;
//   * renames the local player to the career player's name written by the Hub add-on
//     (<bakkesmod data>/rlcstory/career-name.txt), so you play as your career player;
//   * in Career Story ranked matches only (<bakkesmod data>/rlcstory/ranked-now.txt, written by the Hub add-on while one
//     is on), makes the other team forfeit a blowout: at the kickoff after a goal that puts you far enough ahead,
//     a banner shows and the clock goes to 0:00, so the game ends with your lead and the Hub records it as usual.
//   * gives the controller D-pad the Hub's career buttons again (tactics up/down, team talk and kickoff calls - the
//     same commands as keyboard keys 1-4). The quick chat holds the D-pad's binds, and the Overhaul's
//     puts them back several times a second, so rather than fight over the binds this reads the pad itself -
//     the game's own key state (any controller the game sees, Steam Input's included), and XInput as well - and runs
//     the Hub's command once per press. Off with rlcstory_dpad_tactics 0.
//     In a 3v3 with the team quick chat switched on (at least one of its groups ticked) the D-pad is left to that.
//   * shows the team quick chat's menu and what your team-mates say, when RLCareer Overhaul's plugin is not there to do it.
//     Off with rlcstory_quick_chat 0.
//   * keeps your career's titles ("RLCS 2027 Contender") from flickering on the scoreboard (titles.h): during an offline
//     match the game's own copy of the title the Hub borrowed says the same words, and gets its own back afterwards.
//     Off with rlcstory_titles 0.
//   * draws your own photo (the Hub's photos/<name>.png) on the scoreboard's picture spot and in the goal replay's
//     SCORED BY box. The Hub's plugin (rlcareermode) draws those only for bots, so your row stayed empty. The layout
//     is the Hub plugin's own (its default offsets, the same nudge/size cvars), so your photo lines up with theirs.
//     Off with rlcstory_photo 0. rlcstory_photo_test 1 keeps the scoreboard photo up to check where it sits.
#include <Windows.h>
#include <algorithm>
#include <atomic>
#include <cctype>
#include <chrono>
#include <cmath>
#include <deque>
#include <filesystem>
#include <fstream>
#include <map>
#include <mutex>
#include <set>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include "bakkesmod/plugin/bakkesmodplugin.h"
#include "bakkesmod/wrappers/ImageWrapper.h"
#include <Xinput.h>
#include "chat.h"
#include "quickchat.h"
#include "titles.h"

namespace {
constexpr auto kTicker = "Function TAGame.GFxHUD_TA.HandleStatTickerMessage";
constexpr auto kStatEvent = "Function TAGame.GFxHUD_TA.HandleStatEvent";
constexpr auto kHitBall = "Function TAGame.Car_TA.OnHitBall";
constexpr auto kVehicleInput = "Function TAGame.Car_TA.SetVehicleInput";
constexpr auto kStartRound = "Function GameEvent_Soccar_TA.Active.StartRound";
constexpr auto kMatchEnded = "Function TAGame.GameEvent_Soccar_TA.EventMatchEnded";
constexpr auto kDestroyed = "Function TAGame.GameEvent_Soccar_TA.Destroyed";
constexpr auto kCountdown = "Function GameEvent_Soccar_TA.Countdown.BeginState";
constexpr auto kOpenBoard = "Function TAGame.GFxData_GameEvent_TA.OnOpenScoreboard";
constexpr auto kCloseBoard = "Function TAGame.GFxData_GameEvent_TA.OnCloseScoreboard";
constexpr auto kGriDestroyed = "Function TAGame.GRI_TA.Destroyed";
constexpr auto kReplayBegin = "Function ReplayDirector_TA.Playing.BeginState";
constexpr auto kReplayEnd = "Function ReplayDirector_TA.Playing.EndState";
// The Hub plugin's scoreboard layout (rlcareermode.dll, its defaults when there is no scoreboard_offsets.txt),
// in 1080p scoreboard units.
constexpr float kBoardLeft = 537, kBlueBottom = 67, kOrangeTop = 43, kRowStep = 57, kBoardHeight = 548,
                kBoardWidth = 1033, kImbalance = 32, kOffCentre = 32, kInsetX = 7.4f, kInsetY = -2, kPhotoSize = 52;
double clamp01(double v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// Ranked mercy rule (five-minute games, regulation only). lead: your goals minus theirs; secondsLeft: on the clock.
//   5 or more ahead: at any time.   4 ahead: 2:30 or less left.   3 ahead: 1:00 or less left.
bool shouldForfeit(int lead, int secondsLeft, bool overtime) {
    if (overtime || lead < 3) return false;
    if (lead >= 5) return true;
    if (lead >= 4) return secondsLeft <= 150;
    return secondsLeft <= 60;
}
std::string lower(std::string s) {
    for (auto& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

struct TickerParams { uintptr_t Receiver; uintptr_t Victim; uintptr_t StatEvent; };
struct StatEventParams { uintptr_t PRI; uintptr_t StatEvent; };

double now() {
    using namespace std::chrono;
    return duration<double>(steady_clock::now().time_since_epoch()).count();
}
long long epochMs() {
    using namespace std::chrono;
    return duration_cast<milliseconds>(system_clock::now().time_since_epoch()).count();
}
std::string jsonString(const std::string& in) {
    std::string out = "\"";
    for (unsigned char c : in) {
        if (c == '"' || c == '\\') { out += '\\'; out += static_cast<char>(c); }
        else if (c < 0x20) { char buf[8]; snprintf(buf, sizeof buf, "\\u%04x", c); out += buf; }
        else out += static_cast<char>(c);
    }
    return out + "\"";
}
std::string trim(std::string s) {
    while (!s.empty() && (s.back() == '\r' || s.back() == '\n' || s.back() == ' ')) s.pop_back();
    size_t i = 0;
    while (i < s.size() && s[i] == ' ') i++;
    if (s.size() >= 3 && (unsigned char)s[0] == 0xEF && (unsigned char)s[1] == 0xBB && (unsigned char)s[2] == 0xBF) i = 3;
    return s.substr(i);
}

struct Touch { double t; bool local; int team; std::string name; bool air; };
struct PendingGoal {
    double t{};
    std::string scorer;
    int team{-1};
    bool local{};
    std::set<std::string> stats;
    std::vector<std::string> tags;
    int clock{};
    bool overtime{};
};
}  // namespace

class RlcStoryMoments final : public BakkesMod::Plugin::BakkesModPlugin {
public:
    void onLoad() override {
        folder_ = gameWrapper->GetDataFolder() / "rlcstory";
        std::error_code ec;
        std::filesystem::create_directories(folder_, ec);
        enabled_ = std::make_shared<bool>(true);
        rename_ = std::make_shared<bool>(true);
        forfeit_ = std::make_shared<bool>(true);
        forfeitTest_ = std::make_shared<bool>(false);
        dpad_ = std::make_shared<bool>(true);
        photoOn_ = std::make_shared<bool>(true);
        photoTest_ = std::make_shared<bool>(false);
        cvarManager->registerCvar("rlcstory_photo", "1", "Your photo on the scoreboard and in the goal replay", true, true, 0, true, 1)
            .bindTo(photoOn_);
        cvarManager->registerCvar("rlcstory_photo_test", "0", "Keep your scoreboard photo up (to check where it sits)", true, true, 0, true, 1, false)
            .bindTo(photoTest_);
        gameWrapper->HookEvent(kOpenBoard, [this](std::string) { if (!boardOpen_) boardOpens_++; boardOpen_ = true; });
        gameWrapper->HookEvent(kCloseBoard, [this](std::string) { if (boardOpen_) boardClosedT_ = now(); boardOpen_ = false; });
        gameWrapper->HookEvent(kGriDestroyed, [this](std::string) { boardOpens_ = 0; boardOpen_ = false; replayOn_ = false; replayEndT_ = -100; });
        gameWrapper->HookEvent(kReplayBegin, [this](std::string) { replayBegin(); });
        gameWrapper->HookEvent(kReplayEnd, [this](std::string) { replayEnd(); });
        // One drawable for everything: only the first one this plugin registered was being called.
        gameWrapper->RegisterDrawable([this](CanvasWrapper canvas) {
            keepDpad();
            keepGarage();
            drawPhotos(canvas);
            drawForfeit(canvas);
            stepTitles();
            stepQuick(canvas);
        });
        garageOn_ = std::make_shared<bool>(true);
        cvarManager->registerCvar("rlcstory_garage", "1", "Put on the garage preset you picked in the Hub", true, true, 0, true, 1)
            .bindTo(garageOn_);
        titlesOn_ = std::make_shared<bool>(true);
        cvarManager->registerCvar("rlcstory_titles", "1", "Career titles on the scoreboard without the flicker", true, true, 0, true, 1)
            .bindTo(titlesOn_);
        titleThread_ = std::thread([this] { runTitles(); });
        quickOn_ = std::make_shared<bool>(true);
        cvarManager->registerCvar("rlcstory_quick_chat", "1", "The team quick chat's menu on the D-pad", true, true, 0, true, 1)
            .bindTo(quickOn_);
        cvarManager->registerNotifier(kQuickBind, [this](std::vector<std::string> args) {
            if (args.size() == 2 && args[1].size() == 1 && args[1][0] >= '0' && args[1][0] <= '3') quickPress(args[1][0] - '0');
        }, "Team quick chat on the D-pad", PERMISSION_ALL);
        dropQuickBinds();
        quickThread_ = std::thread([this] { runQuick(); });
        cvarManager->registerCvar("rlcstory_moments", "1", "Record match moments for RL Career Story", true, true, 0, true, 1)
            .bindTo(enabled_);
        cvarManager->registerCvar("rlcstory_career_name", "1", "Use your career player name in offline matches", true, true, 0, true, 1)
            .bindTo(rename_);
        cvarManager->registerCvar("rlcstory_forfeit", "1", "In Career Story ranked matches, the other team forfeits a blowout", true, true, 0, true, 1)
            .bindTo(forfeit_);
        // Testing only: any offline match, either team, as soon as one leads at a kickoff.
        cvarManager->registerCvar("rlcstory_forfeit_test", "0", "Test the ranked forfeit in any offline match", true, true, 0, true, 1, false)
            .bindTo(forfeitTest_);
        cvarManager->registerCvar("rlcstory_dpad_tactics", "1", "The controller D-pad runs the Hub's tactics and kickoff calls", true, true, 0, true, 1)
            .bindTo(dpad_);
        gameWrapper->HookEventPost(kCountdown, [this](std::string) { onCountdown(); });
        cvarManager->registerNotifier("rlcstory_forfeit_banner", [this](std::vector<std::string> args) {
            forfeitTeam_ = args.size() > 1 && args[1] == "blue" ? 0 : 1;
            bannerUntil_ = now() + 7.0;
        }, "Show the forfeit banner (testing)", PERMISSION_ALL);

        gameWrapper->HookEventPost(kStartRound, [this](std::string) { onRound(); });
        gameWrapper->HookEventPost(kMatchEnded, [this](std::string) { endMatch("ended"); });
        gameWrapper->HookEvent(kDestroyed, [this](std::string) { endMatch("left"); });
        gameWrapper->HookEventWithCallerPost<CarWrapper>(kHitBall, [this](CarWrapper car, void*, std::string) { onHit(car); });
        gameWrapper->HookEventWithCaller<CarWrapper>(kVehicleInput, [this](CarWrapper car, void*, std::string) { onTick(car); });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(kTicker, [this](ActorWrapper, void* params, std::string) {
            if (!params) return;
            auto* p = static_cast<TickerParams*>(params);
            noteGoal(p->Receiver, p->StatEvent);
            onTicker(p->Receiver, p->Victim, p->StatEvent);
        });
        gameWrapper->HookEventWithCallerPost<ActorWrapper>(kStatEvent, [this](ActorWrapper, void* params, std::string) {
            if (!params) return;
            auto* p = static_cast<StatEventParams*>(params);
            onStat(p->PRI, p->StatEvent);
        });
    }

    void onUnload() override { *alive_ = false; quickBinds(false); stopQuick(); restoreTitles(); stopTitles(); }
    ~RlcStoryMoments() { stopQuick(); stopTitles(); }

private:
    std::filesystem::path folder_;
    std::shared_ptr<bool> enabled_, rename_, forfeit_, forfeitTest_, dpad_;
    double dpadT_ = -100;
    // Your photo.
    std::shared_ptr<bool> photoOn_, photoTest_;
    std::shared_ptr<bool> alive_ = std::make_shared<bool>(true); // false once unloaded: late timers do nothing
    std::shared_ptr<ImageWrapper> photo_;
    std::filesystem::path photoPath_;
    std::filesystem::file_time_type photoTime_{};
    double photoCheckT_ = -100, photoLoadT_ = -100;
    bool boardOpen_ = false;
    int boardOpens_ = 0;
    double boardClosedT_ = -100;
    double myGoalT_ = -100;
    bool replayOn_ = false;
    double replayStartT_ = -100, replayEndT_ = -100, replayEndAlpha_ = 0, replayEndSlide_ = 0;

    // Your garage. garage.json: the names of your presets and which one is on. garage-pick.txt: the one you picked in the
    // Hub ("<number> <name>"); it is put on once and the file is emptied, so a change you make in the garage stays.
    // Nothing in a preset is ever changed.
    std::shared_ptr<bool> garageOn_;
    double garageT_ = -100;
    std::string garageWritten_;
    int garageFails_ = 0;
    void keepGarage() {
        double t = now();
        if (t - garageT_ < 2.0) return;
        garageT_ = t;
        if (!*garageOn_ || garageFails_ > 5 || gameWrapper->IsInOnlineGame()) return;
        try {
            LoadoutSaveWrapper save = gameWrapper->GetUserLoadoutSave();
            if (save.IsNull()) return; // not signed in yet
            auto presets = save.GetPresets();
            int n = presets.Count();
            if (n <= 0 || n > 400) return;
            std::vector<std::string> names;
            for (int i = 0; i < n; i++) {
                LoadoutSetWrapper p = presets.Get(i);
                names.push_back(p.IsNull() ? std::string() : p.GetName());
            }
            auto file = folder_ / "garage-pick.txt";
            std::error_code ec;
            if (std::filesystem::is_regular_file(file, ec) && std::filesystem::file_size(file, ec) > 1) {
                std::string line;
                { std::ifstream in(file, std::ios::binary); std::getline(in, line); }
                { std::ofstream out(file, std::ios::binary | std::ios::trunc); }
                line = trim(line);
                size_t cut = line.find(' ');
                if (cut == std::string::npos) cut = line.size(); // a preset without a name
                if (cut > 0 && cut < 5 && std::isdigit(static_cast<unsigned char>(line[0]))) {
                    int at = std::atoi(line.substr(0, cut).c_str());
                    std::string name = cut < line.size() ? trim(line.substr(cut + 1)) : std::string();
                    if (at < 0 || at >= n || trim(names[at]) != name) { // the garage was sorted since
                        at = -1;
                        for (int i = 0; i < n; i++) if (trim(names[i]) == name) { at = i; break; }
                    }
                    if (at >= 0) {
                        LoadoutSetWrapper p = presets.Get(at);
                        if (!p.IsNull()) {
                            save.EquipPreset(p);
                            cvarManager->log("RL Career Story: your car is now the preset \"" + name + "\"");
                        }
                    } else cvarManager->log("RL Career Story: there is no preset called \"" + name + "\" any more");
                }
            }
            LoadoutSetWrapper on = save.GetEquippedLoadout();
            int at = on.IsNull() ? -1 : save.GetIndex(on);
            std::ostringstream s;
            s << "{\"v\":1,\"on\":" << at << ",\"presets\":[";
            for (int i = 0; i < n; i++) s << (i ? "," : "") << jsonString(trim(names[i]));
            s << "]}";
            if (s.str() != garageWritten_) {
                std::ofstream out(folder_ / "garage.json", std::ios::binary | std::ios::trunc);
                if (out) { out << s.str(); garageWritten_ = s.str(); }
            }
            garageFails_ = 0;
        } catch (...) { garageFails_++; }
    }

    static std::string photoKey(const std::string& name) {
        std::string k;
        for (unsigned char c : name) if (std::isalnum(c)) k += static_cast<char>(std::tolower(c));
        return k;
    }
    float hubFloat(const char* name, float fallback) {
        CVarWrapper cv = cvarManager->getCvar(name);
        return cv.IsNull() ? fallback : cv.getFloatValue();
    }
    bool hubBool(const char* name) {
        CVarWrapper cv = cvarManager->getCvar(name);
        return cv.IsNull() || cv.getBoolValue();
    }
    // You, as a player on the pitch in an offline match (not spectating, not a bot).
    PriWrapper localPlayer() {
        if (!offlineMatch()) return PriWrapper(0);
        PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
        if (pc.IsNull()) return PriWrapper(0);
        PriWrapper pri = pc.GetPRI();
        if (pri.IsNull() || pri.IsSpectator() || pri.GetTeamNum() > 1 || pri.GetbBot()) return PriWrapper(0);
        return pri;
    }
    // photos/<your name>.png from the Hub, loaded for the canvas (on the render thread) and reloaded when it changes.
    ImageWrapper* photo(PriWrapper& me) {
        double t = now();
        if (t - photoCheckT_ > 3.0) {
            photoCheckT_ = t;
            auto dir = gameWrapper->GetDataFolder() / "rlcareermode" / "photos";
            readCareerName();
            std::filesystem::path found;
            for (const std::string& n : {me.GetPlayerName().ToString(), careerName_}) {
                std::string k = photoKey(n);
                if (k.empty()) continue;
                std::error_code ec;
                if (std::filesystem::is_regular_file(dir / (k + ".png"), ec)) { found = dir / (k + ".png"); break; }
            }
            if (found.empty()) { photo_.reset(); photoPath_.clear(); return nullptr; }
            std::error_code ec;
            auto when = std::filesystem::last_write_time(found, ec);
            if (!photo_ || found != photoPath_ || when != photoTime_) {
                photo_ = std::make_shared<ImageWrapper>(found, false, false);
                photoPath_ = found;
                photoTime_ = when;
            }
        }
        if (!photo_) return nullptr;
        if (!photo_->IsLoadedForCanvas()) {
            if (t - photoLoadT_ < 3.0) return nullptr; // a picture that will not load is tried again every 3 s
            photoLoadT_ = t;
            if (!photo_->LoadForCanvas()) return nullptr;
        }
        return photo_->GetSizeF().X > 0 ? photo_.get() : nullptr;
    }
    // 1080p units -> pixels, as the Hub plugin scales the scoreboard: by the screen's height on a wide screen,
    // by its width otherwise. "unit" also carries the game's display and interface scale.
    struct Scale { float w, h, base, unit; };
    Scale scaleFor(CanvasWrapper& canvas) {
        Vector2 size = canvas.GetSize();
        Scale s{float(size.X), float(size.Y), 0, 0};
        if (size.X <= 0 || size.Y <= 0) return s;
        s.base = s.w / s.h > 1.5f ? s.h * 0.507f / kBoardHeight : s.w * 0.615f / kBoardWidth;
        s.unit = s.base * gameWrapper->GetDisplayScale() * gameWrapper->GetInterfaceScale();
        return s;
    }

    void drawPhotos(CanvasWrapper canvas) {
        if (!photoOn_ || !*photoOn_) return;
        drawBoardPhoto(canvas);
        drawReplayPhoto(canvas);
    }

    void drawBoardPhoto(CanvasWrapper& canvas) {
        double fade = (boardOpen_ || *photoTest_) ? 1.0 : clamp01(1.0 - (now() - boardClosedT_) / 0.18);
        if (fade <= 0 || !hubBool("rlcareer_photos")) return;
        PriWrapper me = localPlayer();
        if (me.IsNull()) return;
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull()) return;
        // The rows: everyone on a team, best score first; equal scores keep the game's own order
        // (the Hub plugin's order when it cannot read the scoreboard's).
        struct Row { int team, score; bool me; };
        std::vector<Row> rows;
        auto pris = server.GetPRIs();
        for (int i = 0; i < pris.Count(); i++) {
            PriWrapper p = pris.Get(i);
            if (p.IsNull() || p.IsSpectator()) continue;
            int team = p.GetTeamNum();
            if (team > 1) continue;
            rows.push_back({team, p.GetMatchScore(), p.memory_address == me.memory_address});
        }
        std::stable_sort(rows.begin(), rows.end(), [](const Row& a, const Row& b) { return a.score > b.score; });
        int count[2] = {0, 0}, myRow = -1, myTeam = -1;
        for (const Row& r : rows) {
            if (r.me) { myRow = count[r.team]; myTeam = r.team; }
            count[r.team]++;
        }
        if (myRow < 0) return;
        ImageWrapper* img = photo(me);
        if (!img) return;
        Scale s = scaleFor(canvas);
        if (s.unit <= 0) return;
        int diff = count[0] - count[1];
        int oneEmpty = (count[1] == 0) != (count[0] == 0) ? 1 : 0;
        diff -= oneEmpty * (diff < 0 ? -1 : 1);
        float centreY = diff * kImbalance * s.unit + (s.unit * kOffCentre + s.h * 0.5f);
        float x0 = s.w * 0.5f - (boardOpens_ > 1 ? s.unit * 38.4f : 0.0f);
        float x = (kInsetX - kBoardLeft + hubFloat("rlcareer_photo_nudge_x", 0)) * s.unit + x0;
        float blueTop = ((4 - count[0]) * 6.0f - kBlueBottom - count[0] * kRowStep + 9.0f) * s.unit + centreY;
        float orangeTop = kOrangeTop * s.unit + centreY;
        float nudgeY = (hubFloat("rlcareer_photo_nudge_y", 0) + kInsetY) * s.unit;
        float y = kRowStep * s.unit * myRow + (myTeam == 0 ? blueTop : orangeTop) + nudgeY;
        float box = hubFloat("rlcareer_photo_box", 0);
        if (!(box > 0)) box = kPhotoSize;
        if (!(box > 4)) box = 4;
        float size = s.unit * box;
        int a = int(fade * 255 + 0.5);
        canvas.SetColor(char(255), char(255), char(255), char(a > 255 ? 255 : a));
        canvas.SetPosition(Vector2F{x, y});
        canvas.DrawTexture(img, size / img->GetSizeF().X);
    }

    void noteGoal(uintptr_t receiver, uintptr_t statEvent) {
        if (!statEvent || !receiver) return;
        StatEventWrapper ev(statEvent);
        if (ev.IsNull() || ev.GetEventName() != "Goal") return;
        PriWrapper r(receiver);
        // Anyone else's goal ends the window: its replay must not show your photo.
        myGoalT_ = (!r.IsNull() && r.IsLocalPlayerPRI() && !r.GetbBot()) ? now() : -100;
    }
    // The goal replay of a goal you scored in the last 20 s (the Hub plugin's window for its own photos).
    void replayBegin() {
        replayOn_ = now() - myGoalT_ <= 20.0 && hubBool("rlcareer_replay_photo");
        replayEndT_ = -100;
        if (replayOn_) replayStartT_ = now();
    }
    void replayEnd() {
        if (!replayOn_) return;
        double t = now() - replayStartT_;
        replayEndAlpha_ = replayAlpha(t);
        replayEndSlide_ = replaySlide(t);
        replayOn_ = false;
        replayEndT_ = now();
    }
    static double easeOut(double a) { return 1 - (1 - a) * (1 - a); }
    static double replayAlpha(double t) { return easeOut(clamp01((t - 0.25) / 0.4)); }
    static double replaySlide(double t) { return (1 - easeOut(clamp01((t - 0.25) / 0.55))) * 12.0; }

    void drawReplayPhoto(CanvasWrapper& canvas) {
        double alpha, slide;
        if (replayOn_) {
            double t = now() - replayStartT_;
            alpha = replayAlpha(t);
            slide = replaySlide(t);
        } else {
            alpha = clamp01(replayEndAlpha_ - (now() - replayEndT_) / 0.18);
            slide = replayEndSlide_;
        }
        if (alpha <= 0) return;
        PriWrapper me = localPlayer();
        if (me.IsNull()) return;
        ImageWrapper* img = photo(me);
        if (!img) return;
        Scale s = scaleFor(canvas);
        if (s.unit <= 0) return;
        float iface = gameWrapper->GetInterfaceScale();
        float c = iface < 0.5f ? 0.5f : iface > 1.0f ? 1.0f : iface;
        float x = std::round(s.w * 0.5f - s.base * 0.65f - s.unit * 233.36789f);
        float y = std::round((c + 1) * s.h * 0.5f - s.base * 0.33f + s.unit * float(slide - 218.04788));
        int a = int(alpha * 255 + 0.5);
        canvas.SetColor(char(255), char(255), char(255), char(a > 255 ? 255 : a));
        canvas.SetPosition(Vector2F{x, y});
        canvas.DrawTexture(img, s.unit * 75.81578f / img->GetSizeF().X);
    }
    // What the Hub's own plugin puts on these buttons (its EnsureKickoffBinds): up/down shift the bots,
    // left/right are the team talk between watched games and the kickoff call in a match.
    WORD padHeld_ = 0;
    bool padConnected_[XUSER_MAX_COUNT] = {};
    int padKeyIds_[4] = {0, 0, 0, 0};
    DWORD(WINAPI* padGetState_)(DWORD, XINPUT_STATE*) = nullptr;
    double padScanT_ = -100;
    int padLogs_ = 0;
    void keepDpad() {
        double t = now();
        if (t - dpadT_ < 0.012) return;
        dpadT_ = t;
        if (!dpad_ || !*dpad_) { padHeld_ = 0; return; }
        // An empty controller slot is slow to ask, so those are looked at again only every 2 s.
        bool rescan = t - padScanT_ > 2.0;
        if (rescan) padScanT_ = t;
        WORD held = 0;
        // The game's own key state for its gamepad keys (what binds go by).
        static const char* kKeys[4] = {"XboxTypeS_DPad_Up", "XboxTypeS_DPad_Down", "XboxTypeS_DPad_Left", "XboxTypeS_DPad_Right"};
        if (padKeyIds_[0] == 0) for (int i = 0; i < 4; i++) padKeyIds_[i] = gameWrapper->GetFNameIndexByString(kKeys[i]);
        for (int i = 0; i < 4; i++) if (padKeyIds_[i] > 0 && gameWrapper->IsKeyPressed(padKeyIds_[i])) held |= WORD(1u << i);
        // XInput too, through the copy the game itself loaded (the one Steam Input feeds).
        if (!padGetState_) {
            HMODULE x = GetModuleHandleA("XINPUT1_3.dll");
            if (!x) x = GetModuleHandleA("XINPUT1_4.dll");
            if (x) padGetState_ = reinterpret_cast<DWORD(WINAPI*)(DWORD, XINPUT_STATE*)>(GetProcAddress(x, "XInputGetState"));
        }
        for (DWORD i = 0; padGetState_ && i < XUSER_MAX_COUNT; i++) {
            if (!padConnected_[i] && !rescan) continue;
            XINPUT_STATE st{};
            padConnected_[i] = padGetState_(i, &st) == ERROR_SUCCESS;
            if (padConnected_[i]) held |= st.Gamepad.wButtons & 0x000F;
        }
        WORD pressed = held & ~padHeld_;
        padHeld_ = held;
        if (!pressed || !gameWrapper->IsInGame() || gameWrapper->IsInOnlineGame() || gameWrapper->IsPaused()) return;
        // Only while Rocket League is the window in front: XInput reads the pad whatever has focus.
        DWORD pid = 0;
        GetWindowThreadProcessId(GetForegroundWindow(), &pid);
        if (pid != GetCurrentProcessId()) return;
        if (overhaulChat_ || quickHeld_) return;
        static const char* kPadKeys[4] = {"XboxTypeS_DPad_Up", "XboxTypeS_DPad_Down", "XboxTypeS_DPad_Left", "XboxTypeS_DPad_Right"};
        static const std::pair<WORD, const char*> kPad[] = {
            {XINPUT_GAMEPAD_DPAD_UP, "rlcareer_tactic up"},
            {XINPUT_GAMEPAD_DPAD_DOWN, "rlcareer_tactic down"},
            {XINPUT_GAMEPAD_DPAD_LEFT, "rlcareer_talk next; rlcareer_kickoff left"},
            {XINPUT_GAMEPAD_DPAD_RIGHT, "rlcareer_talk motivate; rlcareer_kickoff right"},
        };
        for (int i = 0; i < 4; i++) {
            const auto& [bit, command] = kPad[i];
            if (!(pressed & bit)) continue;
            // When the Hub's own bind is on the button right now, the bind runs it: don't run it twice.
            std::string bound = cvarManager->getBindStringForKey(kPadKeys[i]);
            if (bound.find("rlcareer_tactic") != std::string::npos || bound.find("rlcareer_kickoff") != std::string::npos) continue;
            if (padLogs_ < 200) { padLogs_++; cvarManager->log(std::string("RL Career Story: D-pad -> ") + command); }
            cvarManager->executeCommand(command, false);
        }
    }
    // The quick chat is in use (chat.h). Opening a file that was just written can take a while (virus scan), so the thread
    // below looks every two seconds, and a press only reads what it found.
    std::atomic<bool> overhaulChat_{false}, chatWatch_{false};
    static bool overhaulChatInUse(const std::filesystem::path& dir) {
        std::ifstream menu(dir / "inventory-quick-chat.tsv"), match(dir / "inventory-cameras.tsv");
        return chat::inUse(menu, match);
    }
    // ---- the team quick chat (quickchat.h) ----
    // A thread of its own reads what the Hub and the bots write, and writes your order; the game's thread only looks at
    // what it found.
    static constexpr const char* kQuickBind = "rlcstory_quick";
    std::shared_ptr<bool> quickOn_;
    std::thread quickThread_;
    std::atomic<bool> quickStop_{false}, quickWatch_{false};
    std::mutex quickLock_;
    quick::Menu quickMenu_;
    quick::Match quickMatch_;
    std::optional<quick::Call> quickSaid_;
    std::string quickOrder_;
    quick::Pad quickPad_;
    quick::Call quickShow_;
    std::array<std::string, 4> quickOld_;
    bool quickHeld_ = false, quickOther_ = false;
    double quickT_ = -100, quickOtherT_ = -100;
    long long quickHeard_ = 0;
    void stopQuick() {
        quickStop_ = true;
        if (quickThread_.joinable()) quickThread_.join();
    }
    void runQuick() {
        const auto folder = gameWrapper->GetDataFolder() / "rlcareermode";
        double menuT = -100;
        while (!quickStop_) {
            std::this_thread::sleep_for(std::chrono::milliseconds(quickWatch_ ? 60 : 250));
            if (!quickWatch_) continue;
            std::string order, match;
            { std::lock_guard<std::mutex> l(quickLock_); order.swap(quickOrder_); match = quickMatch_.token; }
            std::error_code ec;
            if (!order.empty()) {
                const auto temp = folder / "inventory-quick-command.tmp";
                { std::ofstream out(temp, std::ios::trunc); out << order; }
                MoveFileExW(temp.c_str(), (folder / "inventory-quick-command.txt").c_str(), MOVEFILE_REPLACE_EXISTING);
            }
            if (now() - menuT >= 0.6) {
                menuT = now();
                std::ifstream menuFile(folder / "inventory-quick-chat.tsv"), matchFile(folder / "inventory-cameras.tsv");
                auto menu = quick::readMenu(menuFile, epochMs());
                auto found = quick::readMatch(matchFile, epochMs());
                std::lock_guard<std::mutex> l(quickLock_);
                quickMenu_ = std::move(menu);
                quickMatch_ = std::move(found);
            }
            if (!match.empty()) {
                std::ifstream in(folder / "inventory-quick-bot.txt");
                if (auto said = quick::readCall(in, match, epochMs())) {
                    std::lock_guard<std::mutex> l(quickLock_);
                    quickSaid_ = std::move(said);
                }
            }
        }
    }
    // The match the Hub wrote about is the one on screen: yours, offline, with exactly those five bots.
    bool quickPlaying() {
        if (!quickMatch_.mine(quickMenu_) || quickMatch_.until <= epochMs() || gameWrapper->IsInReplay()) return false;
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull() || server.GetbMatchEnded()) return false;
        PriWrapper me = localPlayer();
        if (me.IsNull()) return false;
        auto pris = server.GetPRIs();
        size_t bots = 0;
        for (int i = 0; i < pris.Count(); i++) {
            PriWrapper p = pris.Get(i);
            if (p.IsNull() || p.memory_address == me.memory_address || p.IsSpectator()) continue;
            if (!p.GetbBot()) return false;
            const auto name = quick::key(p.GetPlayerName().ToString());
            if (std::find(quickMatch_.others.begin(), quickMatch_.others.end(), name) == quickMatch_.others.end()) return false;
            bots++;
        }
        return bots == quickMatch_.others.size();
    }
    static std::string quickRoute(size_t i) { return std::string(kQuickBind) + " " + std::to_string(i); }
    // A route of ours that is still on a button from last time (the game crashed) goes.
    void dropQuickBinds() {
        for (size_t i = 0; i < quick::kKeys.size(); i++)
            if (cvarManager->getBindStringForKey(quick::kKeys[i]).starts_with(kQuickBind)) cvarManager->removeBind(quick::kKeys[i]);
    }
    // Takes the D-pad for the quick chat, and gives each button back what it did before. The Hub puts its own command back
    // on these buttons now and then, so this is checked again and again.
    void quickBinds(bool on) {
        if (!on && !quickHeld_) return;
        const bool first = on && !quickHeld_;
        quickHeld_ = on;
        if (first || !on) { quickPad_.reset(); quickShow_ = {}; }
        for (size_t i = 0; i < quick::kKeys.size(); i++) {
            const std::string is = cvarManager->getBindStringForKey(quick::kKeys[i]), ours = quickRoute(i);
            if (on) {
                if (first) quickOld_[i] = is == ours ? "" : is;
                if (is != ours) { cvarManager->removeBind(quick::kKeys[i]); cvarManager->setBind(quick::kKeys[i], ours); }
            } else if (is.starts_with(ours)) {
                cvarManager->removeBind(quick::kKeys[i]);
                if (!quickOld_[i].empty()) cvarManager->setBind(quick::kKeys[i], quickOld_[i]);
            }
        }
    }
    void quickPress(int dir) {
        if (!quickHeld_ || gameWrapper->IsPaused()) return;
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull()) return;
        quick::Pad::Press did;
        {
            std::lock_guard<std::mutex> l(quickLock_);
            did = quickPad_.press(dir, quickMenu_, server.GetbBallHasBeenHit() != 0, epochMs());
            if (did.did == quick::Pad::Did::sent) quickOrder_ = quick::order(quickMatch_.token, did, epochMs());
        }
        if (did.did == quick::Pad::Did::sent) quickShow_ = {"YOU", did.line.words, epochMs()};
        else if (did.did == quick::Pad::Did::passed && !quickOld_[size_t(dir)].empty()) cvarManager->executeCommand(quickOld_[size_t(dir)], false);
    }
    void stepQuick(CanvasWrapper canvas) {
        const double t = now();
        if (t - quickT_ >= 0.25) {
            quickT_ = t;
            if (t - quickOtherT_ >= 3) { quickOtherT_ = t; quickOther_ = !cvarManager->getCvar("rlcareercameras_hud").IsNull(); }  // the Overhaul's plugin does it
            const bool may = quickOn_ && *quickOn_ && !quickOther_ && offlineMatch();
            quickWatch_ = may;
            bool on = false;
            if (may) {
                std::lock_guard<std::mutex> l(quickLock_);
                on = quickMenu_.any() && quickPlaying();
                if (on && quickMenu_.calls && quickSaid_ && quickSaid_->at > quickHeard_) { quickHeard_ = quickSaid_->at; quickShow_ = *quickSaid_; quickShow_.at = epochMs(); }
            }
            quickBinds(on);
        }
        if (quickHeld_ && !gameWrapper->IsPaused()) drawQuick(canvas);
    }
    void drawQuick(CanvasWrapper& canvas) {
        const long long ms = epochMs();
        const bool menu = quickPad_.open(ms), said = quickShow_.at > 0 && ms - quickShow_.at < quick::kShowMs;
        if (!menu && !said) return;
        const Vector2 size = canvas.GetSize();
        const float k = std::min(size.X / 1280.0f, size.Y / 720.0f);
        if (k <= 0) return;
        const float letter = canvas.GetStringSize("Ag", 1, 1).Y;
        if (letter <= 0) return;
        const bool orange = myTeam_ == 1;
        auto accent = [&] { if (orange) canvas.SetColor(char(255), char(107), char(29), char(255)); else canvas.SetColor(char(40), char(192), char(255), char(255)); };
        auto box = [&](float x, float y, float w, float h) { canvas.SetPosition(Vector2F{x * k, y * k}); canvas.FillBox(Vector2F{w * k, h * k}); };
        // Words of a height, made narrower when they would run out of their space.
        auto text = [&](const std::string& words, float x, float y, float w, float h) {
            float s = h * k / letter;
            const float wide = canvas.GetStringSize(words, s, s).X;
            if (wide > w * k) s *= w * k / wide;
            canvas.SetPosition(Vector2F{x * k, y * k});
            canvas.DrawString(words, s, s, true);
        };
        constexpr float x = 24, width = 276;
        float y = 124;
        if (menu) {
            constexpr float height = 148;
            const int g = quickPad_.group();
            canvas.SetColor(char(12), char(17), char(26), char(235)); box(x, y, width, height);
            canvas.SetColor(char(19), char(29), char(40), char(255)); box(x, y, width, 27);
            canvas.SetColor(char(248), char(251), char(255), char(255)); text(quick::kGroups[size_t(g)], x + 13, y + 6, 130, 15);
            canvas.SetColor(char(179), char(197), char(210), char(255)); text("TEAM QUICK CHAT", x + 160, y + 8, 103, 11);
            for (size_t i = 0; i < 4; i++) {
                const float row = y + 31 + 28 * float(i), px = x + 13, py = row + 4;
                canvas.SetColor(char(59), char(77), char(91), char(255)); box(px + 5, py, 6, 16); box(px, py + 5, 16, 6);  // a little D-pad
                accent();
                if (i == 0) box(px + 5, py, 6, 5); else if (i == 1) box(px, py + 5, 5, 6); else if (i == 2) box(px + 11, py + 5, 5, 6); else box(px + 5, py + 11, 6, 5);
                canvas.SetColor(char(248), char(251), char(255), char(255));
                std::string words;
                { std::lock_guard<std::mutex> l(quickLock_); words = quickMenu_.lines[size_t(g) * 4 + i].words; }
                text(words, x + 43, row + 4, width - 57, 15);
            }
            accent(); box(x, y + height - 3, width * quickPad_.left(ms), 3);
            y += height + 9;
        }
        if (said) {
            canvas.SetColor(char(12), char(17), char(26), char(235)); box(x, y, width, 45);
            accent(); box(x, y, 3, 45);
            canvas.SetColor(char(179), char(197), char(210), char(255)); text(quickShow_.who, x + 12, y + 5, width - 24, 11);
            canvas.SetColor(char(248), char(251), char(255), char(255)); text(quickShow_.words, x + 12, y + 21, width - 24, 16);
        }
    }

    // ---- the titles on the scoreboard (titles.h) ----
    // Finding the game's title list and reading the Hub's file are slow, so a thread of their own does that. The words
    // themselves are changed on the game's thread, where nothing else can be reading them.
    std::shared_ptr<bool> titlesOn_;
    std::thread titleThread_;
    std::atomic<bool> titleStop_{false}, titleMatch_{false}, titleLost_{false};
    std::mutex titleLock_;
    std::optional<titles::Place> titlePlace_;
    std::vector<titles::Wanted> titleWanted_;
    std::string titleNote_;
    bool titleNews_ = false, titleWas_ = false;
    titles::Words titleWords_;
    double titleT_ = -100;
    void stopTitles() {
        titleStop_ = true;
        if (titleThread_.joinable()) titleThread_.join();
    }
    void runTitles() {
        const auto folder = gameWrapper->GetDataFolder() / "rlcareermode", file = folder / "titles.txt";
        const titles::Memory memory;
        std::optional<titles::Place> place;
        std::filesystem::file_time_type stamp{};
        double lookedT = -100, chatT = -100;
        while (!titleStop_) {
            std::this_thread::sleep_for(std::chrono::milliseconds(150));
            if (chatWatch_ && now() - chatT >= 2) { chatT = now(); overhaulChat_ = overhaulChatInUse(folder); }
            if (!titleMatch_) continue;
            if (titleLost_.exchange(false)) place.reset();
            std::error_code ec;
            auto changed = std::filesystem::last_write_time(file, ec);
            if (ec || (place && changed == stamp)) continue;
            std::string note;
            if (!place) {
                if (now() - lookedT < 10) continue;  // not there yet: again in a while
                lookedT = now();
                place = titles::locate(memory, reinterpret_cast<titles::Address>(GetModuleHandleA(nullptr)), &note);
            }
            std::ifstream in(file, std::ios::binary);
            auto wanted = titles::readWanted(in);
            stamp = changed;
            std::lock_guard<std::mutex> l(titleLock_);
            titlePlace_ = place;
            titleWanted_ = std::move(wanted);
            titleNote_ = note;
            titleNews_ = true;
        }
    }
    void restoreTitles() {
        std::lock_guard<std::mutex> l(titleLock_);
        if (titlePlace_) titleWords_.restore(*titlePlace_);
    }
    void stepTitles() {
        double t = now();
        if (t - titleT_ < 0.1) return;
        titleT_ = t;
        chatWatch_ = gameWrapper->IsInGame() && !gameWrapper->IsInOnlineGame();
        const bool match = titlesOn_ && *titlesOn_ && offlineMatch();
        titleMatch_ = match;
        if (!match) { titleWas_ = false; if (titleWords_.any()) restoreTitles(); return; }
        std::unique_lock<std::mutex> l(titleLock_, std::try_to_lock);
        if (!l) return;
        // The next game of a series has the same file: the same words again.
        if (!titleWas_) { titleWas_ = true; if (titlePlace_) titleNews_ = true; }
        if (!titleNews_) return;
        titleNews_ = false;
        if (!titlePlace_) { cvarManager->log("RL Career Story: titles left as they are (" + titleNote_ + ")"); return; }
        if (titleWanted_.empty() && !titleWords_.any()) return;
        const int n = titleWords_.apply(*titlePlace_, titleWanted_);
        if (!n && !titleWanted_.empty()) titleLost_ = true;  // the game made a new list: look for it again
        cvarManager->log("RL Career Story: " + std::to_string(n) + " of " + std::to_string(titleWanted_.size()) + " career titles in the game's own list");
    }
    // Ranked forfeit state for the match being played.
    std::string rankedKey_;
    bool forfeited_ = false;
    int forfeitTeam_ = -1;
    double bannerUntil_ = 0;
    std::string match_;
    int myTeam_ = -1;
    std::deque<Touch> touches_;
    std::vector<PendingGoal> pending_;
    // Local car physics state.
    bool airborne_ = false, prevHasFlip_ = true, prevDodging_ = false;
    double groundT_ = 0, resetT_ = 0, ceilingT_ = 0, onCarT_ = 0, dodgeT_ = 0, dodgeZ_ = 0;
    double lastLocalTouch_ = 0, backboardT_ = 0, doubleTapT_ = 0, lastAirTouch_ = 0;
    int airChain_ = 0;
    int tickCount_ = 0;
    std::string careerName_;
    double nameReadT_ = -100;

    bool offlineMatch() {
        if (!gameWrapper->IsInGame() || gameWrapper->IsInOnlineGame()) return false;
        if (gameWrapper->IsInFreeplay() || gameWrapper->IsInCustomTraining()) return false; // not a match
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        return !server.IsNull();
    }

    void write(const std::string& line) {
        if (!*enabled_) return;
        std::ofstream out(folder_ / "moments.jsonl", std::ios::app | std::ios::binary);
        if (out) out << line << "\n";
    }

    std::string base(const char* type) {
        std::ostringstream s;
        s << "{\"v\":1,\"type\":\"" << type << "\",\"match\":" << jsonString(match_) << ",\"at\":" << epochMs();
        return s.str();
    }

    void readCareerName() {
        double t = now();
        if (t - nameReadT_ < 5) return;
        nameReadT_ = t;
        std::ifstream in(folder_ / "career-name.txt", std::ios::binary);
        std::string line;
        careerName_.clear();
        if (in && std::getline(in, line)) {
            careerName_ = trim(line);
            size_t cut = careerName_.size() > 32 ? 32 : careerName_.size();
            while (cut > 0 && cut < careerName_.size() && (static_cast<unsigned char>(careerName_[cut]) & 0xC0) == 0x80) cut--;
            careerName_.resize(cut);
        }
    }

    void applyName() {
        if (!*rename_ || !offlineMatch()) return;
        readCareerName();
        if (careerName_.empty()) return;
        PlayerControllerWrapper pc = gameWrapper->GetPlayerController();
        if (pc.IsNull()) return;
        PriWrapper pri = pc.GetPRI();
        if (pri.IsNull()) return;
        if (pri.GetPlayerName().ToString() != careerName_) pri.eventSetPlayerName(careerName_);
    }

    void onRound() {
        if (!offlineMatch()) return;
        applyName();
        if (match_.empty()) {
            PriWrapper me = localPlayer();
            if (me.IsNull()) return; // watching, or not in the game yet: not your match
            match_ = std::to_string(epochMs());
            touches_.clear();
            pending_.clear();
            std::ostringstream s;
            s << base("match_start") << ",\"players\":[";
            ServerWrapper server = gameWrapper->GetGameEventAsServer();
            bool first = true;
            if (!server.IsNull()) {
                auto pris = server.GetPRIs();
                for (int i = 0; i < pris.Count(); i++) {
                    PriWrapper pri = pris.Get(i);
                    if (pri.IsNull()) continue;
                    bool local = pri.IsLocalPlayerPRI();
                    if (local) myTeam_ = pri.GetTeamNum();
                    s << (first ? "" : ",") << "{\"name\":" << jsonString(pri.GetPlayerName().ToString())
                      << ",\"team\":" << int(pri.GetTeamNum()) << ",\"me\":" << (local ? "true" : "false") << "}";
                    first = false;
                }
            }
            s << "],\"myTeam\":" << myTeam_ << teamNames() << "}";
            write(s.str());
            readRanked();
        }
    }

    void endMatch(const char* how) {
        if (match_.empty()) return;
        flushGoals(true);
        std::ostringstream s;
        s << base("match_end") << ",\"how\":\"" << how << "\"" << score() << (forfeited_ ? ",\"forfeit\":true" : "") << "}";
        write(s.str());
        match_.clear();
        myTeam_ = -1;
        rankedKey_.clear();
        forfeited_ = false;
    }

    std::string score() {
        std::ostringstream s;
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull()) return "";
        auto teams = server.GetTeams();
        int blue = 0, orange = 0;
        for (int i = 0; i < teams.Count(); i++) {
            TeamWrapper team = teams.Get(i);
            if (team.IsNull()) continue;
            if (team.GetTeamNum() == 0) blue = team.GetScore(); else orange = team.GetScore();
        }
        s << ",\"score\":[" << blue << "," << orange << "],\"clock\":" << server.GetSecondsRemaining()
          << ",\"ot\":" << (server.GetbOverTime() ? "true" : "false");
        return s.str();
    }

    // Team names as the game shows them. Ranked teams are "Blue" and "Orange"; career teams have club names.
    std::string teamNames() {
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull()) return "";
        std::ostringstream s;
        s << ",\"teams\":[";
        auto teams = server.GetTeams();
        for (int i = 0; i < teams.Count(); i++) {
            TeamWrapper team = teams.Get(i);
            std::string name = team.IsNull() || team.GetCustomTeamName().IsNull() ? "" : team.GetCustomTeamName().ToString();
            s << (i ? "," : "") << jsonString(name);
        }
        s << "]";
        return s.str();
    }
    bool clubNames() {
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull()) return true;
        auto teams = server.GetTeams();
        for (int i = 0; i < teams.Count(); i++) {
            TeamWrapper team = teams.Get(i);
            if (team.IsNull() || team.GetCustomTeamName().IsNull()) continue;
            std::string name = lower(trim(team.GetCustomTeamName().ToString()));
            if (!name.empty() && name != "blue" && name != "orange") return true;
        }
        return false;
    }
    // "key list expires" while a Career Story ranked match is on; anything else means this is not one.
    void readRanked() {
        rankedKey_.clear();
        forfeited_ = false;
        std::ifstream in(folder_ / "ranked-now.txt", std::ios::binary);
        std::string key; int list = 0; long long expires = 0;
        if (in && (in >> key >> list >> expires) && expires > epochMs() && list >= 1 && list <= 3 && !clubNames()) rankedKey_ = key;
    }

    void onCountdown() {
        if (match_.empty() || forfeited_ || !*forfeit_ || !offlineMatch()) return;
        bool test = *forfeitTest_;
        if (!test && rankedKey_.empty()) return;
        if (clubNames()) return;
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (server.IsNull() || server.GetbMatchEnded()) return;
        auto teams = server.GetTeams();
        int goals[2] = {0, 0};
        for (int i = 0; i < teams.Count(); i++) {
            TeamWrapper team = teams.Get(i);
            if (team.IsNull()) continue;
            int n = team.GetTeamNum();
            if (n == 0 || n == 1) goals[n] = team.GetScore();
        }
        int me = myTeam_ == 1 ? 1 : 0;
        int lead = goals[me] - goals[1 - me];
        int left = server.GetSecondsRemaining();
        bool ot = server.GetbOverTime() != 0;
        int loser = -1;
        if (test) { if (!ot && lead != 0) loser = lead > 0 ? 1 - me : me; }
        else if (shouldForfeit(lead, left, ot)) loser = 1 - me;
        if (loser < 0) return;
        forfeited_ = true;
        forfeitTeam_ = loser;
        bannerUntil_ = now() + 7.0;
        // The clock shows 0:00, and once the banner has been up for a moment the game ends with the current score,
        // through the game's own end of match, so every result reader (the Hub's included) sees a normal result.
        server.SetSecondsRemaining(0);
        server.SetGameTimeRemaining(0.0f);
        std::ostringstream s;
        s << base("forfeit") << ",\"team\":" << loser << ",\"score\":[" << goals[0] << "," << goals[1] << "],\"clock\":" << left << "}";
        write(s.str());
        if (!rankedKey_.empty()) {
            std::ofstream out(folder_ / "ranked-forfeit.txt", std::ios::binary | std::ios::trunc);
            if (out) out << rankedKey_ << "\n";
        }
        cvarManager->log("RL Career Story: " + std::string(loser == 1 ? "Orange" : "Blue") + " forfeited at " +
                         std::to_string(goals[0]) + "-" + std::to_string(goals[1]) + " with " + std::to_string(left) + "s left");
        std::string match = match_;
        gameWrapper->SetTimeout([this, match, alive = alive_](GameWrapper*) {
            if (!*alive || match_ != match || !offlineMatch()) return;
            ServerWrapper sv = gameWrapper->GetGameEventAsServer();
            if (sv.IsNull() || sv.GetbMatchEnded()) return;
            cvarManager->log("RL Career Story: forfeit, ending the game");
            sv.EndGame();
        }, 2.5f);
    }

    void drawForfeit(CanvasWrapper canvas) {
        if (bannerUntil_ <= 0) return;
        double t = now();
        if (t > bannerUntil_) { bannerUntil_ = 0; return; }
        Vector2 size = canvas.GetSize();
        float w = static_cast<float>(size.X), h = static_cast<float>(size.Y);
        float k = h / 1080.0f;
        float y = h * 0.26f, band = 150.0f * k;
        bool orange = forfeitTeam_ == 1;
        unsigned char a = static_cast<unsigned char>(std::min(1.0, (bannerUntil_ - t) / 0.6) * 225);
        canvas.SetColor(8, 12, 22, a);
        canvas.SetPosition(Vector2F{0, y});
        canvas.FillBox(Vector2F{w, band});
        if (orange) canvas.SetColor(255, 122, 26, a); else canvas.SetColor(29, 111, 255, a);
        canvas.SetPosition(Vector2F{0, y});
        canvas.FillBox(Vector2F{w, 5.0f * k});
        canvas.SetPosition(Vector2F{0, y + band - 5.0f * k});
        canvas.FillBox(Vector2F{w, 5.0f * k});
        std::string title = orange ? "ORANGE FORFEITED" : "BLUE FORFEITED";
        float ts = 5.0f * k;
        Vector2F tsz = canvas.GetStringSize(title, ts, ts);
        canvas.SetPosition(Vector2F{(w - tsz.X) / 2, y + 24.0f * k});
        canvas.DrawString(title, ts, ts, true);
        bool mine = forfeitTeam_ != (myTeam_ == 1 ? 1 : 0);
        std::string sub = mine ? "They gave up. The win is yours." : "Your team gave up.";
        float ss = 2.2f * k;
        Vector2F ssz = canvas.GetStringSize(sub, ss, ss);
        canvas.SetColor(225, 232, 245, a);
        canvas.SetPosition(Vector2F{(w - ssz.X) / 2, y + 24.0f * k + tsz.Y + 12.0f * k});
        canvas.DrawString(sub, ss, ss, true);
    }

    void onTick(CarWrapper car) {
        if (car.IsNull() || match_.empty()) return;
        PriWrapper pri = car.GetPRI();
        if (pri.IsNull() || !pri.IsLocalPlayerPRI()) return;
        double t = now();
        if (++tickCount_ % 240 == 0) applyName();
        Vector loc = car.GetLocation();
        bool ground = car.IsOnGround();
        bool wall = car.IsOnWall();
        bool onSurface = ground || wall;
        // Ceiling contact: on a surface near the roof of the arena.
        if (onSurface && loc.Z > 1900) ceilingT_ = t;
        else if (onSurface) { groundT_ = t; airChain_ = 0; }
        airborne_ = !onSurface && loc.Z > 60;
        // Flip reset: the game hands the dodge back while you are in the air, right after touching the ball.
        bool hasFlip = car.HasFlip() != 0;
        if (airborne_ && !prevHasFlip_ && hasFlip && t - lastLocalTouch_ < 0.25 && loc.Z > 180) resetT_ = t;
        prevHasFlip_ = hasFlip;
        // Dribble on the roof, then a dodge: a flick.
        ServerWrapper server = gameWrapper->GetGameEventAsServer();
        if (!server.IsNull()) {
            BallWrapper ball = server.GetBall();
            if (!ball.IsNull()) {
                Vector b = ball.GetLocation();
                double dx = b.X - loc.X, dy = b.Y - loc.Y, dz = b.Z - loc.Z;
                if (std::sqrt(dx * dx + dy * dy) < 140 && dz > 60 && dz < 220 && loc.Z < 200) onCarT_ = t;
                // Ball off the opponent backboard (for double taps).
                double oppGoalY = myTeam_ == 0 ? 5120 : -5120;
                if (myTeam_ >= 0 && std::abs(b.Y - oppGoalY) < 140 && b.Z > 700 && t - lastAirTouch_ < 2.5) backboardT_ = t;
            }
        }
        bool dodging = car.IsDodging();
        if (dodging && !prevDodging_) { dodgeT_ = t; dodgeZ_ = loc.Z; }
        prevDodging_ = dodging;
    }

    void onHit(CarWrapper car) {
        if (car.IsNull() || match_.empty()) return;
        PriWrapper pri = car.GetPRI();
        if (pri.IsNull()) return;
        double t = now();
        bool local = pri.IsLocalPlayerPRI();
        bool air = !car.IsOnGround() && !car.IsOnWall() && car.GetLocation().Z > 120;
        if (!touches_.empty() && touches_.back().local == local && touches_.back().name == pri.GetPlayerName().ToString() &&
            t - touches_.back().t < 0.12) return;  // same touch reported twice
        touches_.push_back({t, local, int(pri.GetTeamNum()), pri.GetPlayerName().ToString(), air});
        while (touches_.size() > 24) touches_.pop_front();
        if (local) {
            if (air) {
                if (backboardT_ > lastAirTouch_ && lastAirTouch_ > groundT_ && t - lastAirTouch_ < 3.0) doubleTapT_ = t;
                airChain_ = (lastAirTouch_ > groundT_) ? airChain_ + 1 : 1;
                lastAirTouch_ = t;
            }
            lastLocalTouch_ = t;
        }
    }

    std::vector<std::string> localGoalTags() {
        std::vector<std::string> tags;
        double lt = lastLocalTouch_;
        if (lt <= 0) return tags;
        if (resetT_ > groundT_ && resetT_ < lt + 0.05 && lt - resetT_ < 4.0) tags.push_back("flip_reset");
        if (ceilingT_ > groundT_ && lt - ceilingT_ < 4.0 && lt > ceilingT_) tags.push_back("ceiling");
        if (doubleTapT_ > 0 && std::abs(doubleTapT_ - lt) < 0.05) tags.push_back("double_tap");
        if (airChain_ >= 3 && lastAirTouch_ == lt) tags.push_back("air_dribble");
        if (dodgeT_ > 0 && lt - dodgeT_ < 0.4 && lt >= dodgeT_ && onCarT_ >= dodgeT_ - 0.6 && dodgeZ_ < 220) tags.push_back("flick");
        return tags;
    }

    std::vector<std::string> concededTags(int scoringTeam) {
        std::vector<std::string> tags;
        if (touches_.empty() || myTeam_ < 0) return tags;
        double t = now();
        const Touch& last = touches_.back();
        if (last.local && t - last.t < 3.0) { tags.push_back("own_touch"); return tags; }
        // Walk back through the scoring team's final possession; if the touch right before it was ours, we gave it away.
        int i = int(touches_.size()) - 1;
        while (i >= 0 && touches_[i].team == scoringTeam) i--;
        if (i >= 0 && touches_[i].local && t - touches_[i].t < 5.0) tags.push_back("giveaway");
        return tags;
    }

    void onTicker(uintptr_t receiver, uintptr_t victim, uintptr_t statEvent) {
        if (match_.empty() || !statEvent) return;
        StatEventWrapper ev(statEvent);
        if (ev.IsNull()) return;
        std::string name = ev.GetEventName();
        PriWrapper r(receiver), v(victim);
        std::string rName = r.IsNull() ? "" : r.GetPlayerName().ToString();
        bool rLocal = !r.IsNull() && r.IsLocalPlayerPRI();
        int rTeam = r.IsNull() ? -1 : int(r.GetTeamNum());
        if (name.find("Goal") != std::string::npos) {
            for (auto& g : pending_) if (g.scorer == rName && now() - g.t < 2.0) { g.stats.insert(name); return; }
            PendingGoal g;
            g.t = now();
            g.scorer = rName;
            g.team = rTeam;
            g.local = rLocal;
            g.stats.insert(name);
            if (rLocal) g.tags = localGoalTags();
            else if (rTeam != myTeam_) g.tags = concededTags(rTeam);
            else {
                // A teammate scored: did we set it up?
                for (int i = int(touches_.size()) - 2; i >= 0; i--) {
                    if (touches_[i].local) { if (now() - touches_[i].t < 4.0) g.tags.push_back("set_up"); break; }
                    if (touches_[i].team != myTeam_) break;
                }
            }
            pending_.push_back(g);
            gameWrapper->SetTimeout([this, alive = alive_](GameWrapper*) { if (*alive) flushGoals(false); }, 1.6f);
            return;
        }
        for (auto& g : pending_) if (g.scorer == rName && now() - g.t < 2.0) { g.stats.insert(name); return; }
        if (name == "Demolish" || name == "Demolition") {
            bool vLocal = !v.IsNull() && v.IsLocalPlayerPRI();
            if (!rLocal && !vLocal) return;
            std::ostringstream s;
            s << base("demo") << ",\"by\":" << jsonString(rName) << ",\"victim\":" << jsonString(v.IsNull() ? "" : v.GetPlayerName().ToString())
              << ",\"me\":" << (rLocal ? "true" : "false") << ",\"meVictim\":" << (vLocal ? "true" : "false") << score() << "}";
            write(s.str());
        }
    }

    void onStat(uintptr_t priAddress, uintptr_t statEvent) {
        if (match_.empty() || !statEvent) return;
        StatEventWrapper ev(statEvent);
        if (ev.IsNull()) return;
        std::string name = ev.GetEventName();
        PriWrapper pri(priAddress);
        std::string who = pri.IsNull() ? "" : pri.GetPlayerName().ToString();
        bool local = !pri.IsNull() && pri.IsLocalPlayerPRI();
        if (!who.empty()) for (auto& g : pending_) if (g.scorer == who && now() - g.t < 2.0) { g.stats.insert(name); }
        if (local && (name == "EpicSave" || name == "Savior" || name == "HatTrick" || name == "Playmaker")) {
            std::ostringstream s;
            s << base("stat") << ",\"stat\":" << jsonString(name) << ",\"me\":true" << score() << "}";
            write(s.str());
        }
    }

    void flushGoals(bool all) {
        double t = now();
        std::vector<PendingGoal> keep;
        for (auto& g : pending_) {
            if (!all && t - g.t < 1.5) { keep.push_back(g); continue; }
            std::ostringstream s;
            const char* type = g.team == myTeam_ ? "goal" : "conceded";
            s << base(type) << ",\"by\":" << jsonString(g.scorer) << ",\"me\":" << (g.local ? "true" : "false")
              << ",\"team\":" << g.team << ",\"myTeam\":" << myTeam_ << ",\"stats\":[";
            bool first = true;
            for (auto& st : g.stats) { s << (first ? "" : ",") << jsonString(st); first = false; }
            s << "],\"tags\":[";
            first = true;
            for (auto& tag : g.tags) { s << (first ? "" : ",") << jsonString(tag); first = false; }
            s << "]" << score() << "}";
            write(s.str());
        }
        pending_ = keep;
    }
};

BAKKESMOD_PLUGIN(RlcStoryMoments, "RL Career Story moments", "1.0", PLUGINTYPE_FREEPLAY)

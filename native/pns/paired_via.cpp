#include "bridge_session.h"
#include <pns_line.h>
#include <exception>

void BridgeSession::placePairVia(int destination) {
    const Checkpoint originalState{host->snapshot, commands, commandBytes};
    auto arm = [&]() {
        auto sizes = router->Sizes(); sizes.ClearLayerPairs(); sizes.AddLayerPair(router->GetCurrentLayer(), destination); router->UpdateSizes(sizes);
        if (!router->IsPlacingVia()) router->ToggleViaPlacement();
        if (!router->Move(cursor, nullptr)) return false;
        const auto heads = router->Placer()->Traces();
        if (heads.Count() != 2) return false;
        for (const auto value : heads.CItems()) { const auto line = dynamic_cast<const PNS::LINE*>(value); if (!line || !line->EndsWithVia()) return false; }
        return true;
    };
    try {
    if (!arm()) {
        if (fixedStages.empty() || commands.at(fixedStages.back().commandCount).at("method") != "fix") throw std::runtime_error("Move the differential head before placing paired vias");
        // Native DP placement needs a leg for its via gateways; replay the last corner with vias.
        const auto original = commands; const auto bytes = commandBytes; const auto stages = fixedStages;
        const size_t count = stages.back().commandCount;
        std::vector<Json> prefix(original.begin(), original.begin() + count);
        size_t prefixBytes = 0; for (const auto& value : prefix) prefixBytes += value.dump().size();
        const Checkpoint saved{host->snapshot, std::move(prefix), prefixBytes};
        rebuild(saved);
        const bool previousReplay = replaying; replaying = true;
        try {
            for (size_t i = count + 1; i < original.size(); ++i) {
                auto params = original[i].at("params");
                if (original[i].at("method") == "move" && params.value("anchorId", "") == "@native-checkpoint") {
                    const auto at = BridgeHost::point(params.at("atNm"));
                    try { anchor(params, at); }
                    catch (const std::runtime_error&) {
                        // The omitted Fix turned this endpoint back into an unfixed native head.
                        const auto heads = router->Placer()->Traces();
                        for (const auto value : heads.CItems()) {
                            const auto line = dynamic_cast<const PNS::LINE*>(value);
                            if (line && line->PointCount() && line->Layers().Overlaps(router->GetCurrentLayer()) && line->Shape(line->Layer())->Collide(at, line->Width() / 2 + 1)) { params.erase("anchorId"); break; }
                        }
                    }
                }
                call(original[i].at("method"), params);
            }
        } catch (...) { replaying = previousReplay; throw; }
        replaying = previousReplay;
        commands = original; commandBytes = bytes; fixedStages = stages;
        if (!arm()) throw std::runtime_error("KiCad could not fit the paired vias here");
    }
    router->FixRoute(cursor, nullptr, false, false);
    if (!router->SwitchLayer(destination)) throw std::runtime_error("KiCad could not continue through the paired vias");
    router->Move(cursor, nullptr); blocked = false; previewCurrent = true;
    fixedStages.push_back({commands.size(), true});
    } catch (...) { const auto error = std::current_exception(); rebuild(originalState); std::rethrow_exception(error); }
}

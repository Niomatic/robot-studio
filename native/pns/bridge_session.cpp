#include "bridge_session.h"
#include <pns_arc.h>
#include <pns_line.h>

PNS::ITEM* BridgeSession::anchor(const Json& args, const VECTOR2I& at, int targetLayer) {
    const int layer = targetLayer >= 0 ? targetLayer : router->GetCurrentLayer();
    const std::string id = args.value("anchorId", "");
    if (id.empty()) return nullptr;
    PNS::ITEM* result = nullptr;
    if (id == "@native-checkpoint" && replaying) {
        for (const auto& [key, candidate] : frameAnchors) {
            if ((candidate->Net() == routeNet || mode == "differential" && host->DpCoupledNet(routeNet) == candidate->Net()) && candidate->Layers().Overlaps(layer) && candidate->Shape(layer)->Collide(at, 1)) { result = candidate; break; }
        }
    }
    if (const auto found = frameAnchors.find(id); found != frameAnchors.end()) result = found->second;
    else if (const auto found = host->anchors.find(id); found != host->anchors.end() && found->second->OfKind(PNS::ITEM::SOLID_T)) result = found->second;
    else for (const auto& [key, candidate] : frameAnchors) {
        const auto identity = host->identity(candidate);
        if (identity && identity->id == id && candidate->Layers().Overlaps(layer) && candidate->Shape(layer)->Collide(at, 1)) { result = candidate; break; }
    }
    if (!result) throw std::runtime_error("Unknown or removed routing anchor");
    if (!result->Layers().Overlaps(layer)) throw std::runtime_error("Activate the anchor's copper layer before routing");
    if (result->Net() != routeNet && !(mode == "differential" && host->DpCoupledNet(routeNet) == result->Net())) throw std::runtime_error("The anchor belongs to another net");
    if (!result->Shape(layer)->Collide(at, 1)) throw std::runtime_error("The anchor moved away from the requested point");
    return result;
}
bool BridgeSession::move(const Json& args) {
    if (!gesture.empty()) return moveDrag(args);
    if (!router->RoutingInProgress()) throw std::runtime_error("Start a route before moving it");
    cursor = BridgeHost::point(args.at("atNm"));
    const auto dimensions = BridgeHost::point(host->snapshot.at("sizeNm"));
    if (cursor.x < 0 || cursor.y < 0 || cursor.x > dimensions.x || cursor.y > dimensions.y) throw std::runtime_error("The route cursor is outside the board outline");
    PNS::ITEM* end = anchor(args, cursor);
    // The next native Move deletes its previous leaf preview node; keep endpoint intent alive.
    const bool volatileItem = end && end->Owner() != host->world && end->Owner() == router->Placer()->CurrentNode(true);
    volatileAnchor.reset(volatileItem ? end->Clone() : nullptr);
    endAnchor = volatileAnchor ? volatileAnchor.get() : end;
    endAnchorId = args.value("anchorId", "");
    const bool success = router->Move(cursor, endAnchor);
    blocked = !success || mode == "single" && router->Placer()->CurrentEnd() != cursor;
    if (mode.starts_with("tune-") && success) hasTuningPreview = true;
    previewCurrent = true;
    return !blocked;
}
Json BridgeSession::item(const PNS::ITEM* value) {
    const auto identity = host->identity(value);
    const auto linked = dynamic_cast<const PNS::LINKED_ITEM*>(value);
    if (!linked || !value->Net()) throw std::runtime_error("The router returned unowned copper");
    const auto net = static_cast<const HostNet*>(value->Net());
    Json result{{"id", "pns:" + std::to_string(linked->Uid())}, {"netId", net->id}};
    if (identity && !identity->sourceId.empty()) result["sourceId"] = identity->sourceId;
    if (value->OfKind(PNS::ITEM::SEGMENT_T)) {
        const auto trace = static_cast<const PNS::SEGMENT*>(value);
        result["layer"] = host->layers.at(trace->Layer()); result["widthNm"] = trace->Width();
        result["pointsNm"] = {{trace->Seg().A.x, trace->Seg().A.y}, {trace->Seg().B.x, trace->Seg().B.y}};
        if (!result.contains("sourceId") && mode.starts_with("tune-")) {
            const auto source = tuningSources.find(value->Net());
            if (source == tuningSources.end() || source->second.layer != trace->Layer() || source->second.width != trace->Width()) throw std::runtime_error("Native tuning changed the source net, layer or width");
            result["sourceId"] = source->second.id;
        }
    } else if (value->OfKind(PNS::ITEM::VIA_T)) {
        const auto via = static_cast<const PNS::VIA*>(value);
        result["atNm"] = {via->Pos().x, via->Pos().y}; result["drillNm"] = via->Drill(); result["diameterNm"] = via->Diameter(0);
    } else throw std::runtime_error("Native routing produced curved copper outside the canonical model");
    return result;
}
Json BridgeSession::state() {
    std::vector<PNS::ITEM*> removed, added, heads;
    router->GetUpdatedItems(removed, added, heads);
    if (mode.starts_with("tune-") && !hasTuningPreview) { removed.clear(); added.clear(); }
    std::set<PNS::ITEM*> all = host->copper();
    for (auto value : removed) all.erase(value);
    for (auto value : added) if (value->OfKind(PNS::ITEM::SEGMENT_T | PNS::ITEM::VIA_T | PNS::ITEM::ARC_T)) all.insert(value);
    Json traces = Json::array(), vias = Json::array(), preview = Json::array();
    frameAnchors.clear();
    std::set<std::string> ids;
    for (const auto value : all) {
        if (value->IsVirtual()) continue;
        Json geometry = item(value);
        if (!ids.insert(geometry.at("id").get<std::string>()).second) throw std::runtime_error("Native routing duplicated copper identity");
        frameAnchors[geometry.at("id").get<std::string>()] = value;
        (value->OfKind(PNS::ITEM::VIA_T) ? vias : traces).push_back(std::move(geometry));
    }
    for (const auto raw : heads) {
        std::unique_ptr<PNS::ITEM> value(raw);
        if (value->OfKind(PNS::ITEM::LINE_T)) {
            const auto line = static_cast<const PNS::LINE*>(value.get());
            if (line->Layer() < 0 || line->Layer() >= int(host->layers.size()) || mode.starts_with("tune-") && !hasTuningPreview || mode == "differential" && !previewCurrent) continue;
            if (line->CLine().ArcCount()) throw std::runtime_error("Rounded routing is outside the canonical model");
            Json points = Json::array(); for (const auto& point : line->CLine().CPoints()) points.push_back({point.x, point.y});
            preview.push_back({{"netId", static_cast<const HostNet*>(line->Net())->id}, {"layer", host->layers.at(line->Layer())}, {"widthNm", line->Width()}, {"pointsNm", points}});
            if (line->EndsWithVia()) { auto via = item(&line->Via()); if (ids.insert(via.at("id").get<std::string>()).second) vias.push_back(std::move(via)); }
        }
    }
    if (router->RoutingInProgress()) measureMode();
    Json result{{"status", blocked ? "blocked" : router->RoutingInProgress() ? "routing" : "idle"}, {"traces", traces}, {"vias", vias}, {"heads", preview}};
    if (router->RoutingInProgress()) {
        const int nativeLayer = router->GetCurrentLayer();
        const int layer = !gesture.empty() ? gestureLayer : nativeLayer;
        if (layer < 0 || layer >= int(host->layers.size())) throw std::runtime_error("The native router returned an invalid active copper layer");
        result["activeLayer"] = host->layers.at(layer);
    }
    if (!metrics.is_null()) result["metrics"] = metrics;
    if (!connections.is_null() && !router->RoutingInProgress()) result["connections"] = connections;
    return result;
}
void BridgeSession::rebuild(const Checkpoint& saved) {
    const bool previous = replaying; replaying = true;
    try {
        call("init", {{"snapshot", saved.snapshot}});
        for (const auto& command : saved.commands) call(command.at("method"), command.at("params"));
        commands = saved.commands; commandBytes = saved.bytes; replaying = previous;
    } catch (...) { replaying = previous; throw; }
}
Json BridgeSession::call(const std::string& method, const Json& args) {
    if (method == "hello") return {{"engine", "kicad-pns"}, {"version", "10.0.8"}, {"sourceCommit", "e432beac2668303194ba2040274f9e5efe773fc0"}, {"capabilities", {"single", "differential", "tune-length", "tune-pair", "tune-skew"}}, {"editing", {"slide", "drag"}}, {"keepouts", true}, {"netClasses", true}, {"state", {{"status", "idle"}, {"traces", Json::array()}, {"vias", Json::array()}, {"heads", Json::array()}}}};
    if (method == "measure") {
        if (router) throw std::runtime_error("Measure rounded copper in a separate native helper process");
        return {{"engine", "kicad-pns"}, {"version", "10.0.8"}, {"sourceCommit", "e432beac2668303194ba2040274f9e5efe773fc0"}, {"state", measureNativeBoard(args)}};
    }
    if (method == "restore") {
        if (!checkpoint) throw std::runtime_error("No native pre-finish checkpoint exists");
        const Checkpoint saved = *checkpoint;
        rebuild(saved); checkpoint = saved;
        return {{"engine", "kicad-pns"}, {"version", "10.0.8"}, {"sourceCommit", "e432beac2668303194ba2040274f9e5efe773fc0"}, {"state", state()}};
    }
    bool record = method != "init" && method != "status" && method != "checkpoint";
    if (method == "back" && !fixedStages.empty() && fixedStages.back().via) record = false;
    Json command{{"method", method}, {"params", args}};
    if (record && host && args.contains("anchorId")) {
        const std::string id = args.at("anchorId");
        if (const auto found = frameAnchors.find(id); found != frameAnchors.end()) {
            const auto identity = host->identity(found->second);
            command["params"]["anchorId"] = identity && !identity->id.empty() ? identity->id : "@native-checkpoint";
        }
    }
    const size_t bytes = record ? command.dump().size() : 0;
    if (record && (commands.size() >= 20000 || commandBytes + bytes > 8 * 1024 * 1024)) throw std::runtime_error("Finish or cancel this route before recording more native gesture events");
    if (method == "init") {
        router.reset(); volatileAnchor.reset(); frameAnchors.clear(); host = std::make_unique<BridgeHost>(args.at("snapshot")); router = std::make_unique<PNS::ROUTER>(); host->router = router.get(); router->SetInterface(host.get()); router->LoadSettings(&settings); router->SetMode(PNS::PNS_MODE_ROUTE_SINGLE); router->SyncWorld(); blocked = false; routeNet = nullptr; endAnchor = nullptr; previewCurrent = false; mode = "single"; metrics = nullptr; connections = nullptr;
        commands.clear(); commandBytes = 0; fixedStages.clear(); gesture.clear(); gestureLayer = -1;
        if (!replaying) checkpoint.reset();
    } else {
        if (!router) throw std::runtime_error("Initialize a native board session first");
        if (method == "start-drag") startDrag(args);
        else if (!gesture.empty() && (method == "via" || method == "back" || method == "flip" || method == "configure" || method == "start")) throw std::runtime_error("Finish or cancel this copper edit before changing routing tools");
        else if (method == "start") {
            if (router->RoutingInProgress()) throw std::runtime_error("Finish or cancel the active route first");
            routeNet = host->net(args.at("netId")); host->width = BridgeHost::integer(args.at("widthNm"));
            configureMode(args);
            host->checkWidth(routeNet, host->width);
            const std::string behavior = args.value("behavior", "shove"); angle = args.value("angle", "45");
            if (behavior != "shove" && behavior != "walkaround" && behavior != "highlight") throw std::runtime_error("Unknown native routing behavior");
            if (angle != "45" && angle != "orthogonal" && angle != "free") throw std::runtime_error("Unknown routing angle");
            if (mode == "differential" && angle != "45") throw std::runtime_error("Native differential routing supports 45-degree gateways");
            if (angle == "free" && behavior != "highlight") throw std::runtime_error("KiCad free-angle routing requires Highlight collisions mode");
            settings.SetMode(behavior == "shove" ? PNS::RM_Shove : behavior == "walkaround" ? PNS::RM_Walkaround : PNS::RM_MarkObstacles); settings.SetFreeAngleMode(angle == "free"); settings.SetAllowDRCViolations(false); settings.SetCornerMode(angle == "orthogonal" ? DIRECTION_45::CORNER_MODE::MITERED_90 : DIRECTION_45::CORNER_MODE::MITERED_45); settings.SetStartDiagonal(args.value("alternate", false));
            cursor = BridgeHost::point(args.at("atNm")); const int activeLayer = host->layer(args.at("layer"));
            PNS::ITEM* start = anchor(args, cursor, activeLayer);
            if (!start) throw std::runtime_error("Start native routing on a connected pad, track or via");
            if (mode.starts_with("tune-")) rememberTuningSources(start);
            rememberPairPads(start, true);
            PNS::SIZES_SETTINGS sizes; host->ImportSizes(sizes, start, routeNet, VECTOR2D(cursor)); router->UpdateSizes(sizes);
            if (!router->StartRouting(cursor, start, activeLayer)) throw std::runtime_error(router->FailureReason().ToStdString());
            if (mode.starts_with("tune-")) configureTuning(tuning);
            router->SetOrthoMode(false); blocked = false; previewCurrent = false;
        } else if (method == "move") move(args);
        else if (method == "fix") {
            if (!gesture.empty()) fixDrag(args);
            else {
            if (mode.starts_with("tune-") && !args.value("finish", false)) throw std::runtime_error("Finish the tuning preview as one checked operation");
            const bool current = previewCurrent && cursor == BridgeHost::point(args.at("atNm")) && endAnchorId == args.value("anchorId", "");
            if (!(current ? !blocked : move(args))) throw std::runtime_error("KiCad cannot reach this point without a rule violation");
            const bool finish = args.value("finish", false); const VECTOR2I before = router->Placer()->CurrentStart();
            if (mode == "differential" && !finish && endAnchor) throw std::runtime_error("Finish the pair when connecting existing copper");
            bool emptyHead = true;
            const auto currentTraces = router->Placer()->Traces();
            for (const auto value : currentTraces.CItems()) {
                const auto line = dynamic_cast<const PNS::LINE*>(value);
                if (!line || line->SegmentCount() || line->EndsWithVia()) emptyHead = false;
            }
            const bool hasFixedGeometry = router->Placer()->HasPlacedAnything();
            measureMode();
            if (finish) rememberPairPads(endAnchor, false);
            const bool ended = router->FixRoute(cursor, endAnchor, finish, false);
            previewCurrent = false;
            // Native Finish also commits a valid fixed tail when there is no new head segment.
            if (finish) { if (!ended && !(emptyHead && hasFixedGeometry)) throw std::runtime_error("KiCad rejected the final route geometry"); router->CommitRouting(); blocked = false; }
            else if (mode == "single" && !ended && router->Placer()->CurrentStart() == before) throw std::runtime_error("KiCad did not fix a new corner");
            else fixedStages.push_back({commands.size(), mode == "differential"});
            }
        } else if (method == "via") {
            if (mode.starts_with("tune-")) throw std::runtime_error("Finish or cancel tuning before changing layers");
            if (!router->RoutingInProgress()) throw std::runtime_error("Start a route before placing a via");
            if (router->Sizes().ViaDiameter() > 5000000) throw std::runtime_error("The member rules cannot share a through-via within the canonical 5 mm diameter limit");
            const int destination = host->layer(args.at("layer")), previous = router->GetCurrentLayer();
            if (previous == destination) throw std::runtime_error("Choose another copper layer for the via");
            if (mode == "differential") {
                placePairVia(destination);
            } else {
            const bool atStart = router->Placer()->CurrentStart() == cursor;
            bool throughAnchor = false;
            for (const auto& [id, value] : host->anchors) if (value->OfKind(PNS::ITEM::SOLID_T) && value->Net() == routeNet && value->Layers().Overlaps(destination) && value->Shape(previous)->Collide(cursor, 1)) throughAnchor = true;
            for (const auto& [id, value] : frameAnchors) if (value->OfKind(PNS::ITEM::VIA_T) && value->Net() == routeNet && static_cast<const PNS::VIA*>(value)->Pos() == cursor) throughAnchor = true;
            if (!(atStart && throughAnchor && router->SwitchLayer(destination))) {
                auto sizes = router->Sizes(); sizes.ClearLayerPairs(); sizes.AddLayerPair(previous, destination); router->UpdateSizes(sizes);
                if (!router->IsPlacingVia()) router->ToggleViaPlacement();
                router->Move(cursor, nullptr);
                const auto line = static_cast<PNS::LINE*>(router->Placer()->Traces()[0]);
                if (!line || !line->EndsWithVia() || line->Via().Pos() != cursor) throw std::runtime_error("KiCad could not fit a via here");
                router->FixRoute(cursor, nullptr, false, false);
                std::set<PNS::ITEM*> fixed;
                if (const auto node = router->Placer()->CurrentNode(true)) node->AllItemsInNet(routeNet, fixed, PNS::ITEM::VIA_T);
                bool placed = false; for (const auto value : fixed) if (static_cast<const PNS::VIA*>(value)->Pos() == cursor) placed = true;
                if (!placed) throw std::runtime_error("KiCad rejected the via geometry");
                // An empty-head via ends native placement; resume from its real committed anchor.
                router->CommitRouting();
                PNS::ITEM* via = nullptr;
                for (const auto value : host->copper()) if (value->OfKind(PNS::ITEM::VIA_T) && value->Net() == routeNet && static_cast<const PNS::VIA*>(value)->Pos() == cursor) via = value;
                if (!via || !router->StartRouting(cursor, via, destination)) throw std::runtime_error("KiCad could not continue from the through-via");
                router->SetOrthoMode(false);
            }
            router->Move(cursor, nullptr); blocked = false; previewCurrent = false;
            fixedStages.push_back({commands.size(), true});
            }
        } else if (method == "back") {
            if (!fixedStages.empty() && fixedStages.back().via) {
                // A zero-length native via has no independent undo stage; replay its exact prefix.
                const size_t count = fixedStages.back().commandCount;
                std::vector<Json> prefix(commands.begin(), commands.begin() + count);
                size_t prefixBytes = 0; for (const auto& value : prefix) prefixBytes += value.dump().size();
                const Checkpoint saved{host->snapshot, std::move(prefix), prefixBytes};
                rebuild(saved);
            } else {
                const auto point = router->UndoLastSegment();
                if (router->IsPlacingVia()) router->ToggleViaPlacement();
                if (point) cursor = *point;
                if (router->RoutingInProgress()) router->Move(cursor, nullptr);
                if (!fixedStages.empty()) fixedStages.pop_back();
            }
            blocked = false; previewCurrent = false;
        }
        else if (method == "flip") { if (mode.starts_with("tune-")) flipTuning(); else { router->FlipPosture(); if (router->RoutingInProgress()) router->Move(cursor, nullptr); blocked = false; } previewCurrent = false; }
        else if (method == "cancel") { const auto original = host->snapshot; call("init", {{"snapshot", original}}); }
        else if (method == "configure") {
            if (mode.starts_with("tune-")) { configureTuning(args.at("tuning")); const bool moved = router->Move(cursor, nullptr); if (moved) hasTuningPreview = true; blocked = !moved; previewCurrent = false; }
            else {
            if (args.contains("behavior") || args.contains("angle") || args.contains("alternate")) throw std::runtime_error("Change behavior or angle before starting the route");
            if (args.contains("widthNm")) { const int value = BridgeHost::integer(args.at("widthNm")); host->checkWidth(routeNet, value); if (host->positive) { host->checkWidth(host->positive, value); host->checkWidth(host->negative, value); } host->width = value; auto sizes = router->Sizes(); sizes.SetTrackWidth(host->width); sizes.SetDiffPairWidth(host->width); router->UpdateSizes(sizes); if (router->RoutingInProgress()) router->Move(cursor, nullptr); previewCurrent = false; }
            }
        } else if (method == "checkpoint") {
            if (!router->RoutingInProgress()) throw std::runtime_error("Only an active route can be checkpointed");
            checkpoint = Checkpoint{host->snapshot, commands, commandBytes};
        } else if (method != "status") throw std::runtime_error("Unknown native routing operation");
    }
    Json result{{"engine", "kicad-pns"}, {"version", "10.0.8"}, {"sourceCommit", "e432beac2668303194ba2040274f9e5efe773fc0"}, {"state", state()}};
    if (record) { commands.push_back(std::move(command)); commandBytes += bytes; }
    return result;
}

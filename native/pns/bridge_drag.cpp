#include "bridge_session.h"
#include <pns_drag_algo.h>
#include <pns_segment.h>

void BridgeSession::startDrag(const Json& args) {
    if (router->RoutingInProgress()) throw std::runtime_error("Finish or cancel the active gesture first");
    const std::string kind = args.at("kind");
    if (kind != "slide" && kind != "drag") throw std::runtime_error("Unknown native copper editing gesture");
    routeNet = host->net(args.at("netId")); gestureLayer = host->layer(args.at("layer")); cursor = BridgeHost::point(args.at("atNm"));
    PNS::ITEM* item = anchor(args, cursor, gestureLayer);
    if (!item || !item->OfKind(PNS::ITEM::SEGMENT_T | PNS::ITEM::VIA_T)) throw std::runtime_error("Edit one existing track segment or through-via");
    const bool via = item->OfKind(PNS::ITEM::VIA_T);
    if (via && kind == "slide") throw std::runtime_error("Slide is available for track segments; use Drag for a via");
    const bool free = !via && kind == "drag";
    const std::string behavior = args.value("behavior", free ? "highlight" : "shove");
    if (behavior != "shove" && behavior != "walkaround" && behavior != "highlight") throw std::runtime_error("Unknown native dragging behavior");
    if (free && behavior != "highlight") throw std::runtime_error("Native free-angle Drag uses Highlight collisions; use Slide for shoving");
    settings.SetMode(behavior == "shove" ? PNS::RM_Shove : behavior == "walkaround" ? PNS::RM_Walkaround : PNS::RM_MarkObstacles);
    settings.SetAllowDRCViolations(false); settings.SetFreeAngleMode(free);
    host->positive = nullptr; host->negative = nullptr; mode = "single"; metrics = nullptr; connections = nullptr;
    host->width = via ? static_cast<const HostNet*>(routeNet)->preferred : static_cast<const PNS::SEGMENT*>(item)->Width();
    PNS::SIZES_SETTINGS sizes; host->ImportSizes(sizes, item, routeNet, VECTOR2D(cursor)); router->UpdateSizes(sizes);
    const int dragMode = free ? PNS::DM_ANY | PNS::DM_FREE_ANGLE : PNS::DM_ANY;
    if (!router->StartDragging(cursor, item, dragMode)) throw std::runtime_error(router->FailureReason().IsEmpty() ? "KiCad could not start this copper edit" : router->FailureReason().ToStdString());
    gesture = kind; blocked = false; previewCurrent = false;
}

bool BridgeSession::moveDrag(const Json& args) {
    if (gesture.empty() || !router->RoutingInProgress()) throw std::runtime_error("Start a native copper edit before moving it");
    if (args.contains("anchorId") && !args.at("anchorId").is_null()) throw std::runtime_error("Dragging uses a cursor position, not a new connection anchor");
    const VECTOR2I at = BridgeHost::point(args.at("atNm")), bounds = BridgeHost::point(host->snapshot.at("sizeNm"));
    if (at.x < 0 || at.y < 0 || at.x > bounds.x || at.y > bounds.y) throw std::runtime_error("The drag cursor is outside the board outline");
    cursor = at;
    const bool moved = router->Move(cursor, nullptr);
    bool valid = false; router->GetDragger()->GetForceMarkObstaclesMode(&valid);
    blocked = !moved || !valid; previewCurrent = true; return !blocked;
}

void BridgeSession::fixDrag(const Json& args) {
    if (!args.value("finish", false)) throw std::runtime_error("Finish a copper edit as one checked preview");
    if (!(previewCurrent && cursor == BridgeHost::point(args.at("atNm")) ? !blocked : moveDrag(args))) throw std::runtime_error("KiCad cannot fix the current copper edit without a violation");
    if (!router->FixRoute(cursor, nullptr, true, false)) throw std::runtime_error("KiCad rejected the copper edit");
    // DRAGGER::FixRoute already commits its node; stopping avoids a second commit.
    router->StopRouting(); blocked = false; previewCurrent = false;
}

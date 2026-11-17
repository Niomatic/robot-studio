#include "bridge_host.h"
#include <geometry/shape_circle.h>
#include <geometry/shape_rect.h>
#include <geometry/shape_segment.h>
#include <geometry/shape_simple.h>
#include <pad.h>
#include <pcb_track.h>
#include <zone.h>
#include <pns_line.h>
#include <pns_itemset.h>

int BridgeHost::integer(const Json& value) {
    if (!value.is_number_integer()) throw std::runtime_error("Geometry must contain integer nanometres");
    const auto number = value.get<int64_t>();
    if (number < -1400000000 || number > 1400000000) throw std::runtime_error("Geometry exceeds the native PNS signed-coordinate range");
    return int(number);
}
VECTOR2I BridgeHost::point(const Json& value) {
    if (!value.is_array() || value.size() != 2) throw std::runtime_error("A native point needs two integer coordinates");
    return { integer(value.at(0)), integer(value.at(1)) };
}
BridgeHost::BridgeHost(Json source) : snapshot(std::move(source)) {
    const VECTOR2I board = point(snapshot.at("sizeNm"));
    if (board.x < 5000000 || board.y < 5000000 || board.x > 1000000000 || board.y > 1000000000) throw std::runtime_error("The native board must be 5 to 1000 mm per side");
    double minX = 0, minY = 0, maxX = board.x, maxY = board.y;
    auto include = [&](const Json& value, double radius) { const VECTOR2I at = point(value); minX = std::min(minX, at.x - radius); minY = std::min(minY, at.y - radius); maxX = std::max(maxX, at.x + radius); maxY = std::max(maxY, at.y + radius); };
    for (const auto& pad : snapshot.at("pads")) { const VECTOR2I size = point(pad.at("sizeNm")); if (size.x <= 0 || size.y <= 0) throw std::runtime_error("Pad dimensions must be positive"); include(pad.at("atNm"), std::hypot(double(size.x), double(size.y)) / 2); }
    for (const auto& hole : snapshot.at("holes")) include(hole.at("atNm"), integer(hole.at("diameterNm")) / 2.0);
    for (const auto& trace : snapshot.at("traces")) for (const auto& at : trace.at("pointsNm")) include(at, integer(trace.at("widthNm")) / 2.0);
    for (const auto& via : snapshot.at("vias")) include(via.at("atNm"), integer(via.at("diameterNm")) / 2.0);
    // KiCad's vector differences and diagonal lengths must fit signed integer coordinates.
    if (minX < -1500000000 || minY < -1500000000 || maxX > 1500000000 || maxY > 1500000000 || std::hypot(maxX - minX + 20000000, maxY - minY + 20000000) > 2000000000) throw std::runtime_error("Board geometry exceeds the native router's safe coordinate extent");
    layers = snapshot.at("layers").get<std::vector<std::string>>();
    // Even copper counts from 2 to 10 (brief 156): PNS layer k is In<k>.Cu, so the mapping below holds for any of them.
    if (layers.size() < 2 || layers.size() > 10 || layers.size() % 2) throw std::runtime_error("The native model supports an even number of copper layers from 2 to 10");
    if (snapshot.contains("layerZNm")) { for (const auto& z : snapshot.at("layerZNm")) layerZ.push_back(integer(z)); if (layerZ.size() != layers.size() || !std::is_sorted(layerZ.begin(), layerZ.end())) throw std::runtime_error("Invalid copper layer heights"); }
    clearance = integer(snapshot.at("rules").at("clearanceNm")); edgeClearance = integer(snapshot.at("rules").at("edgeClearanceNm"));
    drill = integer(snapshot.at("rules").at("viaDrillNm")); diameter = integer(snapshot.at("rules").at("viaDiameterNm"));
    int code = 1;
    for (const auto& value : snapshot.at("nets")) {
        auto data = std::make_unique<HostNet>(); data->id = value.at("id"); data->name = value.at("name");
        data->minimum = integer(value.at("minWidthNm")); data->preferred = integer(value.value("preferredWidthNm", Json(data->minimum))); data->maximum = integer(value.value("maxWidthNm", Json(10000000)));
        data->clearance = integer(value.value("clearanceNm", Json(clearance))); data->drill = integer(value.value("viaDrillNm", Json(drill))); data->diameter = integer(value.value("viaDiameterNm", Json(diameter)));
        if (data->minimum < 100000 || data->maximum > 10000000 || data->minimum > data->preferred || data->preferred > data->maximum || data->clearance < 100000 || data->clearance > 5000000 || data->drill < 200000 || data->diameter < data->drill + 200000 || data->diameter > 5000000) throw std::runtime_error("Invalid resolved native net-class dimensions");
        data->code = code++; if (!nets.emplace(data->id, std::move(data)).second) throw std::runtime_error("Native net identities repeat");
    }
}
int BridgeHost::layer(const std::string& name) const { const auto found = std::find(layers.begin(), layers.end(), name); if (found == layers.end()) throw std::runtime_error("Copper layer is not enabled"); return int(found - layers.begin()); }
PNS::NET_HANDLE BridgeHost::net(const std::string& id) const { const auto found = nets.find(id); if (found == nets.end()) throw std::runtime_error("Unknown native net identity"); return found->second.get(); }
int BridgeHost::maxClearance() const { int value = std::max({clearance, edgeClearance, pairGap, pairViaGap}); for (const auto& [id, member] : nets) value = std::max(value, member->clearance); return value; }
void BridgeHost::checkWidth(PNS::NET_HANDLE selected, int value) const { const auto member = static_cast<const HostNet*>(selected); if (!member || value < member->minimum || value > member->maximum) throw std::runtime_error("Trace width is outside this net's minimum or maximum"); }
void BridgeHost::configurePair(const Json& pair, PNS::NET_HANDLE selected) {
    positive = net(pair.at("positiveNetId")); negative = net(pair.at("negativeNetId"));
    if (positive == negative || (selected != positive && selected != negative)) throw std::runtime_error("A pair needs two distinct real nets including the selected net");
    pairGap = integer(pair.at("gapNm")); pairViaGap = integer(pair.at("viaGapNm"));
    if (pairGap <= 0 || pairViaGap <= 0) throw std::runtime_error("Pair gaps must be positive");
    if (world) world->SetMaxClearance(maxClearance());
}
const HostIdentity* BridgeHost::identity(const PNS::ITEM* item) const { const auto found = identities.find(item->GetSourceItem() ? item->GetSourceItem() : item->Parent()); return found == identities.end() ? nullptr : &found->second; }

void BridgeHost::SyncWorld(PNS::NODE* node) {
    world = node; anchors.clear(); parents.clear(); identities.clear(); ClearCaches();
    node->SetRuleResolver(this); node->SetMaxClearance(maxClearance());
    const PNS_LAYER_RANGE all(0, int(layers.size()) - 1);
    auto add = [&](PNS::ITEM* item, std::unique_ptr<BOARD_ITEM> parent, const std::string& id, const std::string& sourceId = "", bool boundary = false, bool hole = false) {
        item->SetParent(parent.get()); item->SetSourceItem(parent.get());
        identities[parent.get()] = { id, sourceId, boundary, hole };
        // Committing a private via can replace copper; only fixed solids keep source pointers.
        if (item->OfKind(PNS::ITEM::SOLID_T)) anchors[id] = item;
        parents.push_back(std::move(parent));
        if (item->OfKind(PNS::ITEM::SEGMENT_T)) node->Add(std::unique_ptr<PNS::SEGMENT>(static_cast<PNS::SEGMENT*>(item)));
        else if (item->OfKind(PNS::ITEM::VIA_T)) node->Add(std::unique_ptr<PNS::VIA>(static_cast<PNS::VIA*>(item)));
        else node->Add(std::unique_ptr<PNS::SOLID>(static_cast<PNS::SOLID*>(item)));
    };
    for (const auto& value : snapshot.at("traces")) {
        auto item = new PNS::SEGMENT(SEG(point(value.at("pointsNm").at(0)), point(value.at("pointsNm").at(1))), net(value.at("netId")));
        item->SetWidth(integer(value.at("widthNm"))); item->SetLayer(layer(value.at("layer")));
        auto parent = std::make_unique<PCB_TRACK>(); parent->kind = PCB_TRACE_T; parent->net = item->Net();
        add(item, std::move(parent), value.at("id"), value.value("sourceId", value.at("id").get<std::string>()));
    }
    for (const auto& value : snapshot.at("vias")) {
        auto item = new PNS::VIA(point(value.at("atNm")), all, integer(value.at("diameterNm")), integer(value.at("drillNm")), net(value.at("netId")));
        auto parent = std::make_unique<PCB_VIA>(); parent->kind = PCB_VIA_T; parent->net = item->Net(); parent->position = item->Pos(); parent->diameter = item->Diameter(0);
        add(item, std::move(parent), value.at("id"), value.value("sourceId", value.at("id").get<std::string>()));
    }
    for (const auto& value : snapshot.at("pads")) {
        const VECTOR2I at = point(value.at("atNm")), size = point(value.at("sizeNm"));
        const std::string shape = value.at("shape");
        std::unique_ptr<SHAPE> geometry;
        if (shape == "circle") geometry = std::make_unique<SHAPE_CIRCLE>(VECTOR2I(0, 0), size.x / 2);
        else if (shape == "oval") {
            const int radius = std::min(size.x, size.y) / 2;
            VECTOR2I offset = size.x >= size.y ? VECTOR2I((size.x - 2 * radius) / 2, 0) : VECTOR2I(0, (size.y - 2 * radius) / 2);
            geometry = std::make_unique<SHAPE_SEGMENT>(-offset, offset, 2 * radius);
        } else if (shape == "rect") {
            SHAPE_LINE_CHAIN polygon;
            polygon.Append(-size.x / 2, -size.y / 2); polygon.Append(size.x / 2, -size.y / 2); polygon.Append(size.x / 2, size.y / 2); polygon.Append(-size.x / 2, size.y / 2); polygon.SetClosed(true);
            geometry = std::make_unique<SHAPE_SIMPLE>(polygon);
        }
        else throw std::runtime_error("Unsupported pad shape");
        const double rotation = value.at("rotation").get<double>();
        geometry->Rotate(EDA_ANGLE(-rotation, DEGREES_T), VECTOR2I(0, 0));
        auto item = new PNS::SOLID(); item->SetShape(geometry.release()); item->SetPos(at); item->SetLayers(all); item->SetOrientation(EDA_ANGLE(-rotation, DEGREES_T));
        item->SetNet(value.at("netId").is_null() ? nullptr : net(value.at("netId")));
        item->SetHole(PNS::HOLE::MakeCircularHole(at, integer(value.at("drillNm")) / 2, all));
        auto parent = std::make_unique<PAD>(); parent->kind = PCB_PAD_T; parent->net = item->Net();
        parent->position = at; parent->polygon = std::make_shared<SHAPE_POLY_SET>(); item->Shape(0)->TransformToPolygon(*parent->polygon, 1000, ERROR_INSIDE);
        add(item, std::move(parent), value.at("id"));
    }
    for (const auto& value : snapshot.at("holes")) {
        const VECTOR2I at = point(value.at("atNm"));
        auto item = new PNS::SOLID(); item->SetShape(new SHAPE_CIRCLE(VECTOR2I(0, 0), integer(value.at("diameterNm")) / 2)); item->SetPos(at); item->SetLayers(all); item->SetRoutable(false);
        auto parent = std::make_unique<PAD>(); parent->kind = PCB_PAD_T; parent->attribute = PAD_ATTRIB::NPTH;
        add(item, std::move(parent), value.at("id"), "", false, true);
    }
    syncKeepouts();
    const VECTOR2I size = point(snapshot.at("sizeNm"));
    const int margin = 10000000;
    const std::vector<BOX2I> edges = { BOX2I(VECTOR2I(-margin, -margin), VECTOR2I(margin, size.y + 2 * margin)), BOX2I(VECTOR2I(size.x, -margin), VECTOR2I(margin, size.y + 2 * margin)), BOX2I(VECTOR2I(0, -margin), VECTOR2I(size.x, margin)), BOX2I(VECTOR2I(0, size.y), VECTOR2I(size.x, margin)) };
    int edge = 0;
    for (const auto& bounds : edges) { auto item = new PNS::SOLID(); item->SetShape(new SHAPE_RECT(bounds)); item->SetLayers(all); item->SetRoutable(false); auto parent = std::make_unique<ZONE>(); parent->kind = PCB_ZONE_T; add(item, std::move(parent), "edge:" + std::to_string(edge++), "", true); }
}
std::set<PNS::ITEM*> BridgeHost::copper() const { std::set<PNS::ITEM*> result; for (const auto& [id, value] : nets) world->AllItemsInNet(value.get(), result, PNS::ITEM::SEGMENT_T | PNS::ITEM::VIA_T | PNS::ITEM::ARC_T); return result; }
bool BridgeHost::ImportSizes(PNS::SIZES_SETTINGS& sizes, PNS::ITEM*, PNS::NET_HANDLE routeNet, VECTOR2D) {
    const auto selected = static_cast<const HostNet*>(routeNet);
    const auto other = static_cast<const HostNet*>(DpCoupledNet(routeNet));
    sizes.SetClearance(selected ? selected->clearance : clearance); sizes.SetMinClearance(selected ? selected->clearance : clearance);
    sizes.SetTrackWidth(width); sizes.SetDiffPairWidth(width); sizes.SetDiffPairGap(pairGap); sizes.SetDiffPairViaGapSameAsTraceGap(false); sizes.SetDiffPairViaGap(pairViaGap);
    sizes.SetBoardMinTrackWidth(selected ? selected->minimum : width);
    const int viaDrill = std::max(selected ? selected->drill : drill, other ? other->drill : 0);
    const int copperMargin = std::max(selected ? selected->diameter - selected->drill : diameter - drill, other ? other->diameter - other->drill : 0);
    sizes.SetViaDiameter(std::max({selected ? selected->diameter : diameter, other ? other->diameter : 0, viaDrill + copperMargin})); sizes.SetViaDrill(viaDrill);
    sizes.ClearLayerPairs(); sizes.AddLayerPair(0, int(layers.size()) - 1); return true;
}
int BridgeHost::Clearance(const PNS::ITEM* a, const PNS::ITEM* b, bool) {
    const auto left = a ? identity(a) : nullptr, right = b ? identity(b) : nullptr;
    if (left && left->boundary || right && right->boundary) return edgeClearance;
    const auto netA = a ? static_cast<const HostNet*>(a->Net()) : nullptr, netB = b ? static_cast<const HostNet*>(b->Net()) : nullptr;
    const int value = std::max(netA ? netA->clearance : clearance, netB ? netB->clearance : clearance);
    if (positive && a && b && a->Net() != b->Net() && DpCoupledNet(a->Net()) == b->Net()) {
        const bool viaA = a->OfKind(PNS::ITEM::VIA_T) || a->ParentPadVia() && a->ParentPadVia()->OfKind(PNS::ITEM::VIA_T);
        const bool viaB = b->OfKind(PNS::ITEM::VIA_T) || b->ParentPadVia() && b->ParentPadVia()->OfKind(PNS::ITEM::VIA_T);
        const int coupled = std::min(value, viaA || viaB ? pairViaGap : pairGap);
        // Pair copper exceptions do not reduce the separate physical hole clearance.
        return a->OfKind(PNS::ITEM::HOLE_T) || b->OfKind(PNS::ITEM::HOLE_T) ? std::max(clearance, coupled) : coupled;
    }
    return value;
}
bool BridgeHost::IsKeepout(const PNS::ITEM* obstacle, const PNS::ITEM* other, bool* enforce) {
    const auto value = identity(obstacle);
    *enforce = value && value->boundary;
    if (!value || !value->keepout) return *enforce;
    if (other && other->ParentPadVia()) other = other->ParentPadVia();
    *enforce = other && (value->tracks && other->OfKind(PNS::ITEM::LINE_T | PNS::ITEM::SEGMENT_T | PNS::ITEM::ARC_T)
        || value->vias && other->OfKind(PNS::ITEM::VIA_T) || value->pads && other->OfKind(PNS::ITEM::SOLID_T));
    return true;
}
bool BridgeHost::QueryConstraint(PNS::CONSTRAINT_TYPE type, const PNS::ITEM* a, const PNS::ITEM* b, int, PNS::CONSTRAINT* result) {
    const auto member = a ? static_cast<const HostNet*>(a->Net()) : nullptr;
    int value = Clearance(a, b), preferred = -1, maximum = std::numeric_limits<int>::max();
    if (type == PNS::CONSTRAINT_TYPE::CT_WIDTH) { value = member ? member->minimum : width; preferred = member ? member->preferred : width; maximum = member ? member->maximum : 10000000; }
    else if (type == PNS::CONSTRAINT_TYPE::CT_DIFF_PAIR_GAP) value = pairGap;
    else if (type == PNS::CONSTRAINT_TYPE::CT_VIA_DIAMETER) value = member ? member->diameter : diameter;
    else if (type == PNS::CONSTRAINT_TYPE::CT_VIA_HOLE) value = member ? member->drill : drill;
    result->m_Type = type; result->m_Value.SetMin(value); result->m_Value.SetOpt(preferred < 0 ? value : preferred); result->m_Value.SetMax(maximum); result->m_Allowed = true; result->m_IsTimeDomain = false; result->m_RuleName = "Robot Studio resolved net rules"; return true;
}
const SHAPE_LINE_CHAIN& BridgeHost::HullCache(const PNS::ITEM* item, int gap, int thickness, int layer) { std::lock_guard lock(hullMutex); auto key = std::make_tuple(item, gap, thickness, layer); auto found = hulls.find(key); if (found == hulls.end()) found = hulls.emplace(key, item->Hull(gap, thickness, layer)).first; return found->second; }

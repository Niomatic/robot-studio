#pragma once
#include <map>
#include <memory>
#include <mutex>
#include <set>
#include <tuple>
#include <nlohmann/json.hpp>
#include <pns_router.h>
#include <pns_solid.h>
#include <pns_segment.h>
#include <pns_via.h>
#include <pns_debug_decorator.h>
#include <board_item.h>

using Json = nlohmann::json;
struct HostNet { std::string id, name; int code, minimum, preferred, maximum, clearance, drill, diameter; };
struct HostIdentity { std::string id, sourceId; bool boundary = false, hole = false, keepout = false, tracks = false, vias = false, pads = false; };

class BridgeHost : public PNS::ROUTER_IFACE, public PNS::RULE_RESOLVER {
public:
    Json snapshot;
    PNS::ROUTER* router = nullptr;
    PNS::NODE* world = nullptr;
    std::map<std::string, std::unique_ptr<HostNet>> nets;
    std::map<const BOARD_ITEM*, HostIdentity> identities;
    std::map<std::string, PNS::ITEM*> anchors;
    std::vector<std::unique_ptr<BOARD_ITEM>> parents;
    std::vector<std::string> layers;
    int clearance = 200000, edgeClearance = 500000;
    int width = 250000, drill = 400000, diameter = 800000;
    PNS::NET_HANDLE positive = nullptr, negative = nullptr;
    int pairGap = 200000, pairViaGap = 200000;
    std::vector<int> layerZ;
    std::map<PNS::NET_HANDLE, long long> pathLengths;
    PNS::DEBUG_DECORATOR debug;
    std::map<std::tuple<const PNS::ITEM*, int, int, int>, SHAPE_LINE_CHAIN> hulls;
    std::mutex hullMutex;

    explicit BridgeHost(Json source);
    static int integer(const Json& value);
    static VECTOR2I point(const Json& value);
    int layer(const std::string& name) const;
    PNS::NET_HANDLE net(const std::string& id) const;
    int maxClearance() const;
    void checkWidth(PNS::NET_HANDLE, int) const;
    void configurePair(const Json&, PNS::NET_HANDLE);
    const HostIdentity* identity(const PNS::ITEM* item) const;
    std::set<PNS::ITEM*> copper() const;
    void SyncWorld(PNS::NODE* node) override;
    void syncKeepouts();
    void AddItem(PNS::ITEM*) override {}
    void UpdateItem(PNS::ITEM*) override {}
    void RemoveItem(PNS::ITEM*) override {}
    bool IsAnyLayerVisible(const PNS_LAYER_RANGE&) const override { return true; }
    bool IsItemVisible(const PNS::ITEM*) const override { return true; }
    bool IsFlashedOnLayer(const PNS::ITEM* item, int value) const override { return item->Layers().Overlaps(value); }
    bool IsFlashedOnLayer(const PNS::ITEM* item, const PNS_LAYER_RANGE& value) const override { return item->Layers().Overlaps(value); }
    bool IsPNSCopperLayer(int value) const override { return value >= 0 && value < int(layers.size()); }
    void DisplayItem(const PNS::ITEM*, int, bool = false, int = 0) override {}
    void DisplayPathLine(const SHAPE_LINE_CHAIN&, int) override {}
    void DisplayRatline(const SHAPE_LINE_CHAIN&, PNS::NET_HANDLE) override {}
    void HideItem(PNS::ITEM*) override {}
    void Commit() override {}
    bool ImportSizes(PNS::SIZES_SETTINGS&, PNS::ITEM*, PNS::NET_HANDLE, VECTOR2D) override;
    int StackupHeight(int a, int b) const override { if (layerZ.empty()) throw std::runtime_error("Layer heights are required for path length across vias"); return std::abs(layerZ.at(a) - layerZ.at(b)); }
    void EraseView() override {}
    int GetNetCode(PNS::NET_HANDLE value) const override { return value ? static_cast<HostNet*>(value)->code : 0; }
    wxString GetNetName(PNS::NET_HANDLE value) const override { return value ? wxString::FromUTF8(static_cast<HostNet*>(value)->name) : wxString(); }
    void UpdateNet(PNS::NET_HANDLE) override {}
    PNS::NET_HANDLE GetOrphanedNetHandle() override { return nullptr; }
    PNS::NODE* GetWorld() const override { return world; }
    PNS::RULE_RESOLVER* GetRuleResolver() override { return this; }
    PNS::DEBUG_DECORATOR* GetDebugDecorator() override { return &debug; }
    long long CalculateRoutedPathLength(const PNS::ITEM_SET&, const PNS::SOLID*, const PNS::SOLID*, const NETCLASS*) override;
    // Length-domain placers collect this unused diagnostic; time-domain tuning is rejected.
    int64_t CalculateRoutedPathDelay(const PNS::ITEM_SET&, const PNS::SOLID*, const PNS::SOLID*, const NETCLASS*) override { return 0; }
    int64_t CalculateLengthForDelay(int64_t, int, bool, int, int, const NETCLASS*) override { throw std::runtime_error("Delay tuning is outside this single-track bridge"); }
    int64_t CalculateDelayForShapeLineChain(const SHAPE_LINE_CHAIN&, int, bool, int, int, const NETCLASS*) override { throw std::runtime_error("Delay tuning is outside this single-track bridge"); }
    PCB_LAYER_ID GetBoardLayerFromPNSLayer(int value) const override { return value == 0 ? F_Cu : value == int(layers.size()) - 1 ? B_Cu : static_cast<PCB_LAYER_ID>(2 * value + 2); }
    int GetPNSLayerFromBoardLayer(PCB_LAYER_ID value) const override { if (value == F_Cu) return 0; if (value == B_Cu) return int(layers.size()) - 1; return (int(value) - 2) / 2; }
    int Clearance(const PNS::ITEM*, const PNS::ITEM*, bool = true) override;
    PNS::NET_HANDLE DpCoupledNet(PNS::NET_HANDLE value) override { return value == positive ? negative : value == negative ? positive : nullptr; }
    int DpNetPolarity(PNS::NET_HANDLE value) override { return value == positive && positive ? 1 : value == negative && negative ? -1 : 0; }
    bool DpNetPair(const PNS::ITEM* item, PNS::NET_HANDLE& p, PNS::NET_HANDLE& n) override { if (!item || !DpCoupledNet(item->Net())) return false; p = positive; n = negative; return true; }
    int NetCode(PNS::NET_HANDLE value) override { return GetNetCode(value); }
    wxString NetName(PNS::NET_HANDLE value) override { return GetNetName(value); }
    bool IsInNetTie(const PNS::ITEM*) override { return false; }
    bool IsNetTieExclusion(const PNS::ITEM*, const VECTOR2I&, const PNS::ITEM*) override { return false; }
    bool IsDrilledHole(const PNS::ITEM* item) override { return item->OfKind(PNS::ITEM::HOLE_T); }
    bool IsNonPlatedSlot(const PNS::ITEM*) override { return false; }
    bool IsKeepout(const PNS::ITEM*, const PNS::ITEM*, bool*) override;
    bool QueryConstraint(PNS::CONSTRAINT_TYPE, const PNS::ITEM*, const PNS::ITEM*, int, PNS::CONSTRAINT*) override;
    void ClearCaches() override { std::lock_guard lock(hullMutex); hulls.clear(); }
    const SHAPE_LINE_CHAIN& HullCache(const PNS::ITEM*, int, int, int) override;
};
Json measureNativeBoard(const Json&);

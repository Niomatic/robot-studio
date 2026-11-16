#pragma once
#include "bridge_host.h"
#include <pns_placement_algo.h>

class BridgeSession {
    std::unique_ptr<BridgeHost> host;
    PNS::ROUTING_SETTINGS settings{nullptr, "robot-studio"};
    std::unique_ptr<PNS::ROUTER> router;
    VECTOR2I cursor;
    PNS::NET_HANDLE routeNet = nullptr;
    bool blocked = false;
    std::string angle = "45";
    std::string mode = "single";
    std::string gesture;
    int gestureLayer = -1;
    Json metrics;
    Json tuning;
    bool hasTuningPreview = false;
    bool tuningConfigured = false;
    std::map<PNS::NET_HANDLE, std::string> pairStartPads;
    Json connections;
    struct TuningSource { std::string id; int layer, width; };
    std::map<PNS::NET_HANDLE, TuningSource> tuningSources;
    std::map<std::string, PNS::ITEM*> frameAnchors;
    std::unique_ptr<PNS::ITEM> volatileAnchor;
    PNS::ITEM* endAnchor = nullptr;
    std::string endAnchorId;
    bool previewCurrent = false;
    std::vector<Json> commands;
    size_t commandBytes = 0;
    struct Checkpoint { Json snapshot; std::vector<Json> commands; size_t bytes; };
    std::optional<Checkpoint> checkpoint;
    struct FixedStage { size_t commandCount; bool via; };
    std::vector<FixedStage> fixedStages;
    bool replaying = false;
    void rebuild(const Checkpoint&);
    void configureMode(const Json&);
    void configureTuning(const Json&);
    void rememberTuningSources(PNS::ITEM*);
    void rememberPairPads(PNS::ITEM*, bool);
    void flipTuning();
    void placePairVia(int);
    void measureMode();
    void startDrag(const Json&);
    bool moveDrag(const Json&);
    void fixDrag(const Json&);
    PNS::ITEM* anchor(const Json&, const VECTOR2I&, int layer = -1);
    bool move(const Json&);
    Json state();
    Json item(const PNS::ITEM*);
public:
    Json call(const std::string& method, const Json& params);
};

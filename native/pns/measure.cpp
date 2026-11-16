#include "bridge_host.h"
#include <pns_topology.h>
#include <pns_diff_pair.h>
#include <pns_line.h>

Json measureNativeBoard(const Json& args) {
    BridgeHost host(args.at("snapshot")); PNS::NODE world; host.SyncWorld(&world);
    const auto net = host.net(args.at("netId"));
    const std::string mode = args.at("mode"), id = args.value("anchorId", "");
    const auto at = BridgeHost::point(args.at("atNm"));
    const bool pairMode = mode == "differential" || mode == "tune-pair" || mode == "tune-skew";
    if (!pairMode && mode != "tune-length") throw std::runtime_error("Unknown native measurement mode");
    if (pairMode) host.configurePair(args.at("pair"), net);
    PNS::ITEM* selected = nullptr;
    for (const auto item : host.copper()) {
        const auto identity = host.identity(item);
        if (item->Net() == net && item->OfKind(PNS::ITEM::SEGMENT_T) && (id.empty() || identity && identity->id == id) && item->Shape(item->Layer())->Collide(at, 1)) { selected = item; break; }
    }
    if (!selected) throw std::runtime_error("The rounded native measurement anchor is not on the selected track");
    PNS::TOPOLOGY topology(&world, &host);
    auto length = [&](PNS::ITEM* item) {
        PNS::SOLID* first = nullptr; PNS::SOLID* last = nullptr;
        const auto path = topology.AssembleTuningPath(&host, item, &first, &last);
        if (path.Empty()) throw std::runtime_error("The native measurement path is empty");
        return host.CalculateRoutedPathLength(path, first, last, nullptr);
    };
    Json metrics{{"mode", mode}};
    long long measured;
    if (pairMode) {
        PNS::DIFF_PAIR pair;
        bool coupled = topology.AssembleDiffPair(selected, pair);
        if (!coupled) {
            // A new meander leg need not be parallel to its companion; follow its actual line.
            const auto line = world.AssembleLine(static_cast<PNS::LINKED_ITEM*>(selected), nullptr, false, false, false);
            for (const auto link : line.Links()) if (topology.AssembleDiffPair(link, pair)) { coupled = true; break; }
        }
        if (!coupled) throw std::runtime_error("The rounded copper has no native coupled pair on the selected path");
        const auto positive = length(pair.PLine().GetLink(0)), negative = length(pair.NLine().GetLink(0));
        metrics["positiveNetId"] = static_cast<const HostNet*>(host.positive)->id; metrics["negativeNetId"] = static_cast<const HostNet*>(host.negative)->id;
        metrics["positiveLengthNm"] = positive; metrics["negativeLengthNm"] = negative; metrics["skewNm"] = positive - negative;
        metrics["lengthNm"] = std::max(positive, negative); measured = mode == "tune-skew" ? positive - negative : std::max(positive, negative);
    } else { measured = length(selected); metrics["lengthNm"] = measured; }
    if (args.contains("tuning")) {
        const auto target = BridgeHost::integer(args.at("tuning").at("targetNm")), tolerance = BridgeHost::integer(args.at("tuning").at("toleranceNm"));
        if (tolerance < 0) throw std::runtime_error("A native measurement tolerance cannot be negative");
        metrics["targetNm"] = target; metrics["toleranceNm"] = tolerance;
        metrics["tuningStatus"] = measured < int64_t(target) - tolerance ? "too-short" : measured > int64_t(target) + tolerance ? "too-long" : "tuned";
    }
    return {{"status", "idle"}, {"traces", args.at("snapshot").at("traces")}, {"vias", args.at("snapshot").at("vias")}, {"heads", Json::array()}, {"metrics", metrics}};
}

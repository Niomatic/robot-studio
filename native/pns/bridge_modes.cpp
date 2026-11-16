#include "bridge_session.h"
#include <pns_line.h>
#include <pns_meander_placer.h>
#include <pns_dp_meander_placer.h>
#include <pns_meander_skew_placer.h>
#include <pns_topology.h>
#include <pns_diff_pair_placer.h>

void BridgeSession::configureMode(const Json& args) {
    mode = args.value("mode", "single"); metrics = nullptr; tuning = nullptr; hasTuningPreview = false; tuningConfigured = false; tuningSources.clear(); pairStartPads.clear(); connections = nullptr;
    if (mode != "single" && mode != "differential" && mode != "tune-length" && mode != "tune-pair" && mode != "tune-skew") throw std::runtime_error("Unknown native routing mode");
    host->positive = nullptr; host->negative = nullptr; host->pathLengths.clear();
    if (mode == "differential" || mode == "tune-pair" || mode == "tune-skew") {
        host->configurePair(args.at("pair"), routeNet);
        host->checkWidth(host->positive, host->width); host->checkWidth(host->negative, host->width);
    }
    const auto native = mode == "single" ? PNS::PNS_MODE_ROUTE_SINGLE : mode == "differential" ? PNS::PNS_MODE_ROUTE_DIFF_PAIR : mode == "tune-length" ? PNS::PNS_MODE_TUNE_SINGLE : mode == "tune-pair" ? PNS::PNS_MODE_TUNE_DIFF_PAIR : PNS::PNS_MODE_TUNE_DIFF_PAIR_SKEW;
    router->SetMode(native);
    if (mode.starts_with("tune-")) tuning = args.at("tuning");
}

void BridgeSession::rememberPairPads(PNS::ITEM* item, bool starting) {
    if (mode != "differential") return;
    PNS::DP_PRIMITIVE_PAIR pair;
    auto node = starting ? host->world : router->Placer()->CurrentNode();
    if (!item || !node || !PNS::DIFF_PAIR_PLACER::FindDpPrimitivePair(node, cursor, item, pair)) return;
    if (!starting) connections = Json::array();
    for (const auto value : {pair.PrimP(), pair.PrimN()}) {
        const auto identity = host->identity(value);
        if (!value->OfKind(PNS::ITEM::SOLID_T) || !identity || !identity->id.starts_with("pad:")) continue;
        if (starting) pairStartPads[value->Net()] = identity->id;
        else if (const auto first = pairStartPads.find(value->Net()); first != pairStartPads.end()) connections.push_back({{"netId", static_cast<const HostNet*>(value->Net())->id}, {"fromPadId", first->second}, {"toPadId", identity->id}});
    }
}

void BridgeSession::rememberTuningSources(PNS::ITEM* start) {
    auto remember = [&](PNS::ITEM* item) {
        const auto identity = host->identity(item); const auto trace = dynamic_cast<const PNS::SEGMENT*>(item);
        if (!identity || identity->sourceId.empty() || !trace) throw std::runtime_error("Tuning requires original source track identity");
        tuningSources[item->Net()] = {identity->sourceId, trace->Layer(), trace->Width()};
    };
    if (mode == "tune-pair" || mode == "tune-skew") {
        PNS::TOPOLOGY topology(host->world, host.get()); PNS::DIFF_PAIR pair;
        if (!topology.AssembleDiffPair(start, pair)) throw std::runtime_error("No native coupled pair exists at the tuning anchor");
        remember(pair.PLine().GetLink(0)); remember(pair.NLine().GetLink(0));
    }
    remember(start);
}

void BridgeSession::configureTuning(const Json& args) {
    auto placer = dynamic_cast<PNS::MEANDER_PLACER_BASE*>(router->Placer());
    if (!placer) throw std::runtime_error("A native tuning gesture is required");
    const auto target = BridgeHost::integer(args.at("targetNm")), tolerance = BridgeHost::integer(args.at("toleranceNm"));
    const auto spacing = BridgeHost::integer(args.at("spacingNm")), minimum = BridgeHost::integer(args.at("minAmplitudeNm")), maximum = BridgeHost::integer(args.at("maxAmplitudeNm"));
    int clearance = static_cast<const HostNet*>(routeNet)->clearance;
    if (host->positive) clearance = std::max(static_cast<const HostNet*>(host->positive)->clearance, static_cast<const HostNet*>(host->negative)->clearance);
    if (tolerance < 0 || spacing < host->width + clearance || minimum <= 0 || maximum < minimum || (mode != "tune-skew" && target <= 0)) throw std::runtime_error("Invalid tuning dimensions or target");
    auto settings = placer->MeanderSettings();
    if (!tuningConfigured) settings.m_initialSide = PNS::MEANDER_SIDE_DEFAULT;
    settings.m_isTimeDomain = false; settings.m_cornerStyle = PNS::MEANDER_STYLE_CHAMFER; settings.m_keepEndpoints = true;
    settings.m_spacing = spacing; settings.m_minAmplitude = minimum; settings.m_maxAmplitude = maximum; settings.m_lengthTolerance = tolerance;
    if (mode == "tune-skew") {
        const int selectedTarget = routeNet == host->positive ? target : -target;
        if (int64_t(selectedTarget) - tolerance < std::numeric_limits<int>::min() || int64_t(selectedTarget) + tolerance > std::numeric_limits<int>::max()) throw std::runtime_error("Skew target and tolerance exceed the native signed range");
        settings.SetTargetSkew(selectedTarget); settings.m_targetSkew.SetMin(selectedTarget - tolerance); settings.m_targetSkew.SetMax(selectedTarget + tolerance);
    } else { settings.SetTargetLength(target); settings.m_targetLength.SetMin(int64_t(target) - tolerance); settings.m_targetLength.SetMax(int64_t(target) + tolerance); }
    placer->UpdateSettings(settings); tuning = args; tuningConfigured = true;
}

void BridgeSession::flipTuning() {
    const auto placer = dynamic_cast<PNS::MEANDER_PLACER_BASE*>(router->Placer());
    if (!placer) throw std::runtime_error("Start a tuning preview before changing its side");
    auto settings = placer->MeanderSettings(); settings.m_initialSide = settings.m_initialSide == PNS::MEANDER_SIDE_LEFT ? PNS::MEANDER_SIDE_RIGHT : PNS::MEANDER_SIDE_LEFT;
    placer->UpdateSettings(settings);
    const bool moved = router->Move(cursor, nullptr); if (moved) hasTuningPreview = true; blocked = !moved;
}

void BridgeSession::measureMode() {
    if (mode == "single") { metrics = nullptr; return; }
    Json result{{"mode", mode}};
    if (host->positive) { result["positiveNetId"] = static_cast<const HostNet*>(host->positive)->id; result["negativeNetId"] = static_cast<const HostNet*>(host->negative)->id; }
    const auto placer = dynamic_cast<PNS::MEANDER_PLACER_BASE*>(router->Placer());
    if (!placer) { if (router->RoutingInProgress()) metrics = result; return; }
    const auto nativeLength = placer->TuningLengthResult();
    result["targetNm"] = tuning.at("targetNm"); result["toleranceNm"] = tuning.at("toleranceNm");
    const auto status = placer->TuningStatus(); result["tuningStatus"] = status == PNS::MEANDER_PLACER_BASE::TUNED ? "tuned" : status == PNS::MEANDER_PLACER_BASE::TOO_LONG ? "too-long" : "too-short";
    if (mode == "tune-skew") {
        const auto skew = routeNet == host->positive ? nativeLength : -nativeLength;
        result["skewNm"] = skew;
        const auto companion = host->pathLengths.at(host->DpCoupledNet(routeNet));
        const auto selected = companion + nativeLength;
        result["positiveLengthNm"] = routeNet == host->positive ? selected : companion;
        result["negativeLengthNm"] = routeNet == host->negative ? selected : companion;
        result["lengthNm"] = std::max(selected, companion);
    } else if (mode == "tune-pair") {
        const auto pair = dynamic_cast<PNS::DP_MEANDER_PLACER*>(placer);
        auto positive = host->pathLengths.at(host->positive), negative = host->pathLengths.at(host->negative);
        if (hasTuningPreview) {
            const auto heads = placer->Traces();
            for (const auto value : heads.CItems()) if (const auto line = dynamic_cast<const PNS::LINE*>(value)) {
                if (line->Net() == host->positive) positive += line->CLine().Length() - pair->GetOriginPair().CP().Length();
                if (line->Net() == host->negative) negative += line->CLine().Length() - pair->GetOriginPair().CN().Length();
            }
        }
        result["positiveLengthNm"] = positive; result["negativeLengthNm"] = negative; result["skewNm"] = positive - negative; result["lengthNm"] = nativeLength;
    } else result["lengthNm"] = nativeLength;
    metrics = std::move(result);
}

#include "bridge_host.h"
#include <pns_itemset.h>
#include <pns_line.h>
#include <pns_arc.h>

long long BridgeHost::CalculateRoutedPathLength(const PNS::ITEM_SET& path, const PNS::SOLID*, const PNS::SOLID*, const NETCLASS*) {
    long long result = 0;
    PNS::NET_HANDLE net = nullptr;
    for (const auto value : path.CItems()) {
        net = value->Net();
        if (const auto line = dynamic_cast<const PNS::LINE*>(value)) result += line->CLine().Length();
        else if (const auto segment = dynamic_cast<const PNS::SEGMENT*>(value)) result += segment->Seg().Length();
        else if (const auto arc = dynamic_cast<const PNS::ARC*>(value)) result += arc->CArc().GetLength();
        else if (const auto via = dynamic_cast<const PNS::VIA*>(value)) {
            std::set<int> connected;
            for (const auto other : path.CItems()) if (const auto line = dynamic_cast<const PNS::LINE*>(other)) {
                if (line->PointCount() && via->Shape(line->Layer())->Collide(line->CLine().CPoint(0), 1) || line->PointCount() && via->Shape(line->Layer())->Collide(line->CLine().CLastPoint(), 1)) connected.insert(line->Layer());
            }
            if (connected.size() > 1) result += StackupHeight(*connected.begin(), *connected.rbegin());
        }
    }
    if (net) pathLengths[net] = result;
    return result;
}

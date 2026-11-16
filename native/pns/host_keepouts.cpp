#include "bridge_host.h"
#include <geometry/shape_poly_set.h>
#include <geometry/shape_simple.h>
#include <zone.h>

void BridgeHost::syncKeepouts() {
    if (!snapshot.contains("keepouts")) return;
    const auto& keepouts = snapshot.at("keepouts");
    if (!keepouts.is_array() || keepouts.size() > 256) throw std::runtime_error("The native snapshot has too many keepouts");
    const VECTOR2I bounds = point(snapshot.at("sizeNm"));
    size_t vertices = 0;
    for (const auto& region : keepouts) {
        const std::string id = region.at("id");
        SHAPE_POLY_SET shape;
        auto append = [&](const Json& ring, int outer, int hole = -1) {
            if (!ring.is_array() || ring.size() < 3 || (vertices += ring.size()) > 50000) throw std::runtime_error("Invalid native keepout vertex count");
            SHAPE_POLY_SET ringShape; ringShape.NewOutline();
            for (const auto& p : ring) {
                const VECTOR2I at = point(p);
                if (at.x < 0 || at.y < 0 || at.x > bounds.x || at.y > bounds.y) throw std::runtime_error("A native keepout lies outside its board");
                shape.Append(at.x, at.y, outer, hole);
                ringShape.Append(at.x, at.y);
            }
            // KiCad's multi-ring intersection checker treats ring closing edges as nonadjacent.
            if (ringShape.IsSelfIntersecting()) throw std::runtime_error("A native keepout ring is self-intersecting");
        };
        const int outer = shape.NewOutline();
        append(region.at("polygonNm").at("outer"), outer);
        for (const auto& ring : region.at("polygonNm").at("holes")) append(ring, outer, shape.NewHole(outer));
        // Match KiCad PNS_KICAD_IFACE_BASE::syncZone: only rule areas become router solids.
        shape.CacheTriangulation(false);
        if (!shape.IsTriangulationUpToDate() || !shape.TriangulatedPolyCount()) throw std::runtime_error("The native keepout could not be triangulated");
        const bool tracks = region.at("tracks").get<bool>(), vias = region.at("vias").get<bool>(), pads = region.at("pads").get<bool>();
        const auto& enabled = region.at("layers");
        if (!enabled.is_array() || enabled.empty() || enabled.size() > layers.size()) throw std::runtime_error("Native keepout layers are invalid");
        std::set<int> used;
        for (const auto& name : enabled) {
            const int copperLayer = layer(name);
            if (!used.insert(copperLayer).second) throw std::runtime_error("Native keepout layers repeat");
            for (unsigned i = 0; i < shape.TriangulatedPolyCount(); i++) {
                const auto* polygon = shape.TriangulatedPolygon(i);
                for (size_t t = 0; t < polygon->GetTriangleCount(); t++) {
                    VECTOR2I a, b, c; polygon->GetTriangle(t, a, b, c);
                    auto geometry = std::make_unique<SHAPE_SIMPLE>(); geometry->Append(a); geometry->Append(b); geometry->Append(c);
                    auto solid = std::make_unique<PNS::SOLID>(); solid->SetShape(geometry.release()); solid->SetLayer(copperLayer);
                    solid->SetIsCompoundShapePrimitive(); solid->SetRoutable(false);
                    auto parent = std::make_unique<ZONE>(); parent->kind = PCB_ZONE_T;
                    solid->SetParent(parent.get()); solid->SetSourceItem(parent.get());
                    identities[parent.get()] = { id, "", false, false, true, tracks, vias, pads };
                    parents.push_back(std::move(parent)); world->Add(std::move(solid));
                }
            }
        }
    }
}

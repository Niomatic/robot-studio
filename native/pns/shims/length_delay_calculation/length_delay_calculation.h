#pragma once
#include <geometry/shape_line_chain.h>
#include <pcb_track.h>
#include <pad.h>
class LENGTH_DELAY_CALCULATION {
public:
    static bool IsPointInsideViaPad(const PCB_VIA*, const VECTOR2I&, PCB_LAYER_ID);
    static void OptimiseTraceInVia(SHAPE_LINE_CHAIN&, const PCB_VIA*, PCB_LAYER_ID);
    static void OptimiseTraceInPad(SHAPE_LINE_CHAIN&, const PAD*, PCB_LAYER_ID);
    static bool findArcPadIntersection(const SHAPE_ARC&, const std::shared_ptr<SHAPE_POLY_SET>&, const VECTOR2I&, VECTOR2I&);
    static void clipLineToPad(SHAPE_LINE_CHAIN&, const PAD*, PCB_LAYER_ID, bool);
    static void clipLineToVia(SHAPE_LINE_CHAIN&, const PCB_VIA*, PCB_LAYER_ID, bool);
};

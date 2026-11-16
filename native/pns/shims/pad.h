#pragma once
#include <board_connected_item.h>
#include <padstack.h>
#include <geometry/shape_poly_set.h>
class PAD : public BOARD_CONNECTED_ITEM {
public:
    PAD_ATTRIB attribute = PAD_ATTRIB::PTH;
    VECTOR2I position;
    std::shared_ptr<SHAPE_POLY_SET> polygon;
    PAD_ATTRIB GetAttribute() const { return attribute; }
    VECTOR2I GetPosition() const { return position; }
    bool FlashLayer(PCB_LAYER_ID) const { return true; }
    const std::shared_ptr<SHAPE_POLY_SET>& GetEffectivePolygon(PCB_LAYER_ID, ERROR_LOC) const { return polygon; }
};

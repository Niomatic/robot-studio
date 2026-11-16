#pragma once
#include <optional>
#include <board_connected_item.h>
#include <geometry/shape_circle.h>
class PCB_TRACK : public BOARD_CONNECTED_ITEM {
public:
    bool HasSolderMask() const { return false; }
    std::optional<int> GetLocalSolderMaskMargin() const { return std::nullopt; }
};
class PCB_VIA : public BOARD_CONNECTED_ITEM {
public:
    VECTOR2I position;
    int diameter = 0;
    VECTOR2I GetPosition() const { return position; }
    std::shared_ptr<SHAPE> GetEffectiveShape(PCB_LAYER_ID, FLASHING) const { return std::make_shared<SHAPE_CIRCLE>(position, diameter / 2); }
};

#pragma once
#include <board_item.h>
class NETCLASS {};
class BOARD_CONNECTED_ITEM : public BOARD_ITEM {
public:
    void* net = nullptr;
    void* GetNet() const { return net; }
    NETCLASS* GetEffectiveNetClass() const { return nullptr; }
};

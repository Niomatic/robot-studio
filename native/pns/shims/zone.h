#pragma once
#include <board_item.h>
class ZONE : public BOARD_ITEM {
public:
    bool HasKeepoutParametersSet() const { return true; }
    wxString GetZoneName() const { return "Board boundary"; }
};

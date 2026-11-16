#pragma once
#include <wx/string.h>
#include <layer_ids.h>
#include <core/typeinfo.h>
struct EDA_IU_SCALE;
enum class EDA_UNITS { MM };
class UNITS_PROVIDER { public: UNITS_PROVIDER(const EDA_IU_SCALE&, EDA_UNITS) {} };
class BOARD_ITEM {
public:
    KICAD_T kind = PCB_TRACE_T;
    PCB_LAYER_ID layer = F_Cu;
    virtual ~BOARD_ITEM() = default;
    KICAD_T Type() const { return kind; }
    PCB_LAYER_ID GetLayer() const { return layer; }
    bool IsConnected() const { return kind == PCB_PAD_T || kind == PCB_TRACE_T || kind == PCB_VIA_T; }
    wxString GetItemDescription(const UNITS_PROVIDER*, bool) const { return "Robot Studio item"; }
};

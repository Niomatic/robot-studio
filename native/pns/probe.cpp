#include <iostream>
#include "bridge_session.h"
#include <wx/init.h>
int main() {
    wxInitializer initialized;
    if (!initialized) return 2;
    BridgeSession session;
    std::string line;
    while (std::getline(std::cin, line)) {
        Json id = nullptr;
        try {
            if (line.size() > 16 * 1024 * 1024) throw std::runtime_error("Native routing input is too large");
            const Json input = Json::parse(line); id = input.at("id");
            const auto result = session.call(input.at("method"), input.value("params", Json::object()));
            std::cout << Json{{"id", id}, {"ok", true}, {"result", result}}.dump() << std::endl;
        } catch (const std::exception& error) { std::cout << Json{{"id", id}, {"ok", false}, {"error", error.what()}}.dump() << std::endl; }
    }
    return 0;
}

#pragma once
#include <string>
class JSON_SETTINGS {};
class NESTED_SETTINGS {
public:
    NESTED_SETTINGS(const char*, int, JSON_SETTINGS*, const std::string&) {}
    virtual ~NESTED_SETTINGS() = default;
};

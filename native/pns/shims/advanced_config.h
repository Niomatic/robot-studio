#pragma once
class ADVANCED_CFG {
public:
    bool m_EnableRouterDump = false;
    double m_MaxTangentAngleDeviation = 1.0;
    double m_MaxTrackLengthToKeep = .0005;
    int m_TriangulateSimplificationLevel = 50;
    double m_TriangulateMinimumArea = 1000;
    bool m_EnableCacheFriendlyFracture = true;
    int m_FollowBranchTimeout = 500;
    int m_PNSProcessClusterTimeout = 100;
    static const ADVANCED_CFG& GetCfg() { static const ADVANCED_CFG config; return config; }
};

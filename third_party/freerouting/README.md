# Verified optional native autorouter

Robot Studio invokes unmodified **Freerouting 2.5.0** through a local Specctra
DSN/SES bridge, with **KiCad 10.0.8** and **Eclipse Temurin 25.0.5+8 Windows x64
JRE**. Routing does not use a cloud service. The bridge rejects any native DRC
finding, open connection, changed pad, unknown net/layer or undersized copper.

## Sources and pinned downloads

- [Freerouting v2.5.0 release](https://github.com/freerouting/freerouting/releases/tag/v2.5.0)
  and [matching source](https://github.com/freerouting/freerouting/tree/v2.5.0).
  JAR SHA256: `f6f51bb02245e8e717f9359bd260cc9c5c0b1bc0acc8b7cb2cd5b8ffeb5de3c7`.
  Freerouting is GPL-3.0; the unmodified upstream text is retained in
  [LICENSE-Freerouting.txt](LICENSE-Freerouting.txt).
- [Temurin 25.0.5+8 release](https://github.com/adoptium/temurin25-binaries/releases/tag/jdk-25.0.5%2B8),
  [`OpenJDK25U-jre_x64_windows_hotspot_25.0.5_8.zip`](https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5%2B8/OpenJDK25U-jre_x64_windows_hotspot_25.0.5_8.zip).
  ZIP SHA256: `da78d54a2fcdbba1e92d5e3f07dd30236f96297891c4a21a781c3f38f5c0beae`.
  Its `bin/java.exe` SHA256:
  `f961fb8db73c7c546821bc6d30fdaa8ce2458da460a5e75e2c39189cd107e6ba`.
  Retain the complete runtime `legal/` directory and `NOTICE` when distributing;
  OpenJDK uses GPL-2.0 with the Classpath Exception and includes additional
  third-party notices. Copies of the base license/exception and Temurin notice
  accompany this README. Source tag: `jdk-25.0.5+8_adopt`.
- [KiCad 10.0 CLI documentation](https://docs.kicad.org/10.0/en/cli/cli.html).
  The bridge uses the official bundled `pcbnew` Python API beside the verified
  `kicad-cli.exe`; arbitrary project paths cannot select an executable.

## Portable setup

Place the JAR and the **complete extracted JRE** at either the application's
managed tools directory or the development checkout:

```text
tools/freerouting/2.5.0/freerouting.jar
tools/freerouting/2.5.0/jre/bin/java.exe
tools/freerouting/2.5.0/jre/lib/...
tools/freerouting/2.5.0/jre/legal/...
```

The development path is `.tools/freerouting/2.5.0/`. Trusted host environment
`ROBOT_STUDIO_FREEROUTING_DIR` may name the version directory. The JAR and Java
launcher hashes are checked before execution. No global Java installation, PATH
change, installer or GUI is required. The managed binary cache is not committed.
Without these tools, automatic routing reports an actionable error and stores no
substitute copper. The sample carries exact-request, native-checked reference
copper so a fresh installation can open it without an autorouter installation.
Reference copper is design data; fabrication still runs current validation.

## Execution and acceptance

The fixed adapter creates an isolated temporary board with all actual pad shapes,
rotations, drills, module-owned NPTH and board holes. Private routing reference
annotations use Fab; the sourced manufacturing footprint artwork is unchanged.
Original pad identities/positions/nets/shapes/drills are compared after SES import.

The runtime is headless, GUI/API/MCP/analytics disabled, maximum two optimization
threads, 768MiB heap and bounded process/output limits. Automatic neckdown is
disabled (`automatic_neckdown=false`, `neck_width_um=0`, `strict_drc=true`), and
every extracted segment must meet its net's requested width. Upstream starts an
unconditional GitHub release check; JVM-only HTTP/S proxy settings deflect it to
closed loopback port9. No host proxy or network configuration is changed.

The native Graal Windows executable from the same release was **rejected**:
actual H1 routing failed with missing `ComponentOutline` and `ObstacleArea`
serialization metadata. It is never selected by the production locator. Removing
physical obstacles is not an acceptable workaround. The unmodified JAR/JRE pair
routes the complete DSN, retaining all obstacles and graphics.

Verified on2026-11-14: actual H1 produced127 straight segments and1 through-via,
only0.25/1.0mm widths, with zero native clearance/short/NPTH/unconnected/parity
findings. Canonical round-trip also gave zero local DRC/ratsnest/engineering
failures at the unchanged3.5/3.6A rail budgets. Evidence is under
`.tools/verification/pcb-v2-freerouting/h1-spike/` and
`.tools/verification/pcb-v2-research/production-bridge-h1.json`.

#include <algorithm>
#include <array>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string>
#include "ASMTAssembly.h"
#include "ASMTFixedJoint.h"
#include "ASMTJoint.h"
#include "ASMTMarker.h"
#include "ASMTPart.h"
#include "ASMTRefItem.h"
#include "ASMTRevoluteJoint.h"
#include "ASMTRotationalMotion.h"

using namespace MbD;

constexpr double POSITION_TOLERANCE_M = 1e-7;
constexpr double ROTATION_TOLERANCE = 1e-7;

static FColDsptr worldPosition(const std::shared_ptr<ASMTMarker>& marker) {
  if (!marker) throw std::runtime_error("Joint refers to an unknown marker");
  const auto* reference = dynamic_cast<ASMTRefItem*>(marker->owner);
  if (!reference) throw std::runtime_error("Marker has no reference frame");
  const auto* part = dynamic_cast<ASMTSpatialContainer*>(reference->owner);
  if (!part) throw std::runtime_error("Marker has no part or ground frame");
  auto local = reference->position3D->plusFullColumn(reference->rotationMatrix->timesFullColumn(marker->position3D));
  return part->position3D->plusFullColumn(part->rotationMatrix->timesFullColumn(local));
}

static double closureError(const std::shared_ptr<ASMTAssembly>& assembly) {
  double largest = 0;
  for (const auto& joint : *assembly->joints) {
    auto first = worldPosition(assembly->markerAt(joint->markerI));
    auto second = worldPosition(assembly->markerAt(joint->markerJ));
    double squared = 0;
    for (size_t axis = 0; axis < 3; ++axis) squared += std::pow(first->at(axis) - second->at(axis), 2);
    largest = std::max(largest, std::sqrt(squared));
  }
  return largest;
}

static std::shared_ptr<ASMTAssembly> fixedFixture(bool conflicting) {
  auto assembly = ASMTAssembly::With();
  assembly->setName("Fixture");
  auto ground = ASMTMarker::With();
  ground->setName("Anchor");
  ground->setPosition3D(0.1, 0.2, 0.3);
  assembly->addMarker(ground);
  auto part = ASMTPart::With();
  part->setName("Part");
  part->setPosition3D(0.091, 0.179, 0.269);
  const double angle = 0.05;
  part->setRotationMatrix(std::cos(angle), -std::sin(angle), 0,
                          std::sin(angle), std::cos(angle), 0,
                          0, 0, 1);
  assembly->addPart(part);
  auto mount = ASMTMarker::With();
  mount->setName("Mount");
  mount->setPosition3D(0.01, 0.02, 0.03);
  part->addMarker(mount);
  auto joint = ASMTFixedJoint::With();
  joint->setName("Fixed");
  joint->setMarkerI("/Fixture/Anchor");
  joint->setMarkerJ("/Fixture/Part/Mount");
  assembly->addJoint(joint);
  if (conflicting) {
    auto other = ASMTMarker::With();
    other->setName("IncompatibleAnchor");
    other->setPosition3D(0.2, 0.2, 0.3);
    assembly->addMarker(other);
    auto second = ASMTFixedJoint::With();
    second->setName("ConflictingFixed");
    second->setMarkerI("/Fixture/IncompatibleAnchor");
    second->setMarkerJ("/Fixture/Part/Mount");
    assembly->addJoint(second);
  }
  return assembly;
}

static std::shared_ptr<ASMTAssembly> fourbarFixture() {
  auto assembly = ASMTAssembly::With();
  assembly->setName("Fourbar");
  for (const auto& name : {"Left", "Right"}) {
    auto marker = ASMTMarker::With();
    marker->setName(name);
    marker->setPosition3D(std::string(name) == "Right" ? 0.1 : 0, 0, 0);
    assembly->addMarker(marker);
  }
  constexpr double angle = 1.0471975511965976;
  const std::array<double, 3> lengths = {0.04, 0.1, 0.04};
  for (size_t index = 0; index < lengths.size(); ++index) {
    auto part = ASMTPart::With();
    part->setName("Link" + std::to_string(index + 1));
    const double rotation = index == 1 ? 0 : angle;
    part->setRotationMatrix(std::cos(rotation), -std::sin(rotation), 0,
                           std::sin(rotation), std::cos(rotation), 0,
                           0, 0, 1);
    if (index == 0) part->setPosition3D(0, 0, 0);
    if (index == 1) part->setPosition3D(0.023, 0.032, 0.001);
    if (index == 2) part->setPosition3D(0.1, 0, 0);
    assembly->addPart(part);
    for (const auto& name : {"Start", "End"}) {
      auto marker = ASMTMarker::With();
      marker->setName(name);
      marker->setPosition3D(std::string(name) == "End" ? lengths[index] : 0, 0, 0);
      part->addMarker(marker);
    }
  }
  const std::array<std::array<std::string, 2>, 4> ends = {{
    {{"/Fourbar/Left", "/Fourbar/Link1/Start"}},
    {{"/Fourbar/Link1/End", "/Fourbar/Link2/Start"}},
    {{"/Fourbar/Link2/End", "/Fourbar/Link3/End"}},
    {{"/Fourbar/Link3/Start", "/Fourbar/Right"}},
  }};
  for (size_t index = 0; index < ends.size(); ++index) {
    auto joint = ASMTRevoluteJoint::With();
    joint->setName("Hinge" + std::to_string(index + 1));
    joint->setMarkerI(ends[index][0]);
    joint->setMarkerJ(ends[index][1]);
    assembly->addJoint(joint);
  }
  auto drive = ASMTRotationalMotion::With();
  drive->setName("HoldCrank");
  drive->setMotionJoint("/Fourbar/Hinge1");
  drive->setRotationZ("1.0471975511965976");
  assembly->addMotion(drive);
  return assembly;
}

int main(int argc, char** argv) {
  if (argc < 2) return 2;
  try {
    const std::string fixture = argv[1];
    std::shared_ptr<ASMTAssembly> assembly;
    if (fixture == "fixed" || fixture == "conflict") assembly = fixedFixture(fixture == "conflict");
    else if (fixture == "fourbar") assembly = fourbarFixture();
    else if (fixture == "legacy-fourbar" && argc == 3) {
      assembly = ASMTAssembly::assemblyFromFile(argv[2]);
      auto part = assembly->parts->at(1);
      part->setPosition3D(part->position3D->at(0) + 0.01, part->position3D->at(1) - 0.01, part->position3D->at(2));
    } else return 2;
    const double before = closureError(assembly);
    assembly->solve();
    const double after = closureError(assembly);
    if (!std::isfinite(after)) throw std::runtime_error("Non-finite closure residual");
    const bool conflict = fixture == "conflict";
    if (conflict ? after < 0.01 : after > POSITION_TOLERANCE_M) throw std::runtime_error("Unexpected constraint residual");
    double rotationError = 0;
    if (fixture == "fixed") {
      const auto& part = assembly->parts->at(0);
      const std::array<double, 3> expected = {0.09, 0.18, 0.27};
      for (size_t row = 0; row < 3; ++row) {
        if (std::abs(part->position3D->at(row) - expected[row]) > POSITION_TOLERANCE_M) throw std::runtime_error("Wrong fixed position");
        for (size_t column = 0; column < 3; ++column) rotationError = std::max(rotationError, std::abs(part->rotationMatrix->at(row)->at(column) - (row == column ? 1.0 : 0.0)));
      }
      if (rotationError > ROTATION_TOLERANCE) throw std::runtime_error("Wrong fixed orientation");
    } else if (fixture == "fourbar") {
      for (const auto& part : *assembly->parts) {
        for (size_t row = 0; row < 3; ++row) rotationError = std::max(rotationError, std::abs(part->rotationMatrix->at(row)->at(2) - (row == 2 ? 1.0 : 0.0)));
      }
      rotationError = std::max(rotationError, std::abs(assembly->parts->at(0)->rotationMatrix->at(0)->at(0) - 0.5));
      if (rotationError > ROTATION_TOLERANCE) throw std::runtime_error("Wrong four-bar hinge axis or crank angle");
    }
    std::cout << std::setprecision(16) << "\nPROBE_RESULT {\"fixture\":\"" << fixture
              << "\",\"before_m\":" << before << ",\"after_m\":" << after
              << ",\"rotation_error\":" << rotationError << ",\"conflict_detected\":"
              << (conflict ? "true" : "false") << ",\"parts\":" << assembly->parts->size()
              << ",\"joints\":" << assembly->joints->size() << "}\n";
    assembly->deleteMbD();
    return 0;
  } catch (const std::exception& error) {
    std::cerr << "PROBE_ERROR " << error.what() << '\n';
    return 1;
  } catch (...) {
    std::cerr << "PROBE_ERROR unknown native exception\n";
    return 1;
  }
}

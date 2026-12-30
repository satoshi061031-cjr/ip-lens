#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
work="$(mktemp -d "${TMPDIR:-/tmp}/IPLensCheck.XXXXXXXX")"
trap 'rm -f "$work/Checks" && rmdir "$work"' EXIT
swiftc -parse-as-library -swift-version 5 Shared/*.swift IPLens/{Dashboard,ExitChecks,Globe,InspectionView,Monitor}.swift Tests/Checks.swift -o "$work/Checks"
"$work/Checks" "$@"
swiftc -parse-as-library -swift-version 5 -typecheck -application-extension -D WIDGET_EXTENSION Shared/*.swift Widget/*.swift

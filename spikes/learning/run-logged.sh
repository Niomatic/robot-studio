#!/usr/bin/env bash
# Runs one command of the spike with its wall time and the GPU's memory sampled every second.
#   spikes/learning/run-logged.sh <name> <working dir> <command…>
# Writes $L0/logs/<name>.log (stdout and stderr) and $L0/logs/<name>.gpu.csv (time, used MiB, utilisation %).
set -u
here="$(cd "$(dirname "$0")" && pwd)"
source "$here/env.sh"
name="$1"; cd "$2"; shift 2
mkdir -p "$L0/logs"
nvidia-smi --query-gpu=timestamp,memory.used,utilization.gpu --format=csv,noheader,nounits -l 1 > "$L0/logs/$name.gpu.csv" &
sampler=$!
start=$(date +%s)
"$@" > "$L0/logs/$name.log" 2>&1
code=$?
end=$(date +%s)
kill $sampler 2>/dev/null
peak=$(awk -F', ' 'BEGIN{m=0} {if ($2+0>m) m=$2+0} END{print m}' "$L0/logs/$name.gpu.csv")
echo "$name: exit $code, $((end - start)) s, GPU memory peak ${peak} MiB (whole card, other programs included)" | tee -a "$L0/logs/summary.txt"
exit $code

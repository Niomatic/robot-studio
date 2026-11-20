# Source this in Git Bash before any command of the spike: everything stays in the scratch folder.
# shortcut: one scratch root on D:, named here; the add-on (L4) takes it from the data folder instead.
export L0="${L0:-D:/RS-L0}"
export PATH="$(cygpath -u "$L0")/tools/uv:$PATH"   # colon-free: Git Bash splits PATH on ":"
export UV_CACHE_DIR="$L0/uv-cache"            # wheels and the resolved environment cache
export UV_PYTHON_INSTALL_DIR="$L0/uv-python"   # only used if uv has to fetch a Python
export UV_LINK_MODE=copy                       # the cache and the venv are on one drive; copy avoids hardlink warnings
export WARP_CACHE_PATH="$L0/warp-cache"        # Warp's compiled kernels (default: %LOCALAPPDATA%\NVIDIA\warp)
export HF_HOME="$L0/hf"                        # transformers is a dependency; keep its cache here
export TORCH_HOME="$L0/torch"
export MPLCONFIGDIR="$L0/mpl"
export PYTHONUTF8=1                            # Isaac Lab prints Unicode; cp1252 consoles otherwise fail
export ISAACLAB="$L0/IsaacLab"
export UV_PYTHON_DOWNLOADS=never                 # use C:\Python312; uv must not fetch a Python of its own
export UV_PYTHON="C:/Python312/python.exe"
export UV_PYTHON_PREFERENCE=only-system         # Isaac Lab's pyproject says only-managed: without this every `uv run` rebuilds the venv

#!/bin/bash
# build.sh <fighter…>: model, bake and pack Stoop Fighter's cast into public/arcade/stoop.
#
# Provenance. Every costume, head, texture and emblem is original and made by
# these scripts. The bodies start from the MakeHuman base mesh and targets that
# ship with MPFB (https://github.com/makehumancommunity/mpfb2), released CC0.
# No likeness, name or design is taken from another game.
#
# Needs Python 3.11 with bpy, numpy, scipy and Pillow, MPFB's data folder in
# MPFB_DATA, and the art/*.mjs emblems drawn into $STOOP_WORK/art first.
set -e
cd "$(dirname "$0")"
work=${STOOP_WORK:-$PWD/work}
mkdir -p "$work/out"
for name in "$@"; do
  PYTHONPATH=. "${PYTHON:-python3}" "cast/$name.py" "$work/out/$name"
  "${PYTHON:-python3}" pack.py "$work/out/$name" "../../public/arcade/stoop/$name.bin"
done

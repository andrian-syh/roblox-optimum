"""
Joins four pictures of a place into one sheet of two by two, in the form that judge.mjs compares.

Usage: blender --background --factory-startup --python join.py -- <sheet.png> <four pictures>
"""

import os
import sys

import bpy
import numpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score

sheet, *pictures = sys.argv[sys.argv.index("--") + 1 :]
one, two, three, four = (score.pixels(bpy.data.images.load(path)) for path in pictures)
joined = numpy.vstack([numpy.hstack([three, four]), numpy.hstack([one, two])])
image = bpy.data.images.new("Sheet", joined.shape[1], joined.shape[0])
image.pixels.foreach_set(joined.astype(numpy.float32).ravel())
image.scale(joined.shape[1] // 2, joined.shape[0] // 2)
image.filepath_raw, image.file_format = sheet, "PNG"
image.save()

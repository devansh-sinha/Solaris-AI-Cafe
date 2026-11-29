"""
Blender 5.3 Procedural 3D Asset Generator for the AI-Powered Sustainable Café Simulation.
Generates 11 high-detail, PBR-shaded GLB assets cleanly grounded at Z=0 (Y=0 in Three.js).
Run via:
  blender --background --python blender/generate_cafe_assets.py
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Scene & Material Helpers (Blender 5.3 Compatible)
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.5, metallic=0.0, alpha=1.0,
             emission=None, emission_strength=0.0, coat=0.0, transmission=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    # In Blender 5.3, node trees exist by default or via use_nodes
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = None
    for n in nt.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            bsdf = n
            break
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    bsdf.inputs['Base Color'].default_value = (color[0], color[1], color[2], 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha
    if 'Coat Weight' in bsdf.inputs and coat > 0:
        bsdf.inputs['Coat Weight'].default_value = coat
    if 'Transmission Weight' in bsdf.inputs and transmission > 0:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if emission is not None and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength

    if alpha < 0.99:
        mat.blend_method = 'BLEND' if hasattr(mat, 'blend_method') else 'HASHED'
    return mat


def add_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm, geom=bm.edges[:], offset=bevel, segments=2,
            affect='EDGES', clamp_overlap=True
        )
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    return obj


def add_cylinder(name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0),
                 segs=24, mat=None, parent=None, radius2=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=radius, radius2=r2, depth=depth
    )
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def add_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), segs=18, mat=None, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(10, segs // 2), radius=radius)
    bm.to_mesh(mesh)
    bm.free()

    obj.location = loc
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def add_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if parent:
        obj.parent = parent
    return obj


def join_meshes(mesh_objs, merged_name):
    """Join a list of mesh objects into a single multi-material mesh to minimize WebGL draw calls."""
    if len(mesh_objs) <= 1:
        if len(mesh_objs) == 1:
            mesh_objs[0].name = merged_name
        return mesh_objs[0] if mesh_objs else None

    bpy.ops.object.select_all(action='DESELECT')
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = merged_name
    return joined


def optimize_scene_meshes(protected_names=None):
    """
    Merge sibling static meshes per parent (or at root) while preserving any named
    animated/interactive nodes so WebGL draw calls drop dramatically for mobile GPUs.
    """
    protected = set(protected_names or [])

    # Group non-protected mesh objects by their parent object
    groups = {}
    for obj in list(bpy.context.collection.objects):
        if obj.type != 'MESH':
            continue
        if obj.name in protected:
            continue
        parent = obj.parent
        key = parent.name if parent else "__ROOT__"
        groups.setdefault(key, []).append(obj)

    for key, objs in groups.items():
        # Separate transparent glass from opaque meshes so alpha sorting remains crisp
        opaque = []
        transparent = []
        for o in objs:
            is_trans = False
            for m in o.data.materials:
                if m and m.node_tree:
                    for n in m.node_tree.nodes:
                        if n.type == 'BSDF_PRINCIPLED' and 'Alpha' in n.inputs and n.inputs['Alpha'].default_value < 0.99:
                            is_trans = True
                            break
            if is_trans:
                transparent.append(o)
            else:
                opaque.append(o)

        prefix = "Mesh" if key == "__ROOT__" else f"{key}_Mesh"
        if len(opaque) > 1:
            join_meshes(opaque, f"{prefix}_Opaque")
        if len(transparent) > 1:
            join_meshes(transparent, f"{prefix}_Glass")


def export_glb(filename, protected_names=None):
    optimize_scene_meshes(protected_names)
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_lights=False,
        export_cameras=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10
    )
    size_kb = os.path.getsize(out_path) / 1024.0
    mesh_count = sum(1 for o in bpy.context.collection.objects if o.type == 'MESH')
    print(f"[EXPORTED DRACO] {filename} ({size_kb:.1f} KB, {mesh_count} mesh nodes)")


# ---------------------------------------------------------------------------
# 1. CAFE BUILDING (Realistic Sustainable Biophilic Architecture)
#    Dimensions: 16m wide (X: -8..+8) x 12m deep (Y: -6..+6) x 4.4m roof
#    Note: Blender -Y is Front (South -> +Z in Three.js)
# ---------------------------------------------------------------------------

def build_cafe_building():
    clear_scene()

    m_concrete = make_mat("ArchConcrete", (0.68, 0.67, 0.64), roughness=0.78)
    m_concrete_dark = make_mat("DarkConcrete", (0.28, 0.29, 0.30), roughness=0.72)
    m_oak = make_mat("NordicOak", (0.58, 0.39, 0.23), roughness=0.45)
    m_cedar = make_mat("CedarSlats", (0.49, 0.28, 0.14), roughness=0.52)
    m_glulam = make_mat("GlulamTimber", (0.52, 0.34, 0.18), roughness=0.48)
    m_terrazzo = make_mat("TerrazzoStone", (0.86, 0.84, 0.79), roughness=0.28, coat=0.35)
    m_aluminum = make_mat("AnodizedAlum", (0.12, 0.13, 0.15), roughness=0.32, metallic=0.85)
    m_brass = make_mat("BrushedBrass", (0.76, 0.59, 0.26), roughness=0.28, metallic=0.9)
    m_glass = make_mat("LowEGlass", (0.72, 0.88, 0.92), roughness=0.06, metallic=0.05, alpha=0.22)
    m_cool_roof = make_mat("CoolRoofMembrane", (0.76, 0.78, 0.77), roughness=0.82)
    m_sedum = make_mat("GreenRoofSedum", (0.18, 0.42, 0.20), roughness=0.88)
    m_soil = make_mat("PlanterSoil", (0.20, 0.14, 0.09), roughness=0.95)
    m_led_warm = make_mat("WarmLED", (1.0, 0.84, 0.56), roughness=0.2, emission=(1.0, 0.82, 0.52), emission_strength=3.5)
    m_led_eco = make_mat("EcoSignLED", (0.25, 0.95, 0.68), roughness=0.2, emission=(0.20, 0.95, 0.65), emission_strength=4.0)
    m_ceramic = make_mat("CeramicMug", (0.93, 0.91, 0.87), roughness=0.22, coat=0.4)
    m_plaster = make_mat("WarmPlaster", (0.88, 0.86, 0.82), roughness=0.80)

    # Foundation Slab & Patio Deck
    add_box("FoundationPlinth", (16.4, 12.4, 0.18), loc=(0, 0, 0.09), mat=m_concrete_dark, bevel=0.02)
    add_box("InteriorOakFloor", (15.6, 11.6, 0.04), loc=(0, 0, 0.20), mat=m_oak)

    # Front Outdoor Timber Patio Deck (South side: Y from -6.2 to -10.0)
    add_box("PatioBase", (16.4, 3.8, 0.14), loc=(0, -8.1, 0.07), mat=m_concrete_dark)
    for i in range(18):
        y_plank = -6.35 - i * 0.205
        add_box(f"PatioPlank_{i}", (16.0, 0.17, 0.03), loc=(0, y_plank, 0.155), mat=m_cedar)

    # Back Wall (+Y = 5.85) — Solid Insulated Architectural Concrete + Interior Plaster
    add_box("BackWall", (16.0, 0.30, 4.10), loc=(0, 5.85, 2.25), mat=m_concrete)
    add_box("BackWallInteriorClad", (15.4, 0.06, 3.90), loc=(0, 5.67, 2.15), mat=m_plaster)
    # Decorative vertical oak slats behind coffee bar
    for i in range(38):
        x_s = -4.2 + i * 0.28
        add_box(f"BackSlat_{i}", (0.08, 0.07, 3.65), loc=(x_s, 5.60, 2.05), mat=m_cedar)

    # West Wall (-X = -7.85) — Houses the Microgrid Energy Room (X: -7.7 to -4.6, Y: 0.5 to 5.6)
    add_box("WestWallBack", (0.30, 12.0, 4.10), loc=(-7.85, 0, 2.25), mat=m_concrete)
    # Exterior vertical cedar accent louvers on West Wall
    for i in range(28):
        y_l = -5.4 + i * 0.40
        add_box(f"WestLouver_{i}", (0.12, 0.08, 3.90), loc=(-8.04, y_l, 2.25), mat=m_cedar)

    # Microgrid Energy Room Glass Partition (Inside NW corner: X = -4.6, Y: 0.6..5.6, and Front Y = 0.6, X: -7.7..-4.6)
    # Bottom concrete knee wall + crystal clear observation glass so Battery Wall & Inverter are hero showcase items!
    add_box("EnergyRoomKneeWallE", (0.16, 5.1, 0.45), loc=(-4.55, 3.15, 0.44), mat=m_concrete_dark)
    add_box("EnergyRoomFrameTopE", (0.14, 5.1, 0.12), loc=(-4.55, 3.15, 3.85), mat=m_aluminum)
    add_box("EnergyRoomGlassE", (0.04, 4.9, 3.15), loc=(-4.55, 3.15, 2.22), mat=m_glass)
    for y_m in [0.65, 2.3, 3.95, 5.6]:
        add_box(f"EnergyMullionE_{y_m}", (0.12, 0.08, 3.65), loc=(-4.55, y_m, 2.05), mat=m_aluminum)

    add_box("EnergyRoomKneeWallS", (3.25, 0.16, 0.45), loc=(-6.15, 0.65, 0.44), mat=m_concrete_dark)
    add_box("EnergyRoomFrameTopS", (3.25, 0.14, 0.12), loc=(-6.15, 0.65, 3.85), mat=m_aluminum)
    add_box("EnergyRoomGlassS", (3.0, 0.04, 3.15), loc=(-6.15, 0.65, 2.22), mat=m_glass)
    # Technical floor mat inside energy room
    add_box("EnergyRoomFloor", (3.1, 5.0, 0.025), loc=(-6.15, 3.15, 0.225), mat=m_concrete_dark)

    # Structural Glulam Timber Columns (Perimeter + Interior Span)
    col_positions = [
        (-7.7, -5.8), (-3.8, -5.8), (-1.8, -5.8), (1.8, -5.8), (4.8, -5.8), (7.7, -5.8),
        (7.7, -2.0), (7.7, 2.0), (7.7, 5.7),
        (-7.7, -1.8), (-7.7, 2.0), (-7.7, 5.7),
        (-1.8, 0.0), (4.8, 0.0)
    ]
    for idx, (cx, cy) in enumerate(col_positions):
        add_box(f"GlulamCol_{idx}", (0.24, 0.24, 3.95), loc=(cx, cy, 2.18), mat=m_glulam, bevel=0.015)

    # Exposed Interior Glulam Roof Beams
    for bx in [-7.6, -4.6, -1.8, 1.5, 4.8, 7.6]:
        add_box(f"RoofBeamX_{bx}", (0.20, 12.2, 0.34), loc=(bx, 0, 4.02), mat=m_glulam)
    for by in [-5.8, -2.0, 2.0, 5.7]:
        add_box(f"RoofBeamY_{by}", (15.8, 0.18, 0.24), loc=(0, by, 3.95), mat=m_glulam)

    # Front Curtain Wall (-Y = -5.85) with WIDE OPEN Sliding Entrance (X: -1.65 to +1.65)
    # Left glass section (-7.7 to -1.8)
    add_box("FrontGlassL", (5.7, 0.04, 3.65), loc=(-4.75, -5.85, 2.05), mat=m_glass)
    add_box("FrontFrameTopL", (5.9, 0.14, 0.14), loc=(-4.75, -5.85, 3.92), mat=m_aluminum)
    add_box("FrontFrameBotL", (5.9, 0.14, 0.10), loc=(-4.75, -5.85, 0.25), mat=m_aluminum)
    # Right glass section (+1.8 to +7.7)
    add_box("FrontGlassR", (5.7, 0.04, 3.65), loc=(4.75, -5.85, 2.05), mat=m_glass)
    add_box("FrontFrameTopR", (5.9, 0.14, 0.14), loc=(4.75, -5.85, 3.92), mat=m_aluminum)
    add_box("FrontFrameBotR", (5.9, 0.14, 0.10), loc=(4.75, -5.85, 0.25), mat=m_aluminum)
    # Entrance header transom (above open doorway)
    add_box("EntranceHeader", (3.6, 0.16, 0.16), loc=(0, -5.85, 3.20), mat=m_aluminum)
    add_box("EntranceTransomGlass", (3.4, 0.04, 0.65), loc=(0, -5.85, 3.58), mat=m_glass)
    # Open glass sliding door leaves tucked aside
    add_box("SlidingDoorL", (0.95, 0.05, 2.90), loc=(-2.25, -5.75, 1.67), mat=m_glass)
    add_box("SlidingDoorR", (0.95, 0.05, 2.90), loc=(2.25, -5.75, 1.67), mat=m_glass)

    # East Curtain Wall (+X = 7.85) — Full Panoramic Glass + Mullions
    add_box("EastGlass", (0.04, 11.4, 3.65), loc=(7.85, 0, 2.05), mat=m_glass)
    add_box("EastFrameTop", (0.14, 11.7, 0.14), loc=(7.85, 0, 3.92), mat=m_aluminum)
    add_box("EastFrameBot", (0.14, 11.7, 0.10), loc=(7.85, 0, 0.25), mat=m_aluminum)
    for y_em in [-3.9, 0.0, 3.9]:
        add_box(f"EastMullion_{y_em}", (0.12, 0.08, 3.65), loc=(7.85, y_em, 2.05), mat=m_aluminum)

    # Roof Slab + Cool-Roof Solar Terrace + Perimeter Parapet + Green Sedum Strips
    add_box("RoofStructuralSlab", (17.2, 13.6, 0.30), loc=(0, -0.3, 4.32), mat=m_concrete, bevel=0.02)
    add_box("RoofCoolMembrane", (16.4, 12.6, 0.05), loc=(0, -0.2, 4.49), mat=m_cool_roof)
    # Parapet Walls around Rooftop (height 0.45m above roof deck -> Z = 4.5 to 4.95)
    add_box("ParapetN", (17.2, 0.24, 0.46), loc=(0, 6.38, 4.70), mat=m_concrete_dark, bevel=0.015)
    add_box("ParapetS", (17.2, 0.24, 0.46), loc=(0, -6.98, 4.70), mat=m_concrete_dark, bevel=0.015)
    add_box("ParapetE", (0.24, 13.6, 0.46), loc=(8.48, -0.3, 4.70), mat=m_concrete_dark, bevel=0.015)
    add_box("ParapetW", (0.24, 13.6, 0.46), loc=(-8.48, -0.3, 4.70), mat=m_concrete_dark, bevel=0.015)
    # Biophilic Green Sedum Roof Strips along South & East roof perimeter
    add_box("GreenRoofStripS", (15.8, 1.05, 0.16), loc=(0, -6.25, 4.58), mat=m_sedum, bevel=0.03)
    add_box("GreenRoofStripE", (1.05, 11.2, 0.16), loc=(7.75, -0.2, 4.58), mat=m_sedum, bevel=0.03)

    # Architectural South Overhang Pergola (Shades front patio!)
    add_box("PergolaBeamFront", (16.6, 0.22, 0.26), loc=(0, -9.6, 4.15), mat=m_glulam)
    for px in [-7.6, -2.5, 2.5, 7.6]:
        add_box(f"PergolaPost_{px}", (0.20, 0.20, 4.00), loc=(px, -9.6, 2.15), mat=m_glulam, bevel=0.015)
    for lx in range(-14, 15):
        add_box(f"PergolaLouver_{lx}", (0.10, 2.6, 0.18), loc=(lx * 0.56, -8.25, 4.24), mat=m_cedar)

    # Architectural Fascia Signboard (CanvasTexture backlit lettering mounted in Three.js)
    add_box("SignBacking", (5.2, 0.16, 0.72), loc=(0, -7.12, 4.72), mat=m_aluminum, bevel=0.02)
    add_box("SignGlowStripTop", (4.9, 0.06, 0.06), loc=(0, -7.21, 4.98), mat=m_led_eco)
    add_box("SignGlowStripBot", (4.9, 0.06, 0.06), loc=(0, -7.21, 4.46), mat=m_led_eco)

    # Exterior Rooftop Access Ladder (West-North exterior)
    for sx in [-8.28, -7.82]:
        add_cylinder(f"LadderRail_{sx}", 0.028, 4.85, loc=(sx, 5.2, 2.45), mat=m_aluminum)
    for r in range(13):
        add_cylinder(f"LadderRung_{r}", 0.018, 0.46, loc=(-8.05, 5.2, 0.45 + r * 0.35),
                     rot=(0, math.pi / 2, 0), mat=m_aluminum)

    # ---------------- INTERIOR COFFEE BAR & COUNTER ----------------
    # Main L-Shaped Barista Counter (X: -2.2 to +4.6, Y: 2.3)
    add_box("CounterBodyMain", (6.8, 0.88, 0.96), loc=(1.2, 2.35, 0.70), mat=m_oak, bevel=0.015)
    add_box("CounterKickMain", (6.72, 0.80, 0.10), loc=(1.2, 2.35, 0.25), mat=m_brass)
    add_box("CounterTopMain", (7.0, 1.04, 0.08), loc=(1.2, 2.35, 1.22), mat=m_terrazzo, bevel=0.015)
    add_box("CounterLEDStrip", (6.7, 0.04, 0.03), loc=(1.2, 1.88, 1.15), mat=m_led_warm)
    # Fluted oak slats along front face of counter
    for i in range(36):
        add_box(f"CounterFlute_{i}", (0.07, 0.04, 0.84), loc=(-2.05 + i * 0.185, 1.90, 0.71), mat=m_cedar)

    # Counter L-Return (West end of bar: X = -2.2, Y: 2.35 to 4.95)
    add_box("CounterBodyReturn", (0.88, 2.6, 0.96), loc=(-2.25, 3.65, 0.70), mat=m_oak, bevel=0.015)
    add_box("CounterTopReturn", (1.04, 2.75, 0.08), loc=(-2.25, 3.65, 1.22), mat=m_terrazzo, bevel=0.015)

    # Back Bar Credenza (against back wall: X: -1.8 to +5.6, Y: 5.15)
    add_box("BackBarCabinet", (7.4, 0.72, 0.92), loc=(1.9, 5.18, 0.68), mat=m_concrete_dark, bevel=0.015)
    add_box("BackBarCounterTop", (7.5, 0.78, 0.06), loc=(1.9, 5.18, 1.17), mat=m_terrazzo, bevel=0.01)

    # Floating Oak Shelves on Back Wall + Ceramic Cups & Jars
    for sh_i, sh_z in enumerate([2.15, 2.75]):
        add_box(f"BackShelf_{sh_i}", (5.8, 0.30, 0.05), loc=(1.5, 5.42, sh_z), mat=m_oak, bevel=0.008)
        add_box(f"BackShelfLED_{sh_i}", (5.6, 0.03, 0.02), loc=(1.5, 5.52, sh_z - 0.03), mat=m_led_warm)
        for m_i in range(9):
            mx = -1.1 + m_i * 0.62
            add_cylinder(f"ShelfMug_{sh_i}_{m_i}", 0.055, 0.11, loc=(mx, 5.42, sh_z + 0.08), mat=m_ceramic)

    # Note: Exactly 12 clickable architectural LED lights (led_light.glb) and 4 spinning
    # ceiling fans (ceiling_fan.glb) are placed in Three.js to match the café appliance datasheet.

    export_glb("cafe_building.glb")


# ---------------------------------------------------------------------------
# 2. SOLAR PANEL (Commercial Bifacial PV Module + Articulated Tilt Hinge)
# ---------------------------------------------------------------------------

def build_solar_panel():
    clear_scene()

    m_steel = make_mat("GalvSteel", (0.58, 0.60, 0.63), roughness=0.42, metallic=0.82)
    m_frame = make_mat("DarkAlumFrame", (0.10, 0.11, 0.13), roughness=0.28, metallic=0.88)
    m_cell = make_mat("MonoSiliconCell", (0.03, 0.08, 0.22), roughness=0.12, metallic=0.35, coat=0.85)
    m_busbar = make_mat("SilverBusbar", (0.82, 0.85, 0.88), roughness=0.22, metallic=0.92)
    m_backsheet = make_mat("PanelBacksheet", (0.88, 0.90, 0.92), roughness=0.45)
    m_jbox = make_mat("JunctionBox", (0.08, 0.08, 0.09), roughness=0.55)

    # Static Mounting Base (stays level on roof)
    base = add_empty("SolarMountBase", loc=(0, 0, 0))
    for sx in [-0.62, 0.62]:
        add_box(f"BallastRail_{sx}", (0.12, 1.05, 0.08), loc=(sx, 0, 0.04), mat=m_steel, bevel=0.01, parent=base)
        add_box(f"Stanchion_{sx}", (0.06, 0.07, 0.54), loc=(sx, 0.08, 0.33), mat=m_steel, bevel=0.008, parent=base)
        add_cylinder(f"HingePin_{sx}", 0.03, 0.12, loc=(sx, 0.08, 0.58), rot=(0, math.pi / 2, 0), mat=m_frame, parent=base)
    add_box("CrossBrace", (1.30, 0.05, 0.05), loc=(0, 0.08, 0.30), mat=m_steel, parent=base)

    # Articulated Tilt Assembly (pivots cleanly around local X at Z=0.58m!)
    tilt = add_empty("SolarTiltAssembly", loc=(0, 0.08, 0.58))

    # Main Structural Aluminum Frame (1.92m wide x 1.08m deep x 0.045m thick)
    add_box("PanelBack", (1.90, 1.06, 0.018), loc=(0, 0, 0.02), mat=m_backsheet, parent=tilt)
    add_box("FrameN", (1.94, 0.04, 0.05), loc=(0, 0.53, 0.03), mat=m_frame, bevel=0.005, parent=tilt)
    add_box("FrameS", (1.94, 0.04, 0.05), loc=(0, -0.53, 0.03), mat=m_frame, bevel=0.005, parent=tilt)
    add_box("FrameE", (0.04, 1.06, 0.05), loc=(0.95, 0, 0.03), mat=m_frame, bevel=0.005, parent=tilt)
    add_box("FrameW", (0.04, 1.06, 0.05), loc=(-0.95, 0, 0.03), mat=m_frame, bevel=0.005, parent=tilt)

    # Silicon Photovoltaic Cell Surface + Crisp Silver Busbar Grid (10 cols x 5 rows)
    add_box("SiliconArray", (1.84, 1.00, 0.012), loc=(0, 0, 0.042), mat=m_cell, parent=tilt)
    for ix in range(-4, 5):
        add_box(f"GridX_{ix}", (0.009, 0.99, 0.004), loc=(ix * 0.20, 0, 0.049), mat=m_busbar, parent=tilt)
    for iy in range(-2, 3):
        add_box(f"GridY_{iy}", (1.83, 0.008, 0.004), loc=(0, iy * 0.20, 0.049), mat=m_busbar, parent=tilt)

    # Rear Junction Box & Mounting Rails under panel
    add_box("JunctionBox", (0.18, 0.14, 0.04), loc=(0, 0.22, -0.01), mat=m_jbox, bevel=0.006, parent=tilt)
    for rx in [-0.62, 0.62]:
        add_box(f"TiltRail_{rx}", (0.05, 0.96, 0.04), loc=(rx, 0, -0.01), mat=m_steel, parent=tilt)

    export_glb("solar_panel.glb")


# ---------------------------------------------------------------------------
# 3. COMMERCIAL LiFePO4 BATTERY STORAGE WALL (40 kWh)
# ---------------------------------------------------------------------------

def build_battery_wall():
    clear_scene()

    m_chassis = make_mat("BattChassis", (0.14, 0.16, 0.19), roughness=0.35, metallic=0.6)
    m_front = make_mat("BattPearlFront", (0.86, 0.89, 0.91), roughness=0.26, metallic=0.15, coat=0.45)
    m_trim = make_mat("BattTrim", (0.07, 0.08, 0.10), roughness=0.4, metallic=0.75)
    m_copper = make_mat("BusbarCopper", (0.80, 0.43, 0.22), roughness=0.25, metallic=0.95)
    m_led = make_mat("BatteryStatusLED", (0.10, 0.95, 0.55), roughness=0.15,
                     emission=(0.10, 0.98, 0.55), emission_strength=4.5)

    # Plinth & Main Enclosure (1.42m W x 0.54m D x 2.04m H)
    add_box("BattPlinth", (1.44, 0.56, 0.10), loc=(0, 0, 0.05), mat=m_trim, bevel=0.01)
    add_box("BattCore", (1.38, 0.50, 1.88), loc=(0, 0.02, 1.04), mat=m_chassis, bevel=0.02)

    # 4 Stacked Modular 10 kWh LiFePO4 Battery Packs on Front Face
    for i in range(4):
        z_mod = 0.34 + i * 0.45
        add_box(f"BattModule_{i}", (1.16, 0.07, 0.39), loc=(-0.06, -0.25, z_mod), mat=m_front, bevel=0.018)
        add_box(f"BattHandle_{i}", (0.34, 0.03, 0.03), loc=(-0.06, -0.295, z_mod + 0.12), mat=m_trim, bevel=0.005)
        add_box(f"BattBadge_{i}", (0.14, 0.01, 0.025), loc=(-0.48, -0.288, z_mod - 0.12), mat=m_led)

    # Vertical Dynamic SoC Status Bar (named for live scaling/recoloring in Three.js!)
    add_box("BatteryLEDTrack", (0.08, 0.04, 1.72), loc=(0.59, -0.25, 1.04), mat=m_trim, bevel=0.01)
    add_box("BatteryStatusLED", (0.042, 0.03, 1.62), loc=(0.59, -0.275, 1.04), mat=m_led, bevel=0.008)

    # Side Cooling Louvers & Top DC Copper Busbar Terminals
    for s in [-1, 1]:
        for v in range(7):
            add_box(f"Vent_{s}_{v}", (0.04, 0.32, 0.035), loc=(s * 0.70, 0.02, 0.50 + v * 0.18), mat=m_trim)
    add_box("TopConduitBox", (0.58, 0.30, 0.16), loc=(0, 0.04, 2.04), mat=m_trim, bevel=0.015)
    for cx in [-0.14, 0.14]:
        add_cylinder(f"DCBusbar_{cx}", 0.035, 0.14, loc=(cx, 0.04, 2.16), mat=m_copper)

    export_glb("battery_wall.glb", protected_names={"BatteryStatusLED"})


# ---------------------------------------------------------------------------
# 4. SMART HYBRID MPPT INVERTER
# ---------------------------------------------------------------------------

def build_smart_inverter():
    clear_scene()

    m_body = make_mat("InvBody", (0.16, 0.18, 0.21), roughness=0.34, metallic=0.72)
    m_face = make_mat("InvFace", (0.90, 0.92, 0.94), roughness=0.25, metallic=0.2, coat=0.4)
    m_fin = make_mat("InvHeatsink", (0.09, 0.10, 0.12), roughness=0.45, metallic=0.85)
    m_screen = make_mat("InvScreen", (0.05, 0.65, 0.92), roughness=0.1,
                        emission=(0.08, 0.75, 1.0), emission_strength=3.2)
    m_safety_red = make_mat("SafetyRed", (0.85, 0.12, 0.10), roughness=0.35)
    m_safety_yel = make_mat("SafetyYellow", (0.95, 0.75, 0.08), roughness=0.35)
    m_green_led = make_mat("InvGreenLED", (0.15, 0.95, 0.45), roughness=0.1,
                           emission=(0.15, 0.98, 0.48), emission_strength=4.5)

    # Pedestal Stand + Main Inverter Enclosure (grounded cleanly at Z=0, total height 1.75m)
    add_box("InvStandBase", (0.76, 0.44, 0.06), loc=(0, 0, 0.03), mat=m_fin, bevel=0.01)
    for px in [-0.26, 0.26]:
        add_box(f"InvStandLeg_{px}", (0.07, 0.07, 0.68), loc=(px, 0.04, 0.38), mat=m_fin)

    add_box("InvChassis", (0.84, 0.30, 1.04), loc=(0, 0.02, 1.22), mat=m_body, bevel=0.025)
    add_box("InvFrontCover", (0.76, 0.06, 0.94), loc=(0, -0.14, 1.22), mat=m_face, bevel=0.02)

    # Rear Extruded Aluminum Heatsink Fins
    for i in range(11):
        add_box(f"HeatsinkFin_{i}", (0.025, 0.08, 0.96), loc=(-0.35 + i * 0.07, 0.19, 1.22), mat=m_fin)

    # Telemetry LCD Screen & Glowing Status Strip
    add_box("InvScreenBezel", (0.44, 0.02, 0.28), loc=(0, -0.175, 1.38), mat=m_fin, bevel=0.008)
    add_box("InvScreenGlow", (0.38, 0.015, 0.22), loc=(0, -0.185, 1.38), mat=m_screen)
    add_box("InvStatusBar", (0.48, 0.015, 0.028), loc=(0, -0.18, 1.12), mat=m_green_led)

    # DC Isolator Rotary Safety Switch
    add_box("IsolatorPlate", (0.14, 0.03, 0.14), loc=(-0.22, -0.18, 0.92), mat=m_safety_yel, bevel=0.008)
    add_box("IsolatorKnob", (0.09, 0.045, 0.035), loc=(-0.22, -0.20, 0.92), rot=(0, 0.4, 0), mat=m_safety_red, bevel=0.005)

    # Bottom Cable Glands (PV In, Battery DC, AC Out)
    for gx in [-0.26, -0.09, 0.09, 0.26]:
        add_cylinder(f"CableGland_{gx}", 0.032, 0.12, loc=(gx, 0.0, 0.65), mat=m_fin)

    export_glb("smart_inverter.glb")


# ---------------------------------------------------------------------------
# 5. AI ORDERING KIOSK
# ---------------------------------------------------------------------------

def build_ai_kiosk():
    clear_scene()

    m_bamboo = make_mat("KioskBamboo", (0.72, 0.56, 0.34), roughness=0.42)
    m_alum = make_mat("KioskAlum", (0.14, 0.15, 0.18), roughness=0.28, metallic=0.82)
    m_screen = make_mat("KioskScreen", (0.06, 0.14, 0.19), roughness=0.08,
                        emission=(0.12, 0.72, 0.65), emission_strength=1.8, coat=0.7)
    m_accent = make_mat("KioskAIAccent", (0.18, 0.94, 0.72), roughness=0.15,
                        emission=(0.18, 0.96, 0.74), emission_strength=4.2)
    m_nfc = make_mat("NFCPad", (0.09, 0.10, 0.12), roughness=0.35)

    # Weighted Base & Sculptural Column
    add_box("KioskBase", (0.64, 0.58, 0.06), loc=(0, 0, 0.03), mat=m_alum, bevel=0.015)
    add_box("KioskColumn", (0.34, 0.22, 1.05), loc=(0, 0.06, 0.58), mat=m_bamboo, bevel=0.025)
    add_box("KioskSpine", (0.14, 0.25, 1.02), loc=(0, 0.09, 0.58), mat=m_alum, bevel=0.015)

    # Angled Interactive 27-inch Display Chassis
    ang = math.radians(16)
    add_box("DisplayFrame", (0.58, 0.07, 0.86), loc=(0, -0.02, 1.38), rot=(ang, 0, 0), mat=m_alum, bevel=0.02)
    add_box("DisplayBambooSideL", (0.035, 0.08, 0.86), loc=(-0.295, -0.02, 1.38), rot=(ang, 0, 0), mat=m_bamboo, bevel=0.01)
    add_box("DisplayBambooSideR", (0.035, 0.08, 0.86), loc=(0.295, -0.02, 1.38), rot=(ang, 0, 0), mat=m_bamboo, bevel=0.01)
    add_box("DisplayScreen", (0.50, 0.02, 0.76), loc=(0, -0.055, 1.38), rot=(ang, 0, 0), mat=m_screen)

    # Glowing AI Voice Ring & Top Vision Camera Bar
    add_box("CameraBar", (0.28, 0.06, 0.06), loc=(0, 0.09, 1.84), mat=m_alum, bevel=0.015)
    add_cylinder("AIVisionLens", 0.024, 0.03, loc=(0, 0.055, 1.84), rot=(math.pi / 2, 0, 0), mat=m_accent)
    add_box("ScreenGlowBar", (0.42, 0.015, 0.025), loc=(0, -0.068, 1.04), rot=(ang, 0, 0), mat=m_accent)

    # Contactless NFC Shelf
    add_box("NFCShelf", (0.38, 0.24, 0.045), loc=(0, -0.17, 0.94), mat=m_bamboo, bevel=0.01)
    add_box("NFCPad", (0.14, 0.14, 0.02), loc=(0, -0.20, 0.97), mat=m_nfc, bevel=0.005)
    add_box("NFCRing", (0.09, 0.09, 0.008), loc=(0, -0.20, 0.982), mat=m_accent)

    export_glb("ai_kiosk.glb")


# ---------------------------------------------------------------------------
# 6. 6-AXIS ARTICULATED ROBOTIC BARISTA ARM (Named Joints for Live Animation)
# ---------------------------------------------------------------------------

def build_robo_barista():
    clear_scene()

    m_white = make_mat("RoboWhite", (0.93, 0.94, 0.95), roughness=0.22, coat=0.55)
    m_titanium = make_mat("RoboTitanium", (0.34, 0.37, 0.40), roughness=0.26, metallic=0.88)
    m_dark = make_mat("RoboJointDark", (0.10, 0.11, 0.13), roughness=0.35, metallic=0.75)
    m_led = make_mat("RoboEcoLED", (0.16, 0.95, 0.65), roughness=0.1,
                     emission=(0.16, 0.96, 0.66), emission_strength=4.0)

    # Pedestal Base (mounted on barista counter)
    add_cylinder("BaristaBaseFlange", 0.22, 0.06, loc=(0, 0, 0.03), mat=m_dark)
    add_cylinder("BaristaPedestal", 0.14, 0.22, loc=(0, 0, 0.17), mat=m_titanium)
    add_cylinder("BaristaBaseLED", 0.146, 0.022, loc=(0, 0, 0.26), mat=m_led)

    # Turret Pivot (rotates around Z in Blender -> Y in Three.js)
    turret = add_empty("BaristaTurret", loc=(0, 0, 0.28))
    add_cylinder("TurretHousing", 0.13, 0.18, loc=(0, 0, 0.09), mat=m_white, parent=turret)
    add_cylinder("ShoulderServo", 0.095, 0.24, loc=(0, 0, 0.18), rot=(0, math.pi / 2, 0), mat=m_titanium, parent=turret)

    # Upper Arm Pivot
    upper = add_empty("BaristaUpperArm", loc=(0, 0, 0.18), parent=turret)
    add_box("UpperArmLink", (0.11, 0.12, 0.56), loc=(0.06, 0, 0.28), mat=m_white, bevel=0.025, parent=upper)
    add_cylinder("ElbowServo", 0.08, 0.20, loc=(0.0, 0, 0.56), rot=(0, math.pi / 2, 0), mat=m_dark, parent=upper)
    add_cylinder("ElbowRingLED", 0.084, 0.02, loc=(0.105, 0, 0.56), rot=(0, math.pi / 2, 0), mat=m_led, parent=upper)

    # Forearm Pivot
    fore = add_empty("BaristaForearm", loc=(0, 0, 0.56), parent=upper)
    add_box("ForearmLink", (0.09, 0.09, 0.48), loc=(-0.05, -0.22, 0.06), rot=(math.radians(78), 0, 0),
            mat=m_white, bevel=0.02, parent=fore)
    add_cylinder("WristServo", 0.06, 0.13, loc=(-0.05, -0.45, 0.10), rot=(math.pi / 2, 0, 0), mat=m_titanium, parent=fore)

    # End-Effector Wrist & Dual-Finger Espresso Gripper
    wrist = add_empty("BaristaWrist", loc=(-0.05, -0.49, 0.10), parent=fore)
    add_cylinder("GripperMount", 0.05, 0.08, loc=(0, -0.04, 0), rot=(math.pi / 2, 0, 0), mat=m_dark, parent=wrist)
    add_box("GripperPalm", (0.14, 0.04, 0.045), loc=(0, -0.09, 0), mat=m_titanium, bevel=0.008, parent=wrist)
    add_box("FingerL", (0.022, 0.11, 0.028), loc=(-0.055, -0.15, 0), mat=m_dark, bevel=0.004, parent=wrist)
    add_box("FingerR", (0.022, 0.11, 0.028), loc=(0.055, -0.15, 0), mat=m_dark, bevel=0.004, parent=wrist)

    export_glb("robo_barista.glb")


# ---------------------------------------------------------------------------
# 7. AUTONOMOUS LIDAR SERVING ROBOT
# ---------------------------------------------------------------------------

def build_robo_server():
    clear_scene()

    m_shell = make_mat("BotCreamShell", (0.94, 0.93, 0.90), roughness=0.22, coat=0.55)
    m_bamboo = make_mat("BotBamboo", (0.68, 0.50, 0.28), roughness=0.4)
    m_dark = make_mat("BotChassisDark", (0.11, 0.12, 0.14), roughness=0.35, metallic=0.6)
    m_visor = make_mat("BotVisor", (0.04, 0.06, 0.09), roughness=0.06, coat=0.9)
    m_eye = make_mat("BotEyeGlow", (0.20, 0.95, 0.82), roughness=0.1,
                     emission=(0.20, 0.98, 0.85), emission_strength=4.5)
    m_cup = make_mat("BotLatteCup", (0.96, 0.95, 0.92), roughness=0.2, coat=0.4)
    m_coffee = make_mat("BotCoffee", (0.24, 0.13, 0.07), roughness=0.18)
    m_pastry = make_mat("BotCroissant", (0.76, 0.46, 0.18), roughness=0.68)

    # Omnidirectional Drive Base + Underglow Ring
    add_cylinder("BotWheelBase", 0.27, 0.16, loc=(0, 0, 0.09), mat=m_dark)
    add_cylinder("BotGlowRing", 0.278, 0.024, loc=(0, 0, 0.06), mat=m_eye)
    add_cylinder("BotSkirt", 0.26, 0.12, radius2=0.22, loc=(0, 0, 0.22), mat=m_shell)

    # Dual Curved Spine Pillars & 3 Cantilevered Serving Trays
    for sx in [-0.17, 0.17]:
        add_box(f"BotSpine_{sx}", (0.065, 0.12, 0.86), loc=(sx, 0.13, 0.68), mat=m_shell, bevel=0.02)
        add_box(f"BotSpineAccent_{sx}", (0.015, 0.05, 0.78), loc=(sx * 1.18, 0.13, 0.68), mat=m_bamboo)

    tray_heights = [0.40, 0.68, 0.95]
    for idx, tz in enumerate(tray_heights):
        add_box(f"Tray_{idx}", (0.44, 0.36, 0.032), loc=(0, -0.02, tz), mat=m_bamboo, bevel=0.012)
        add_box(f"TrayRim_{idx}", (0.45, 0.37, 0.015), loc=(0, -0.02, tz - 0.015), mat=m_dark, bevel=0.005)

    # Coffee Cups & Croissant on Top & Mid Trays
    for cx in [-0.10, 0.10]:
        add_cylinder(f"ServeCup_{cx}", 0.045, 0.095, radius2=0.052, loc=(cx, -0.04, 1.015), mat=m_cup)
        add_cylinder(f"ServeCoffee_{cx}", 0.044, 0.01, loc=(cx, -0.04, 1.058), mat=m_coffee)
    add_sphere("ServeCroissant", 0.055, loc=(0.0, -0.02, 0.73), scale=(1.5, 0.9, 0.65), mat=m_pastry)

    # Friendly Head Unit + Expressive OLED Face Visor
    add_box("BotHead", (0.36, 0.22, 0.22), loc=(0, 0.05, 1.18), mat=m_shell, bevel=0.05)
    add_box("RobotFace", (0.28, 0.04, 0.13), loc=(0, -0.055, 1.18), mat=m_visor, bevel=0.015)
    # Two Glowing Friendly Eyes
    add_sphere("EyeL", 0.022, loc=(-0.065, -0.075, 1.19), scale=(1.2, 0.4, 1.0), mat=m_eye)
    add_sphere("EyeR", 0.022, loc=(0.065, -0.075, 1.19), scale=(1.2, 0.4, 1.0), mat=m_eye)

    # 360° Rotating LIDAR Sensor Dome on Top
    lidar = add_empty("RobotLidar", loc=(0, 0.05, 1.31))
    add_cylinder("LidarBase", 0.065, 0.045, loc=(0, 0, 0.02), mat=m_dark, parent=lidar)
    add_cylinder("LidarBand", 0.067, 0.016, loc=(0, 0, 0.028), mat=m_eye, parent=lidar)

    export_glb("robo_server.glb")


# ---------------------------------------------------------------------------
# 8. ECO-SMART DUAL-GROUP INDUCTION ESPRESSO MACHINE
# ---------------------------------------------------------------------------

def build_smart_espresso():
    clear_scene()

    m_chrome = make_mat("EspressoChrome", (0.86, 0.88, 0.90), roughness=0.14, metallic=0.95)
    m_green = make_mat("EspressoSage", (0.12, 0.30, 0.24), roughness=0.28, metallic=0.25, coat=0.6)
    m_dark = make_mat("EspressoDark", (0.09, 0.09, 0.10), roughness=0.4)
    m_hopper = make_mat("SmokedHopper", (0.18, 0.13, 0.10), roughness=0.12, alpha=0.45)
    m_beans = make_mat("CoffeeBeans", (0.16, 0.09, 0.05), roughness=0.72)
    m_display = make_mat("EspressoOLED", (0.15, 0.88, 0.68), roughness=0.1,
                         emission=(0.15, 0.92, 0.70), emission_strength=3.0)
    m_ceramic = make_mat("CupCeramic", (0.95, 0.94, 0.91), roughness=0.22, coat=0.4)

    # Drip Tray & Base
    add_box("EspressoBase", (0.88, 0.56, 0.08), loc=(0, 0, 0.04), mat=m_chrome, bevel=0.012)
    add_box("DripGrate", (0.80, 0.20, 0.015), loc=(0, -0.16, 0.085), mat=m_dark)

    # Rear Boiler Housing & Side Sculpted Forest-Green Panels
    add_box("BoilerBody", (0.84, 0.34, 0.44), loc=(0, 0.09, 0.29), mat=m_chrome, bevel=0.02)
    add_box("SidePanelL", (0.05, 0.44, 0.46), loc=(-0.43, 0.04, 0.29), mat=m_green, bevel=0.018)
    add_box("SidePanelR", (0.05, 0.44, 0.46), loc=(0.43, 0.04, 0.29), mat=m_green, bevel=0.018)

    # Overhanging Group Head Hood + Smart OLED Bar
    add_box("GroupHood", (0.82, 0.24, 0.14), loc=(0, -0.14, 0.44), mat=m_chrome, bevel=0.015)
    add_box("SmartOLED", (0.24, 0.015, 0.06), loc=(0, -0.262, 0.45), mat=m_display)

    # Dual Group Heads, Portafilters, and Steam Wands
    for gx in [-0.22, 0.22]:
        add_cylinder(f"GroupHead_{gx}", 0.055, 0.08, loc=(gx, -0.16, 0.34), mat=m_chrome)
        add_cylinder(f"Portafilter_{gx}", 0.048, 0.055, loc=(gx, -0.16, 0.275), mat=m_dark)
        add_cylinder(f"PFHandle_{gx}", 0.016, 0.15, loc=(gx, -0.25, 0.265), rot=(math.radians(82), 0, 0), mat=m_dark)
        # Espresso cup under group head
        add_cylinder(f"BrewCup_{gx}", 0.036, 0.075, loc=(gx, -0.16, 0.13), mat=m_ceramic)

    for wx in [-0.36, 0.36]:
        add_cylinder(f"SteamWand_{wx}", 0.008, 0.24, loc=(wx, -0.18, 0.27), rot=(0.25, 0.15 * (1 if wx > 0 else -1), 0), mat=m_chrome)

    # Dual Conical Bean Hoppers on Top + Warming Cups
    for hx in [-0.22, 0.22]:
        add_cylinder(f"HopperCollar_{hx}", 0.065, 0.05, loc=(hx, 0.12, 0.53), mat=m_dark)
        add_cylinder(f"BeanFill_{hx}", 0.09, 0.12, radius2=0.06, loc=(hx, 0.12, 0.62), mat=m_beans)
        add_cylinder(f"HopperGlass_{hx}", 0.065, 0.22, radius2=0.125, loc=(hx, 0.12, 0.66), mat=m_hopper)
        add_cylinder(f"HopperLid_{hx}", 0.13, 0.02, loc=(hx, 0.12, 0.775), mat=m_dark)

    # Stack of warming ceramic cups on top tray
    for cx in [-0.04, 0.05]:
        add_cylinder(f"TopCup_{cx}", 0.038, 0.075, loc=(cx, 0.02, 0.55), mat=m_ceramic)

    export_glb("smart_espresso.glb")


# ---------------------------------------------------------------------------
# 9. LOW-E SMART DISPLAY FRIDGE & BAKERY CHILLER
# ---------------------------------------------------------------------------

def build_smart_fridge():
    clear_scene()

    m_base = make_mat("FridgeCharcoal", (0.14, 0.15, 0.17), roughness=0.35, metallic=0.65)
    m_oak = make_mat("FridgeOak", (0.58, 0.40, 0.24), roughness=0.45)
    m_steel = make_mat("FridgeSteel", (0.82, 0.84, 0.86), roughness=0.22, metallic=0.88)
    m_glass = make_mat("FridgeGlass", (0.78, 0.92, 0.95), roughness=0.05, alpha=0.22)
    m_led = make_mat("FridgeCoolLED", (0.88, 0.96, 1.0), roughness=0.1,
                     emission=(0.85, 0.95, 1.0), emission_strength=3.5)
    m_bottle_g = make_mat("MatchaBottle", (0.26, 0.68, 0.34), roughness=0.18, coat=0.6)
    m_bottle_b = make_mat("ColdBrewBottle", (0.20, 0.11, 0.06), roughness=0.16, coat=0.6)
    m_pastry = make_mat("BakeryPastry", (0.78, 0.50, 0.22), roughness=0.65)

    # Insulated Compressor Base (1.44m W x 0.72m D x 1.32m H)
    add_box("FridgeBase", (1.44, 0.72, 0.54), loc=(0, 0, 0.27), mat=m_base, bevel=0.015)
    add_box("FridgeOakFront", (1.36, 0.04, 0.46), loc=(0, -0.36, 0.27), mat=m_oak, bevel=0.01)

    # Glass Display Hood & Frame
    add_box("FridgeDeck", (1.40, 0.68, 0.04), loc=(0, 0, 0.56), mat=m_steel)
    add_box("FridgeTop", (1.44, 0.58, 0.06), loc=(0, 0.06, 1.29), mat=m_base, bevel=0.015)
    add_box("FridgeTopLED", (1.30, 0.05, 0.02), loc=(0, -0.14, 1.25), mat=m_led)
    # Corner Posts
    for sx in [-0.70, 0.70]:
        add_box(f"PostRear_{sx}", (0.04, 0.04, 0.74), loc=(sx, 0.34, 0.92), mat=m_base)
        add_box(f"PostFront_{sx}", (0.04, 0.04, 0.74), loc=(sx, -0.26, 0.92), rot=(0.14, 0, 0), mat=m_base)
    # Transparent Low-E Glass Panels
    add_box("GlassFront", (1.38, 0.02, 0.72), loc=(0, -0.26, 0.92), rot=(0.14, 0, 0), mat=m_glass)
    add_box("GlassSideL", (0.02, 0.62, 0.72), loc=(-0.70, 0.04, 0.92), mat=m_glass)
    add_box("GlassSideR", (0.02, 0.62, 0.72), loc=(0.70, 0.04, 0.92), mat=m_glass)

    # Internal Glass Shelves + Populated Chilled Drinks & Artisan Pastries
    add_box("MidShelf", (1.34, 0.44, 0.02), loc=(0, 0.05, 0.92), mat=m_glass)
    for i in range(6):
        bx = -0.52 + i * 0.21
        mat_b = m_bottle_g if i % 2 == 0 else m_bottle_b
        add_cylinder(f"DrinkBottle_{i}", 0.036, 0.19, loc=(bx, 0.05, 0.68), mat=mat_b)
        add_sphere(f"Pastry_{i}", 0.055, loc=(bx, 0.04, 0.98), scale=(1.2, 0.95, 0.65), mat=m_pastry)

    export_glb("smart_fridge.glb")


# ---------------------------------------------------------------------------
# 10. SUSTAINABLE OAK CAFE TABLE SET (Table + 2 Chairs + Cups + Qi Pad)
# ---------------------------------------------------------------------------

def build_cafe_table_set():
    clear_scene()

    m_oak = make_mat("TableOak", (0.62, 0.43, 0.25), roughness=0.38, coat=0.2)
    m_metal = make_mat("TableBlackSteel", (0.12, 0.13, 0.15), roughness=0.35, metallic=0.82)
    m_fabric = make_mat("ChairSageFabric", (0.30, 0.44, 0.36), roughness=0.88)
    m_qi = make_mat("SolarQiPad", (0.10, 0.88, 0.62), roughness=0.2,
                    emission=(0.10, 0.90, 0.62), emission_strength=2.0)
    m_cup = make_mat("TableCup", (0.94, 0.92, 0.88), roughness=0.2, coat=0.45)
    m_leaf = make_mat("MiniSucculent", (0.22, 0.56, 0.32), roughness=0.6)
    m_pot = make_mat("MiniPot", (0.78, 0.46, 0.32), roughness=0.72)

    # Center Pedestal Oak Table (0.94m dia x 0.75m tall)
    add_cylinder("TableFoot", 0.28, 0.035, loc=(0, 0, 0.018), mat=m_metal)
    add_cylinder("TablePillar", 0.045, 0.70, loc=(0, 0, 0.37), mat=m_metal)
    add_cylinder("TableTop", 0.48, 0.042, loc=(0, 0, 0.735), segs=32, mat=m_oak)
    # Wireless Solar Qi Charging Ring & Ceramic Cup + Mini Succulent
    add_cylinder("QiPad", 0.065, 0.008, loc=(0, 0, 0.758), mat=m_metal)
    add_cylinder("QiRing", 0.045, 0.010, loc=(0, 0, 0.759), mat=m_qi)
    add_cylinder("CoffeeCup1", 0.042, 0.085, loc=(-0.22, 0.08, 0.798), mat=m_cup)
    add_cylinder("SucculentPot", 0.042, 0.075, loc=(0.20, -0.12, 0.794), mat=m_pot)
    add_sphere("SucculentTop", 0.048, loc=(0.20, -0.12, 0.845), scale=(1.1, 1.1, 0.75), mat=m_leaf)

    # Two Ergonomic Scandinavian Café Chairs (Left & Right)
    for side in [-1, 1]:
        cx = side * 0.76
        # 4 Tapered Timber Legs
        for lx in [-0.17, 0.17]:
            for ly in [-0.17, 0.17]:
                add_cylinder(f"ChairLeg_{side}_{lx}_{ly}", 0.018, 0.46,
                             loc=(cx + lx, ly, 0.23), mat=m_oak)
        # Cushioned Seat
        add_box(f"ChairSeat_{side}", (0.44, 0.44, 0.055), loc=(cx, 0, 0.465), mat=m_fabric, bevel=0.02)
        # Backrest Posts & Curved Oak Backrest
        bx = cx + side * 0.20
        for ly in [-0.16, 0.16]:
            add_cylinder(f"BackPost_{side}_{ly}", 0.016, 0.40, loc=(bx, ly, 0.66), mat=m_oak)
        add_box(f"BackRest_{side}", (0.045, 0.42, 0.18), loc=(bx, 0, 0.78), mat=m_oak, bevel=0.018)

    export_glb("cafe_table_set.glb")


# ---------------------------------------------------------------------------
# 11. BIOPHILIC HYDROPONIC HERB & AIR-PURIFYING PLANTER TOWER
# ---------------------------------------------------------------------------

def build_indoor_planter():
    clear_scene()

    m_pot = make_mat("TerracottaPot", (0.72, 0.44, 0.30), roughness=0.68)
    m_soil = make_mat("HydroSubstrate", (0.18, 0.14, 0.11), roughness=0.92)
    m_tower = make_mat("HydroWhite", (0.90, 0.92, 0.91), roughness=0.28, coat=0.3)
    m_leaf1 = make_mat("FoliageDeep", (0.14, 0.44, 0.20), roughness=0.55)
    m_leaf2 = make_mat("FoliageBright", (0.24, 0.60, 0.26), roughness=0.52)
    m_grow = make_mat("GrowRingLED", (1.0, 0.85, 0.92), roughness=0.1,
                      emission=(1.0, 0.84, 0.92), emission_strength=3.2)

    # Fluted Base Reservoir Planter
    add_cylinder("PlanterBasin", 0.34, 0.42, radius2=0.38, loc=(0, 0, 0.21), mat=m_pot)
    add_cylinder("PlanterSoil", 0.34, 0.04, loc=(0, 0, 0.41), mat=m_soil)

    # Vertical Hydroponic Column & Lush Layered Foliage Clusters
    add_cylinder("HydroColumn", 0.12, 1.25, loc=(0, 0, 1.02), mat=m_tower)
    add_cylinder("GrowHalo", 0.28, 0.025, loc=(0, 0, 1.72), mat=m_grow)
    for rx in [-0.24, 0.24]:
        add_cylinder(f"GrowStrut_{rx}", 0.012, 0.35, loc=(rx, 0, 1.54), mat=m_tower)

    for tier in range(4):
        tz = 0.56 + tier * 0.28
        count = 6
        for k in range(count):
            ang = (k / count) * math.pi * 2 + tier * 0.5
            r = 0.22 - tier * 0.02
            lx = math.cos(ang) * r
            ly = math.sin(ang) * r
            mat_l = m_leaf1 if (k + tier) % 2 == 0 else m_leaf2
            add_sphere(f"Leaf_{tier}_{k}", 0.13, loc=(lx, ly, tz),
                       scale=(1.3, 0.9, 0.65), mat=mat_l)

    add_sphere("TopCanopy", 0.18, loc=(0, 0, 1.62), scale=(1.2, 1.2, 0.7), mat=m_leaf2)

    export_glb("indoor_planter.glb")


# ---------------------------------------------------------------------------
# 12. ARCHITECTURAL 12W LED LIGHT FIXTURE (Qty: 12 in Café)
# ---------------------------------------------------------------------------

def build_led_light():
    clear_scene()

    m_alum = make_mat("LedFixtureAlum", (0.13, 0.14, 0.16), roughness=0.32, metallic=0.84)
    m_brass = make_mat("LedFixtureBrass", (0.78, 0.60, 0.27), roughness=0.25, metallic=0.9)
    m_bulb = make_mat("LedBulbGlow", (1.0, 0.90, 0.70), roughness=0.12,
                      emission=(1.0, 0.88, 0.62), emission_strength=4.2)

    # Ceiling mount at Z=0 hanging down to Z=-0.62
    add_cylinder("LedCanopy", 0.09, 0.04, loc=(0, 0, -0.02), mat=m_alum)
    add_cylinder("LedRod", 0.012, 0.44, loc=(0, 0, -0.24), mat=m_alum)
    add_cylinder("LedShade", 0.20, 0.14, radius2=0.075, loc=(0, 0, -0.50), mat=m_brass)
    add_sphere("LedDiffuser", 0.075, loc=(0, 0, -0.57), scale=(1.0, 1.0, 0.7), mat=m_bulb)

    export_glb("led_light.glb", protected_names={"LedDiffuser"})


# ---------------------------------------------------------------------------
# 13. COMMERCIAL 65W CEILING FAN (Qty: 4 in Café, Animated FanBlades)
# ---------------------------------------------------------------------------

def build_ceiling_fan():
    clear_scene()

    m_metal = make_mat("FanMotorMetal", (0.16, 0.17, 0.20), roughness=0.3, metallic=0.85)
    m_oak = make_mat("FanOakBlade", (0.56, 0.37, 0.21), roughness=0.42)
    m_brass = make_mat("FanBrassRing", (0.76, 0.58, 0.26), roughness=0.26, metallic=0.9)

    # Ceiling mount at Z=0 hanging down to Z=-0.36
    add_cylinder("FanCanopy", 0.11, 0.05, loc=(0, 0, -0.025), mat=m_metal)
    add_cylinder("FanDownrod", 0.022, 0.26, loc=(0, 0, -0.16), mat=m_metal)

    blades = add_empty("FanBlades", loc=(0, 0, -0.32))
    add_cylinder("FanHub", 0.14, 0.09, loc=(0, 0, 0), mat=m_metal, parent=blades)
    add_cylinder("FanAccent", 0.146, 0.02, loc=(0, 0, -0.02), mat=m_brass, parent=blades)
    for i in range(4):
        ang = i * (math.pi / 2)
        bx = math.cos(ang) * 0.44
        by = math.sin(ang) * 0.44
        add_box(f"Blade_{i}", (0.66, 0.15, 0.016), loc=(bx, by, -0.01),
                rot=(0.14, 0, ang), mat=m_oak, bevel=0.006, parent=blades)

    export_glb("ceiling_fan.glb")


# ---------------------------------------------------------------------------
# 14. COMMERCIAL 250W BURR COFFEE GRINDER (Qty: 1)
# ---------------------------------------------------------------------------

def build_coffee_grinder():
    clear_scene()

    m_body = make_mat("GrinderDark", (0.12, 0.14, 0.16), roughness=0.3, metallic=0.72)
    m_chrome = make_mat("GrinderChrome", (0.85, 0.87, 0.89), roughness=0.16, metallic=0.92)
    m_hopper = make_mat("GrinderHopperGlass", (0.20, 0.14, 0.10), roughness=0.1, alpha=0.42)
    m_beans = make_mat("GrinderBeans", (0.17, 0.09, 0.05), roughness=0.74)
    m_oled = make_mat("GrinderOLED", (0.16, 0.90, 0.72), roughness=0.1,
                      emission=(0.16, 0.92, 0.72), emission_strength=3.0)

    add_box("GrinderBase", (0.24, 0.30, 0.05), loc=(0, 0, 0.025), mat=m_body, bevel=0.008)
    add_cylinder("GrinderTower", 0.095, 0.30, loc=(0, 0.03, 0.20), mat=m_body)
    add_box("GrinderChute", (0.08, 0.12, 0.10), loc=(0, -0.07, 0.25), mat=m_chrome, bevel=0.008)
    add_box("GrinderDisplay", (0.07, 0.015, 0.045), loc=(0, -0.132, 0.27), mat=m_oled)
    add_box("GrinderFork", (0.09, 0.09, 0.015), loc=(0, -0.09, 0.12), mat=m_chrome)
    add_cylinder("GrinderBeansFill", 0.085, 0.13, radius2=0.115, loc=(0, 0.03, 0.43), mat=m_beans)
    add_cylinder("GrinderHopper", 0.075, 0.24, radius2=0.135, loc=(0, 0.03, 0.47), mat=m_hopper)
    add_cylinder("GrinderLid", 0.14, 0.022, loc=(0, 0.03, 0.60), mat=m_body)

    export_glb("coffee_grinder.glb")


# ---------------------------------------------------------------------------
# 15. COMMERCIAL 1,200W MICROWAVE OVEN (Qty: 1)
# ---------------------------------------------------------------------------

def build_microwave():
    clear_scene()

    m_steel = make_mat("MicroSteel", (0.76, 0.79, 0.82), roughness=0.26, metallic=0.86)
    m_dark = make_mat("MicroChassis", (0.14, 0.15, 0.17), roughness=0.38, metallic=0.55)
    m_door = make_mat("MicroGlassDoor", (0.06, 0.08, 0.10), roughness=0.08, coat=0.85)
    m_led = make_mat("MicroTimerLED", (0.18, 0.96, 0.62), roughness=0.1,
                     emission=(0.18, 0.98, 0.62), emission_strength=3.6)

    # 0.56m W x 0.42m D x 0.34m H
    add_box("MicroBody", (0.56, 0.42, 0.34), loc=(0, 0, 0.17), mat=m_steel, bevel=0.014)
    add_box("MicroDoorFrame", (0.38, 0.03, 0.29), loc=(-0.07, -0.21, 0.17), mat=m_dark, bevel=0.008)
    add_box("MicroWindow", (0.31, 0.015, 0.21), loc=(-0.07, -0.222, 0.17), mat=m_door)
    add_box("MicroHandle", (0.022, 0.045, 0.22), loc=(0.095, -0.24, 0.17), mat=m_steel, bevel=0.005)
    add_box("MicroControlPanel", (0.13, 0.02, 0.29), loc=(0.20, -0.21, 0.17), mat=m_dark, bevel=0.006)
    add_box("MicroTimer", (0.09, 0.01, 0.042), loc=(0.20, -0.222, 0.25), mat=m_led)
    add_cylinder("MicroDial", 0.025, 0.025, loc=(0.20, -0.228, 0.12), rot=(math.pi / 2, 0, 0), mat=m_steel)

    export_glb("microwave.glb")


# ---------------------------------------------------------------------------
# 16. COMMERCIAL 1,500W SANDWICH GRILLER / PANINI PRESS (Qty: 1)
# ---------------------------------------------------------------------------

def build_sandwich_griller():
    clear_scene()

    m_steel = make_mat("GrillSteel", (0.80, 0.82, 0.85), roughness=0.22, metallic=0.90)
    m_plate = make_mat("GrillCastIron", (0.12, 0.12, 0.13), roughness=0.58, metallic=0.65)
    m_handle = make_mat("GrillHandle", (0.08, 0.08, 0.09), roughness=0.45)
    m_heat = make_mat("GrillHeatLED", (1.0, 0.45, 0.10), roughness=0.1,
                      emission=(1.0, 0.48, 0.12), emission_strength=4.0)

    # Base + ribbed cast-iron plates + slightly hinged upper press
    add_box("GrillBase", (0.44, 0.38, 0.10), loc=(0, 0, 0.05), mat=m_steel, bevel=0.012)
    add_box("GrillBotPlate", (0.38, 0.30, 0.03), loc=(0, -0.01, 0.115), mat=m_plate)
    for r in range(8):
        add_box(f"GrillRib_{r}", (0.36, 0.015, 0.012), loc=(0, -0.12 + r * 0.034, 0.135), mat=m_plate)
    # Upper press angled slightly open (14 deg)
    ang = math.radians(-14)
    add_box("GrillTopPlate", (0.38, 0.30, 0.03), loc=(0, 0.0, 0.20), rot=(ang, 0, 0), mat=m_plate)
    add_box("GrillTopLid", (0.42, 0.34, 0.06), loc=(0, 0.01, 0.24), rot=(ang, 0, 0), mat=m_steel, bevel=0.014)
    add_box("GrillHandleBar", (0.34, 0.035, 0.032), loc=(0, -0.22, 0.22), mat=m_handle, bevel=0.008)
    for sx in [-0.14, 0.14]:
        add_box(f"GrillArm_{sx}", (0.025, 0.12, 0.025), loc=(sx, -0.17, 0.22), mat=m_steel)
    add_box("GrillHeatIndicator", (0.05, 0.015, 0.018), loc=(-0.12, -0.195, 0.055), mat=m_heat)
    add_cylinder("GrillDial", 0.024, 0.025, loc=(0.12, -0.195, 0.055), rot=(math.pi / 2, 0, 0), mat=m_handle)

    export_glb("sandwich_griller.glb")


# ---------------------------------------------------------------------------
# 17. COMMERCIAL 500W SMOOTHIE BLENDER (Qty: 1)
# ---------------------------------------------------------------------------

def build_blender():
    clear_scene()

    m_base = make_mat("BlendBase", (0.14, 0.16, 0.19), roughness=0.3, metallic=0.65)
    m_chrome = make_mat("BlendAccent", (0.82, 0.85, 0.88), roughness=0.2, metallic=0.88)
    m_jar = make_mat("BlendPitcherGlass", (0.86, 0.94, 0.96), roughness=0.06, alpha=0.28)
    m_smoothie = make_mat("MatchaSmoothie", (0.32, 0.68, 0.36), roughness=0.25)
    m_lid = make_mat("BlendLid", (0.09, 0.10, 0.12), roughness=0.4)
    m_led = make_mat("BlendLED", (0.15, 0.92, 0.68), roughness=0.1,
                     emission=(0.15, 0.95, 0.70), emission_strength=3.2)

    add_box("BlendMotorBase", (0.22, 0.24, 0.18), loc=(0, 0, 0.09), mat=m_base, bevel=0.022)
    add_box("BlendFrontPlate", (0.16, 0.015, 0.10), loc=(0, -0.122, 0.09), mat=m_chrome, bevel=0.005)
    add_box("BlendStatusLED", (0.07, 0.01, 0.016), loc=(0, -0.132, 0.12), mat=m_led)
    add_cylinder("BlendBladeCollar", 0.072, 0.04, loc=(0, 0, 0.19), mat=m_lid)
    add_cylinder("BlendFill", 0.068, 0.18, radius2=0.088, loc=(0, 0, 0.30), mat=m_smoothie)
    add_cylinder("BlendPitcher", 0.078, 0.28, radius2=0.105, loc=(0, 0, 0.35), mat=m_jar)
    add_box("BlendHandle", (0.024, 0.07, 0.20), loc=(0.115, 0, 0.35), mat=m_lid, bevel=0.006)
    add_cylinder("BlendLidTop", 0.108, 0.032, loc=(0, 0, 0.50), mat=m_lid)

    export_glb("blender.glb")


# ---------------------------------------------------------------------------
# 18. WALL-MOUNTED 40W UV+RO WATER PURIFIER (Qty: 1)
# ---------------------------------------------------------------------------

def build_water_purifier():
    clear_scene()

    m_white = make_mat("PurifierWhite", (0.93, 0.95, 0.97), roughness=0.22, coat=0.55)
    m_dark = make_mat("PurifierTrim", (0.14, 0.16, 0.20), roughness=0.35, metallic=0.6)
    m_water = make_mat("PurifierWaterWindow", (0.12, 0.68, 0.96), roughness=0.08,
                       emission=(0.10, 0.62, 0.95), emission_strength=1.8)
    m_uv = make_mat("PurifierUVLed", (0.14, 0.95, 0.65), roughness=0.1,
                    emission=(0.14, 0.98, 0.65), emission_strength=4.0)

    # Compact sleek wall-mount dispenser (0.38m W x 0.26m D x 0.52m H)
    add_box("PurifierBody", (0.38, 0.26, 0.52), loc=(0, 0, 0.26), mat=m_white, bevel=0.025)
    add_box("PurifierWaterPanel", (0.28, 0.02, 0.26), loc=(0, -0.132, 0.33), mat=m_water, bevel=0.008)
    add_box("PurifierUVBar", (0.18, 0.015, 0.022), loc=(0, -0.142, 0.48), mat=m_uv)
    add_box("PurifierTapRecess", (0.18, 0.04, 0.12), loc=(0, -0.125, 0.10), mat=m_dark, bevel=0.006)
    add_cylinder("PurifierSpout", 0.016, 0.07, loc=(0, -0.16, 0.12), rot=(math.pi / 4, 0, 0), mat=m_dark)

    export_glb("water_purifier.glb")


# ---------------------------------------------------------------------------
# 19. 60W POS TERMINAL & DUAL-ANTENNA WI-FI ROUTER (Qty: 1)
# ---------------------------------------------------------------------------

def build_pos_router():
    clear_scene()

    m_dark = make_mat("PosMatteBlack", (0.11, 0.12, 0.14), roughness=0.32, metallic=0.65)
    m_alum = make_mat("PosAlum", (0.76, 0.78, 0.81), roughness=0.26, metallic=0.88)
    m_screen = make_mat("PosTouchScreen", (0.08, 0.20, 0.28), roughness=0.08,
                        emission=(0.14, 0.76, 0.92), emission_strength=2.2)
    m_wifi = make_mat("RouterLinkLED", (0.14, 0.96, 0.60), roughness=0.1,
                      emission=(0.14, 0.98, 0.60), emission_strength=4.5)

    # POS Cash Drawer + Angled 15" Touchscreen Terminal
    add_box("PosCashDrawer", (0.40, 0.36, 0.09), loc=(-0.10, 0, 0.045), mat=m_dark, bevel=0.008)
    add_box("PosStand", (0.10, 0.10, 0.18), loc=(-0.10, 0.04, 0.18), mat=m_alum, bevel=0.01)
    add_box("PosMonitorFrame", (0.34, 0.035, 0.24), loc=(-0.10, -0.02, 0.31), rot=(0.35, 0, 0), mat=m_dark, bevel=0.01)
    add_box("PosScreen", (0.30, 0.01, 0.20), loc=(-0.10, -0.038, 0.31), rot=(0.35, 0, 0), mat=m_screen)

    # High-Speed Dual-Antenna Wi-Fi Router beside POS
    add_box("RouterBody", (0.22, 0.15, 0.042), loc=(0.28, 0.04, 0.021), mat=m_dark, bevel=0.008)
    add_box("RouterLED", (0.12, 0.01, 0.012), loc=(0.28, -0.036, 0.025), mat=m_wifi)
    for ax in [0.20, 0.36]:
        add_cylinder(f"RouterAnt_{ax}", 0.008, 0.22, loc=(ax, 0.11, 0.13), rot=(-0.15, 0, 0), mat=m_dark)

    export_glb("pos_router.glb")


# ---------------------------------------------------------------------------
# 20. COMMERCIAL 100W KITCHEN EXHAUST FAN (Qty: 1, Animated ExhaustBlades)
# ---------------------------------------------------------------------------

def build_exhaust_fan():
    clear_scene()

    m_frame = make_mat("ExhaustSteel", (0.24, 0.26, 0.29), roughness=0.34, metallic=0.82)
    m_blade = make_mat("ExhaustBladeMetal", (0.72, 0.75, 0.78), roughness=0.25, metallic=0.90)
    m_led = make_mat("ExhaustLED", (0.20, 0.94, 0.70), roughness=0.1,
                     emission=(0.20, 0.95, 0.70), emission_strength=3.5)

    # Wall-mounted square housing (0.58m W x 0.16m D x 0.58m H, faces -Y -> +Z in Three.js)
    add_box("ExFrameTop", (0.58, 0.16, 0.06), loc=(0, 0, 0.26), mat=m_frame, bevel=0.008)
    add_box("ExFrameBot", (0.58, 0.16, 0.06), loc=(0, 0, -0.26), mat=m_frame, bevel=0.008)
    add_box("ExFrameL", (0.06, 0.16, 0.46), loc=(-0.26, 0, 0), mat=m_frame, bevel=0.008)
    add_box("ExFrameR", (0.06, 0.16, 0.46), loc=(0.26, 0, 0), mat=m_frame, bevel=0.008)
    add_box("ExBackPlate", (0.50, 0.02, 0.50), loc=(0, 0.07, 0), mat=m_frame)
    add_box("ExStatusLED", (0.06, 0.015, 0.018), loc=(0.20, -0.085, -0.26), mat=m_led)

    # Spinning Impeller Rotor (rotates around local Y in Blender -> Z in Three.js)
    rotor = add_empty("ExhaustBlades", loc=(0, -0.01, 0))
    add_cylinder("ExHub", 0.07, 0.08, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0), mat=m_frame, parent=rotor)
    for i in range(6):
        ang = i * (math.pi / 3)
        bx = math.cos(ang) * 0.145
        bz = math.sin(ang) * 0.145
        add_box(f"ExBlade_{i}", (0.17, 0.014, 0.075), loc=(bx, 0, bz),
                rot=(0.35, ang, 0), mat=m_blade, bevel=0.003, parent=rotor)

    export_glb("exhaust_fan.glb")


# ---------------------------------------------------------------------------
# 21. COMMERCIAL 1,500W SPLIT-UNIT AIR CONDITIONER (Qty: 1)
# ---------------------------------------------------------------------------

def build_air_conditioner():
    clear_scene()

    m_white = make_mat("ACPearlWhite", (0.94, 0.95, 0.97), roughness=0.22, coat=0.55)
    m_vent = make_mat("ACVentDark", (0.12, 0.14, 0.17), roughness=0.45)
    m_disp = make_mat("ACTempLED", (0.20, 0.88, 1.0), roughness=0.1,
                      emission=(0.22, 0.90, 1.0), emission_strength=4.2)

    # Sleek indoor inverter split AC unit (1.28m W x 0.28m D x 0.36m H, faces -Y -> +Z)
    add_box("ACChassis", (1.28, 0.28, 0.36), loc=(0, 0, 0.18), mat=m_white, bevel=0.028)
    add_box("ACIntakeTop", (1.16, 0.14, 0.025), loc=(0, 0.02, 0.365), mat=m_vent)
    add_box("ACVentSlot", (1.14, 0.05, 0.06), loc=(0, -0.132, 0.065), mat=m_vent)
    add_box("ACLouver", (1.12, 0.02, 0.045), loc=(0, -0.155, 0.052), rot=(-0.45, 0, 0), mat=m_white, bevel=0.005)
    add_box("ACTempDisplay", (0.14, 0.012, 0.048), loc=(0.36, -0.145, 0.21), mat=m_disp)

    export_glb("air_conditioner.glb")


# ---------------------------------------------------------------------------
# Main Build Entrypoint
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("=== Building AI Sustainable Cafe 3D Assets in Blender 5.3 ===")
    build_cafe_building()
    build_solar_panel()
    build_battery_wall()
    build_smart_inverter()
    build_ai_kiosk()
    build_robo_barista()
    build_robo_server()
    build_smart_espresso()
    build_smart_fridge()
    build_cafe_table_set()
    build_indoor_planter()
    build_led_light()
    build_ceiling_fan()
    build_coffee_grinder()
    build_microwave()
    build_sandwich_griller()
    build_blender()
    build_water_purifier()
    build_pos_router()
    build_exhaust_fan()
    build_air_conditioner()
    print("=== ALL 21 DRACO GLB ASSETS GENERATED SUCCESSFULLY ===")

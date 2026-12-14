"""
Viking Loot – procedural 3D assets rendered to sprite sheets.

Builds every model from rounded primitives (no external assets), poses it frame by frame,
renders with a cel-shaded EEVEE look and packs the frames into PNG sheets under
public/assets/. Also writes src/game/assets.generated.ts so Phaser knows the frame layout.

Run (from the repo root):
  blender -b --factory-startup -P art-source/blender/render_assets.py            # everything
  blender -b --factory-startup -P art-source/blender/render_assets.py -- ragnar  # one subject

Style and palette follow ui-settings.md (§2, §3, §5).
"""
import bpy, bmesh, math, os, sys, json, warnings
from mathutils import Matrix, Vector, Euler
from bpy_extras.object_utils import world_to_camera_view
import numpy as np

# use_nodes is deprecated in Blender 5 (nodes are always on) but still needed on 4.x.
warnings.filterwarnings('ignore', category=DeprecationWarning)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUBLIC = os.path.join(ROOT, 'public')
TMP = os.path.join(ROOT, 'art-source', 'renders')
MANIFEST_JSON = os.path.join(ROOT, 'art-source', 'manifest.json')
MANIFEST_TS = os.path.join(ROOT, 'src', 'game', 'assets.generated.ts')

# ---------------------------------------------------------------- palette (ui-settings.md §2)
P = {
    'red': '#D96B46', 'blue': '#458FC4', 'yellow': '#F0BD55',
    'green': '#78A48B', 'wood': '#8C624A', 'sand': '#F3E3C5',
    'wood_dark': '#5B3A20', 'wood_light': '#B9875A', 'ink': '#3B2414',
    'skin': '#F6C29A', 'skin_dark': '#E39F78', 'steel': '#A9B3BD', 'steel_dark': '#6C7680',
    'horn': '#F4E6C8', 'gold': '#F5C542', 'beard_red': '#D9532B', 'beard_grey': '#D8DBE0',
    'hair_blonde': '#F2C23A', 'pants': '#6B4A35', 'boot': '#4A2E1A', 'white': '#FFFFFF',
    'black': '#1D1410', 'cheek': '#F59B9B', 'sail_red': '#D8342B', 'sail_cream': '#F4EAD8',
    'dragon': '#D9A441', 'window': '#FFD36B', 'mouth': '#7A1F12',
    'beard_brown': '#7A4A2A', 'hair_dark': '#6B3A22', 'tarp': '#A89070', 'rope': '#D9B57A', 'stone': '#8E9196',
    # 0.4 – Isriket
    'ice': '#BFE8F7', 'ice_dark': '#78BCDD', 'cloak': '#3E7D6A', 'hair_red': '#B5532E',
    'snow': '#F1F6FA', 'snow_shade': '#D3E2EC',
    # 0.5 – Muspelheim
    'lava': '#F2642A', 'lava_hot': '#FFC23D', 'basalt': '#3B3536', 'ash': '#5E5553', 'soot': '#231E1F', 'raven': '#1E2128',
    # 0.5 – bosses
    'serpent': '#2E8C86', 'serpent_belly': '#CDE8B4', 'serpent_fin': '#E0573A', 'wolf': '#8C8790', 'wolf_dark': '#5E5962',
    'ulvhild': '#4B3A6B', 'hair_silver': '#C9C6D2', 'giant_ice': '#9FD3EA', 'giant_skin': '#CFE8F4', 'sea': '#5DB3E0',
    # 0.6 – Asgård, the valkyrie and Loke
    'marble': '#F4F0E8', 'marble_shade': '#D8D0C2', 'gold_dark': '#C9962A', 'valkyrie': '#9CC8E8', 'feather': '#FFFFFF',
    'feather_shade': '#D6DEE8', 'hair_white': '#F4E3A1', 'loke': '#3E8E5A', 'loke_dark': '#1F4A33', 'magic': '#7CF0A0',
    # 0.7 – Niflheim, the draug and Hel
    'mist': '#C9D6DF', 'frost': '#9FB4BF', 'bone': '#EDE6D3', 'bone_shade': '#C9C0A8', 'draug': '#55635E', 'draug_skin': '#B9C9BF',
    'rust': '#8A6A55', 'rust_dark': '#5E4636', 'spirit': '#9FE6FF', 'hel': '#2B2F45', 'hel_dark': '#171A28', 'hel_skin': '#E8EEF2',
    'iron': '#4A4F57', 'deadwood': '#4A4038',
    # 0.7 – Danny Dingus
    'danny': '#8E5CC4', 'danny_check': '#2FB8A6',
    # 0.8 – Jotunheim, the giant and Trym
    'granite': '#7C8894', 'granite_dark': '#56616C', 'jotun': '#6F8196', 'jotun_skin': '#C8B49A', 'fur': '#8A6E52',
    'fur_light': '#B39878', 'moss': '#6E7F4E', 'trym': '#4E5F7A', 'pine': '#2E5E48',
    # 0.9 – Svartalfheim: dark mine rock, forge embers, glowing crystals, leather and iron rails
    'mine_rock': '#4F4843', 'mine_dark': '#2F2A27', 'ember': '#FF8A3D', 'crystal': '#7FE0D2', 'crystal_dark': '#3FA79A',
    'leather': '#7A4E2E', 'brokk': '#6B3A26', 'beard_soot': '#3B3536', 'beard_dwarf': '#5C3A22', 'rail': '#8A8F99',
    # 0.9 – the event bosses: the Yule goat, the spring frost, the Neck and the Elf King
    'straw': '#E2B54A', 'straw_dark': '#B8862E', 'varfrost': '#8FC6E0', 'birch': '#EDEBE4', 'leaf': '#7CC45A',
    'nacken': '#2F6B5E', 'nacken_skin': '#E6D2B0', 'nacken_hair': '#2E3B2F', 'fiddle': '#A0522D',
    'alvkung': '#E3EAF4', 'alv_skin': '#F3E9E4',
}
RAINBOW = ('#E5484D', '#F28C38', '#F5C542', '#5BBF5A', '#458FC4', '#6B5BC4')
TEAM = {'ragnar': 'red', 'bjorn': 'blue', 'freja': 'yellow'}


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def shade(h, f):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    c = [round(v + (255 - v) * f) if f >= 0 else round(v * (1 + f)) for v in c]
    return '#%02X%02X%02X' % tuple(c)


# ---------------------------------------------------------------- scene setup
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            s.render.engine = eng
            break
        except TypeError:
            pass
    try:
        s.eevee.taa_render_samples = 16
    except AttributeError:
        pass
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.resolution_percentage = 100
    w = bpy.data.worlds.new('World')
    s.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (0.32, 0.35, 0.42, 1)
    bg.inputs['Strength'].default_value = 1.0
    out = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld')
    w.node_tree.links.new(bg.outputs[0], out.inputs['Surface'])
    MATS.clear()
    lights()
    return s


def lights():
    def sun(name, direction, strength, color=(1, 1, 1)):
        d = bpy.data.lights.new(name, 'SUN')
        d.energy = strength
        d.color = color
        try:
            d.angle = math.radians(8)
        except AttributeError:
            pass
        o = bpy.data.objects.new(name, d)
        bpy.context.scene.collection.objects.link(o)
        o.rotation_euler = Vector(direction).normalized().to_track_quat('-Z', 'Y').to_euler()
    sun('Key', (0.55, 0.7, -0.75), 3.2, (1.0, 0.97, 0.9))       # from front-left-above
    sun('Fill', (-0.8, 0.3, -0.3), 0.7, (0.75, 0.85, 1.0))      # cool fill from the right
    sun('Rim', (0.0, -1.0, -0.35), 1.4, (1.0, 0.95, 0.85))      # rim from behind


def camera(target, ortho, res, elev=25.0, azim=0.0):
    s = bpy.context.scene
    cd = bpy.data.cameras.new('Cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = ortho
    cam = bpy.data.objects.new('Cam', cd)
    s.collection.objects.link(cam)
    e, a = math.radians(elev), math.radians(azim)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.location = Vector(target) + d * 20
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cd.clip_end = 100
    s.camera = cam
    s.render.resolution_x, s.render.resolution_y = res
    return cam


# ---------------------------------------------------------------- materials
MATS = {}


def mat(hexcol, emission=False, strength=1.0, outline=False):
    key = (hexcol, emission, strength, outline)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(('Outline' if outline else hexcol) + ('_E' if emission else ''))
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    col = lin(hexcol)
    if emission or outline:
        em.inputs['Color'].default_value = (*col, 1)
        if outline:
            m.use_backface_culling = True
        MATS[key] = m
        return m
    # Cel shading: diffuse light → ramp → multiplied with the base colour.
    diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
    s2r = nt.nodes.new('ShaderNodeShaderToRGB')
    nt.links.new(diff.outputs[0], s2r.inputs[0])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    el = ramp.color_ramp.elements
    el[0].position, el[0].color = 0.0, (0.52, 0.5, 0.6, 1)
    el[1].position, el[1].color = 0.42, (1, 1, 1, 1)
    mid = el.new(0.2)
    mid.color = (0.8, 0.78, 0.84, 1)
    hi = el.new(0.85)
    hi.color = (1.12, 1.1, 1.05, 1)
    nt.links.new(s2r.outputs[0], ramp.inputs[0])
    mul = nt.nodes.new('ShaderNodeVectorMath')
    mul.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs[0], mul.inputs[0])
    mul.inputs[1].default_value = col
    nt.links.new(mul.outputs[0], em.inputs['Color'])
    MATS[key] = m
    return m


# ---------------------------------------------------------------- geometry helpers
def M(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    return Matrix.LocRotScale(Vector(loc), Euler(rot), Vector(scale))


def sphere(r=1.0, seg=28, rings=18, cut=None, **t):
    """cut=('above'|'below', z) keeps only the part above/below a local z plane (before transform)."""
    def b(bm):
        geo = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
        if cut:
            keep, z = cut
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z),
                                   plane_no=(0, 0, 1), clear_inner=(keep == 'above'), clear_outer=(keep == 'below'))
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


def cyl(r1, r2, depth, seg=28, **t):
    def b(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


def box(**t):
    def b(bm):
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


def torus(R, r, seg=36, ring=12, **t):
    def b(bm):
        rings = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            ring_v = []
            for j in range(ring):
                c = 2 * math.pi * j / ring
                x = (R + r * math.cos(c)) * math.cos(a)
                y = (R + r * math.cos(c)) * math.sin(a)
                ring_v.append(bm.verts.new((x, y, r * math.sin(c))))
            rings.append(ring_v)
        for i in range(seg):
            for j in range(ring):
                a, b2 = rings[i], rings[(i + 1) % seg]
                bm.faces.new((a[j], b2[j], b2[(j + 1) % ring], a[(j + 1) % ring]))
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


def lathe(profile, seg=28, **t):
    """profile: [(radius, z), ...] bottom → top, closed with caps."""
    def b(bm):
        rings = []
        for r, z in profile:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z))
                          for i in range(seg)])
        for k in range(len(rings) - 1):
            for i in range(seg):
                a, c = rings[k], rings[k + 1]
                bm.faces.new((a[i], a[(i + 1) % seg], c[(i + 1) % seg], c[i]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


def poly(verts, faces, **t):
    def b(bm):
        vs = [bm.verts.new(v) for v in verts]
        for f in faces:
            bm.faces.new([vs[i] for i in f])
        bmesh.ops.transform(bm, matrix=M(**t), verts=bm.verts[:])
    return b


OUTLINE_W = [0.012]


def part(name, build, color, parent=None, smooth=True, bevel=0.0, outline=True, emission=False):
    bm = bmesh.new()
    build(bm)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for f in bm.faces:
        f.smooth = smooth and len(f.verts) <= 4
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat(color, emission=emission))
    if bevel:
        bv = ob.modifiers.new('Bevel', 'BEVEL')
        bv.width = bevel
        bv.segments = 3
        bv.limit_method = 'ANGLE'
        for f in me.polygons:
            f.use_smooth = True
        try:
            bv.harden_normals = True
        except AttributeError:
            pass
    if outline and OUTLINE_W[0] > 0:
        me.materials.append(mat(P['ink'], outline=True))
        so = ob.modifiers.new('Outline', 'SOLIDIFY')
        so.thickness = OUTLINE_W[0]
        so.offset = 1.0
        so.use_flip_normals = True
        so.use_rim = False
        so.material_offset = 1
    if parent:
        ob.parent = parent
    ob['glow'] = bool(emission)  # 0.9: glowing parts make the village's night-light layer
    return ob


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
    return e


# ---------------------------------------------------------------- vikings (ui-settings.md §3)
def build_viking(who, color=None):
    """who: ragnar, bjorn, freja, harald (the jarl, any team colour), ylva (the wild viking) or sigrid (the scout)."""
    team = P[color] if color else P['sail_cream'] if who == 'ylva' else P['cloak'] if who == 'sigrid' \
        else P['ulvhild'] if who == 'ulvhild' else P['valkyrie'] if who == 'valkyrie' else P['loke'] if who == 'loke' \
        else P['draug'] if who == 'draug' else P['hel'] if who == 'hel' else P['danny'] if who == 'danny' \
        else P['jotun'] if who == 'jotun' else P['trym'] if who == 'trym' else P['brokk'] if who == 'brokk' \
        else P['varfrost'] if who == 'varfrosten' else P['nacken'] if who == 'nacken' else P['alvkung'] if who == 'alvkungen' else P[TEAM[who]]
    # 0.7: the draug is pale and grey-green, Hel's face is half snow-white, half dark.
    skin = P['draug_skin'] if who == 'draug' else P['hel_skin'] if who == 'hel' else P['jotun_skin'] if who in ('jotun', 'trym') \
        else P['giant_skin'] if who == 'varfrosten' else P['nacken_skin'] if who == 'nacken' else P['alv_skin'] if who == 'alvkungen' else P['skin']
    sleeve = shade(team, -0.18)
    rig = {}
    root = rig['root'] = empty('root')
    hips = rig['hips'] = empty('hips', (0, 0, 0.30), root)

    # torso
    part('tunic', sphere(1, scale=(0.30, 0.26, 0.27), loc=(0, 0, 0.16)), team, hips)
    if who == 'hel':  # a long dark robe down to the ground instead of a skirt
        part('robe', cyl(0.3, 0.36, 0.34, loc=(0, 0, -0.08)), shade(team, -0.1), hips)
    else:
        part('skirt', cyl(0.30, 0.25, 0.14, loc=(0, 0, 0.03)), P['wood'] if who == 'ylva' else shade(team, -0.1), hips)
    if who == 'ylva':  # rainbow stripes: she can become any colour
        for z, c in ((0.07, 'red'), (0.17, 'blue'), (0.26, 'yellow')):
            r = 0.3 * math.sqrt(max(0.0, 1 - ((z - 0.16) / 0.27) ** 2)) + 0.004
            part('stripe', torus(r, 0.03, scale=(1, 0.88, 1), loc=(0, 0, z)), P[c], hips, outline=False)
    if who == 'valkyrie':  # big swan wings on her back (posed by pose_viking)
        for side, sx in (('L', -1), ('R', 1)):
            wing = rig['wing' + side] = empty('wing' + side, (sx * 0.16, 0.2, 0.4), hips)
            # Five long feathers fanned from straight up to out sideways, so the wing reads above the shoulder.
            for k in range(5):
                a = 0.55 + 0.27 * k
                length = 0.62 - 0.06 * k
                d = (sx * math.sin(a), 0, math.cos(a))
                part('feather', sphere(1, seg=16, rings=8, scale=(0.075, 0.03, length / 2), rot=(0, sx * a, 0),
                                       loc=(d[0] * length / 2, 0.02 * k, d[2] * length / 2)),
                     P['feather'] if k % 2 == 0 else P['feather_shade'], wing)
            part('covert', sphere(1, seg=14, rings=8, scale=(0.13, 0.04, 0.12), loc=(sx * 0.08, -0.01, 0.06)), P['feather'], wing)
        part('collar', torus(0.2, 0.035, scale=(1, 0.88, 1), loc=(0, 0, 0.36)), P['gold'], hips)
    if who == 'draug':  # a ragged cloak: three torn strips behind the torso
        for k, x in enumerate((-0.16, 0.0, 0.16)):
            part('rag', box(scale=(0.17, 0.04, 0.5 - 0.08 * (k % 2)), rot=(-0.12, 0.08 * (k - 1), 0), loc=(x, 0.25, 0.06 + 0.04 * (k % 2))),
                 shade(team, -0.3), hips, smooth=False, bevel=0.02)
    if who == 'hel':  # a tall dark cloak with a bone clasp
        part('cape', box(scale=(0.6, 0.05, 0.72), rot=(-0.1, 0, 0), loc=(0, 0.26, -0.02)), P['hel_dark'], hips, smooth=False, bevel=0.03)
        part('clasp', sphere(0.05, loc=(0, -0.2, 0.33)), P['bone'], hips)
    if who in ('jotun', 'trym'):  # 0.8: a shaggy fur over the shoulders
        part('fur', torus(0.25, 0.08, scale=(1, 0.9, 1), loc=(0, 0, 0.33)), P['fur_light'] if who == 'trym' else P['fur'], hips)
        part('furback', box(scale=(0.56, 0.06, 0.46), rot=(-0.1, 0, 0), loc=(0, 0.25, 0.1)), P['fur'], hips, smooth=False, bevel=0.04)
    if who in ('harald', 'sigrid', 'ulvhild', 'loke', 'varfrosten', 'alvkungen'):  # the jarl's cape / the scout's travelling cloak, behind the torso
        part('cape', box(scale=(0.52, 0.05, 0.5), rot=(-0.12, 0, 0), loc=(0, 0.25, 0.08)), shade(team, -0.3), hips, smooth=False, bevel=0.03)
        part('clasp', sphere(0.045, loc=(0, -0.2, 0.33)), P['gold'], hips)
    if who in ('dwarf', 'brokk'):  # 0.9: a leather apron over the tunic
        part('apron', box(scale=(0.34, 0.04, 0.42), rot=(0.12, 0, 0), loc=(0, -0.25, 0.08)), P['leather'], hips, smooth=False, bevel=0.03)
    part('belt', torus(0.285, 0.035, scale=(1, 0.88, 1), loc=(0, 0, 0.09)), P['wood_dark'], hips)
    if who == 'danny':  # a chequered tunic: turquoise squares on the purple
        for k, (x, z) in enumerate(((-0.12, 0.3), (0.06, 0.3), (-0.03, 0.2), (0.15, 0.2), (-0.12, 0.13), (0.06, 0.13))):
            part('check', box(scale=(0.075, 0.02, 0.06), loc=(x, -0.255 + 0.02 * abs(x) / 0.15, z)), P['danny_check'], hips,
                 smooth=False, outline=False)
    part('buckle', box(scale=(0.08, 0.03, 0.07), loc=(0, -0.255, 0.09)), P['gold'], hips, smooth=False, bevel=0.01)

    # legs
    for side, x in (('L', -0.11), ('R', 0.11)):
        leg = rig['leg' + side] = empty('leg' + side, (x, 0, 0.02), hips)
        part('thigh' + side, cyl(0.075, 0.07, 0.2, loc=(0, 0, -0.12)), P['pants'] if who != 'draug' else P['iron'], leg)
        part('boot' + side, sphere(1, scale=(0.095, 0.13, 0.075), loc=(0, -0.03, -0.25)), P['boot'], leg)

    # arms
    for side, x in (('L', -0.30), ('R', 0.30)):
        arm = rig['arm' + side] = empty('arm' + side, (x, 0, 0.24), hips)
        part('sleeve' + side, sphere(1, scale=(0.085, 0.085, 0.15), loc=(0, 0, -0.1)), sleeve, arm)
        part('hand' + side, sphere(0.075, loc=(0, 0, -0.24)), skin, arm)

    # head
    head = rig['head'] = empty('head', (0, 0, 0.42), hips)
    part('skull', sphere(0.27, loc=(0, 0, 0.17)), skin, head)
    if who == 'hel':  # the dark half of Hel's face (her left, the viewer's right)
        part('darkhalf', sphere(0.282, seg=28, rings=18, cut=('above', 0.0), rot=(0, -math.pi / 2, 0), loc=(0.004, -0.004, 0.17)), '#5A6178', head, outline=False)
    part('nose', sphere(0.065, loc=(0, -0.27, 0.165)), shade(skin, -0.12), head)
    for x in (-0.09, 0.09):
        if who in ('draug', 'hel'):  # cold glowing eyes
            part('eye', sphere(0.045, seg=16, rings=10, scale=(1, 1, 1.15), loc=(x, -0.235, 0.215)), P['spirit'], head, outline=False, emission=True)
            continue
        part('eye', sphere(0.045, seg=16, rings=10, scale=(1, 1, 1.15), loc=(x, -0.235, 0.215)), P['black'], head, outline=False)
        part('glint', sphere(0.015, seg=10, rings=6, loc=(x + 0.015, -0.275, 0.235)), P['white'], head, outline=False, emission=True)

    if who in ('freja', 'ylva', 'sigrid', 'ulvhild', 'valkyrie', 'hel', 'nacken', 'alvkungen'):
        hair = {'freja': P['hair_blonde'], 'ylva': P['hair_dark'], 'sigrid': P['hair_red'], 'ulvhild': P['hair_silver'],
                'valkyrie': P['hair_white'], 'hel': P['hel_dark'], 'nacken': P['nacken_hair'], 'alvkungen': P['hair_silver']}[who]
        part('hair', sphere(0.285, loc=(0, 0.035, 0.19)), hair, head)
        for sx in (-1, 1):
            for k, (z, r) in enumerate(((0.06, 0.075), (-0.05, 0.068), (-0.15, 0.06))):
                part('braid', sphere(r, loc=(sx * 0.245, -0.02, z)), shade(hair, -0.08 * k), head)
            part('tie', sphere(0.035, loc=(sx * 0.245, -0.02, -0.21)), {'freja': P['red'], 'ylva': P['blue'], 'sigrid': P['gold'], 'ulvhild': P['gold'], 'valkyrie': P['gold'], 'hel': P['bone'],
                                                                     'nacken': P['white'], 'alvkungen': P['ice']}[who], head, outline=False)
            if who == 'hel':
                continue  # no rosy cheeks in Hel's hall
            part('cheek', sphere(0.042, seg=12, rings=8, scale=(1, 0.4, 0.7), loc=(sx * 0.15, -0.235, 0.115)), P['cheek'], head, outline=False)
        part('smile', sphere(1, seg=16, rings=10, cut=('below', 0), scale=(0.075, 0.03, 0.06), loc=(0, -0.252, 0.085)), P['mouth'], head, outline=False)
        browc = shade(hair, -0.25)
    else:
        beard = {'ragnar': P['beard_red'], 'bjorn': P['beard_grey'], 'harald': P['beard_brown'], 'loke': P['hair_red'], 'draug': P['bone'],
                 'danny': P['hair_red'], 'jotun': P['moss'], 'trym': P['beard_grey'], 'dwarf': P['beard_dwarf'],
                 'brokk': P['beard_soot'], 'varfrosten': P['snow']}[who]
        long = who in ('bjorn', 'harald', 'draug', 'jotun', 'trym', 'dwarf', 'brokk', 'varfrosten')
        if who in ('dwarf', 'brokk'):  # 0.9: a dwarf's beard ends in a braid with a gold ring
            part('braid', sphere(0.07, loc=(0, -0.16, -0.3)), shade(beard, -0.08), head)
            part('braidring', torus(0.055, 0.02, seg=16, ring=6, loc=(0, -0.16, -0.25)), P['gold'], head, outline=False)
        if who == 'loke':  # only a thin pointed goatee: the trickster keeps his grin in view
            part('goatee', cyl(0.07, 0.0, 0.2, seg=10, rot=(math.pi + 0.3, 0, 0), loc=(0, -0.2, -0.08)), beard, head, smooth=False)
        elif who == 'danny':  # no beard – a big curly moustache and ginger tufts under the helmet
            for sx in (-1, 1):
                part('curl', torus(0.045, 0.018, seg=16, ring=8, rot=(math.pi / 2, 0, 0), loc=(sx * 0.19, -0.24, 0.13)), beard, head)
                part('tuft', sphere(0.07, seg=12, rings=8, loc=(sx * 0.27, 0.0, 0.26)), beard, head)
                part('tuft2', sphere(0.05, seg=12, rings=8, loc=(sx * 0.28, 0.08, 0.18)), beard, head)
        else:
            part('beard', sphere(1, scale=(0.25, 0.17, 0.25 if long else 0.2), loc=(0, -0.12, -0.06 if long else -0.04)), beard, head)
        for sx in (-1, 1):
            part('mustache', sphere(1, scale=(0.11, 0.07, 0.055), rot=(0, sx * 0.35, 0), loc=(sx * 0.075, -0.25, 0.105)), shade(beard, 0.08), head)
        if who in ('ragnar', 'harald', 'loke', 'danny'):  # loud, open grin
            part('mouth', sphere(1, seg=16, rings=10, scale=(0.075, 0.03, 0.05), loc=(0, -0.262, 0.035)), P['mouth'], head, outline=False)
        browc = shade(beard, -0.15)
    stern = who in ('bjorn', 'draug', 'hel', 'jotun', 'trym', 'brokk', 'varfrosten', 'alvkungen')
    for sx in (-1, 1):
        part('brow', box(scale=(0.1, 0.03, 0.03), rot=(0, sx * (0.25 if stern else -0.18), 0), loc=(sx * 0.09, -0.25, 0.285)),
             browc, head, smooth=False, bevel=0.01, outline=False)

    # helmet + horns
    hz = 0.3  # helmet rim height: just above the brows
    if who == 'sigrid':
        # The scout wears a fur-trimmed hood instead of a helmet, and carries a spyglass instead of an axe.
        part('hood', sphere(0.31, scale=(1, 1, 0.95), loc=(0, 0.1, 0.22)), team, head)
        part('fur', torus(0.27, 0.05, rot=(1.35, 0, 0), loc=(0, -0.17, 0.2)), P['sail_cream'], head)
        part('hoodtip', sphere(0.1, loc=(0, 0.3, 0.42)), shade(team, -0.1), head)
        arm = rig['armR']
        # Brass spyglass: three telescoping tubes from the hand outwards, lens at the far end.
        for k, (r, z0, z1) in enumerate(((0.034, -0.2, -0.32), (0.044, -0.32, -0.44), (0.055, -0.44, -0.58))):
            part('tube', cyl(r, r, z0 - z1, seg=18, loc=(0, -0.06, (z0 + z1) / 2)), P['gold'] if k != 1 else shade(P['gold'], -0.2), arm)
            part('ring', torus(r + 0.004, 0.01, seg=18, ring=6, loc=(0, -0.06, z1)), P['wood_dark'], arm, outline=False)
        part('lens', cyl(0.05, 0.05, 0.01, seg=18, loc=(0, -0.06, -0.586)), P['ice'], arm, outline=False, emission=True)
        return rig
    if who == 'hel':
        # An iron crown with tall points, and a staff with a pale spirit flame – no helmet for Hel.
        part('crown', cyl(0.29, 0.3, 0.08, loc=(0, 0.02, 0.34)), P['iron'], head)
        for k in range(7):
            a = 2 * math.pi * k / 7 + math.pi / 2
            part('point', cyl(0.035, 0.0, 0.16 if k % 2 else 0.11, seg=8, loc=(0.29 * math.cos(a), 0.02 + 0.29 * math.sin(a), 0.44)), P['iron'], head, smooth=False)
        part('gem', sphere(0.04, loc=(0, -0.27, 0.36)), P['spirit'], head, outline=False, emission=True)
        # The staff stands beside her, held at the right hand (placed in front of the body, not along the arm).
        staff = empty('staff', (0.42, -0.12, -0.42), head)
        part('staff', cyl(0.024, 0.024, 1.1, seg=10, loc=(0, 0, 0.3)), P['deadwood'], staff)
        flame = empty('staffflame', (0, 0, 0.88), staff)
        rig['flame'] = flame
        for k in range(3):
            part('spiritflame', cyl(0.07 - 0.015 * k, 0.0, 0.2 - 0.03 * k, seg=8, loc=(0.015 * (k - 1), 0, 0.08 + 0.03 * k)),
                 P['spirit'] if k != 1 else P['white'], flame, smooth=False, outline=False, emission=True)
        return rig
    if who == 'varfrosten':
        # 0.9: the spring frost – a crown of icicles, and a birch twig with frozen buds in the left hand.
        part('frostcap', sphere(0.29, cut=('above', 0.0), scale=(1, 1, 0.6), loc=(0, 0.02, hz)), P['snow'], head)
        for k in range(9):
            a = 2 * math.pi * k / 9 + math.pi / 2
            part('icicle', cyl(0.04, 0.0, 0.22 if k % 2 else 0.14, seg=6, loc=(0.27 * math.cos(a), 0.27 * math.sin(a), hz + 0.16)),
                 P['ice'], head, smooth=False, emission=k % 2 == 0)
        arm = rig['armL']
        part('twig', cyl(0.018, 0.012, 0.5, seg=8, rot=(0.2, 0, 0), loc=(0, -0.05, -0.38)), P['birch'], arm)
        for k in range(5):
            z = -0.2 - 0.07 * k
            part('bud', sphere(0.035, seg=8, rings=6, loc=(0.04 * (1 if k % 2 else -1), -0.05 - 0.014 * k, z - 0.18)), P['leaf'], arm, outline=False)
            part('budice', sphere(0.05, seg=8, rings=6, loc=(0.04 * (1 if k % 2 else -1), -0.05 - 0.014 * k, z - 0.18)), P['ice'], arm, outline=False)
        return rig
    if who == 'nacken':
        # 0.9: the Neck – no helmet, a crown of water lilies and a fiddle with its bow.
        for k in range(6):
            a = 2 * math.pi * k / 6
            part('lily', sphere(1, seg=10, rings=6, scale=(0.07, 0.04, 0.03), rot=(0, 0, a), loc=(0.24 * math.cos(a), 0.24 * math.sin(a) + 0.03, hz + 0.05)),
                 P['white'], head)
            part('lilyheart', sphere(0.025, seg=8, rings=6, loc=(0.24 * math.cos(a), 0.24 * math.sin(a) + 0.03, hz + 0.07)), P['gold'], head, outline=False)
        fid = rig['fiddle'] = empty('fiddle', (0.02, -0.05, -0.2), rig['armL'])
        part('fiddlebody', sphere(1, seg=18, rings=10, scale=(0.11, 0.04, 0.17), loc=(0, 0, 0)), P['fiddle'], fid)
        part('fiddlewaist', sphere(1, seg=14, rings=8, scale=(0.08, 0.041, 0.05), loc=(0, -0.002, 0.02)), shade(P['fiddle'], -0.15), fid, outline=False)
        part('neck', box(scale=(0.03, 0.025, 0.22), loc=(0, 0, 0.26)), P['wood_dark'], fid, smooth=False)
        part('scroll', sphere(0.03, seg=10, rings=6, loc=(0, 0, 0.38)), P['wood_dark'], fid)
        bow = empty('bow', (0, -0.07, -0.24), rig['armR'])
        part('bowstick', cyl(0.01, 0.01, 0.5, seg=6, rot=(0, math.pi / 2 - 0.3, 0), loc=(-0.1, 0, 0)), P['wood_dark'], bow)
        return rig
    if who == 'alvkungen':
        # 0.9: the Elf King – a tall crown of hoarfrost, pointed ears and a lantern on a staff.
        # A slim silver circlet with leaf points and one glowing frost gem (Vårfrosten wears the tall icicles).
        part('crown', torus(0.285, 0.025, seg=28, ring=8, loc=(0, 0.02, hz + 0.02)), P['steel'], head)
        for k in range(5):
            a = 2 * math.pi * k / 5 - math.pi / 2
            part('leafpoint', sphere(1, seg=10, rings=6, scale=(0.04, 0.02, 0.09), loc=(0.29 * math.cos(a), 0.02 + 0.29 * math.sin(a), hz + 0.09)),
                 P['steel'], head)
        part('frostgem', sphere(0.045, seg=12, rings=8, loc=(0, -0.29, hz + 0.05)), P['spirit'], head, outline=False, emission=True)
        for sx in (-1, 1):
            part('ear', cyl(0.05, 0.0, 0.16, seg=8, rot=(0, sx * 1.2, 0), loc=(sx * 0.3, 0.02, 0.22)), P['alv_skin'], head, smooth=False)
        staff = empty('staff', (0.0, -0.08, -0.2), rig['armR'])
        part('staff', cyl(0.022, 0.022, 1.0, seg=10, loc=(0, 0, 0.1)), P['birch'], staff)
        part('hook', torus(0.06, 0.015, seg=16, ring=6, rot=(math.pi / 2, 0, 0), loc=(0.05, 0, 0.62)), P['iron'], staff)
        lamp = rig['lamp'] = empty('lamp', (0.1, 0, 0.5), staff)
        part('lanterntop', cyl(0.04, 0.07, 0.05, seg=8, loc=(0, 0, 0.0)), P['iron'], lamp, smooth=False)
        part('lantern', cyl(0.065, 0.065, 0.12, seg=8, loc=(0, 0, -0.09)), P['window'], lamp, smooth=False, outline=False, emission=True)
        part('lanternbase', cyl(0.07, 0.05, 0.03, seg=8, loc=(0, 0, -0.16)), P['iron'], lamp, smooth=False)
        return rig
    if who in ('dwarf', 'brokk'):
        arm = rig['armR']
        if who == 'dwarf':
            # 0.9: a miner's helmet with a lamp, and a pickaxe.
            part('helmet', sphere(0.29, cut=('above', 0.0), scale=(1, 1, 0.82), loc=(0, 0, hz)), P['steel_dark'], head)
            part('rim', torus(0.3, 0.035, loc=(0, 0, hz)), P['iron'], head)
            part('lamp', cyl(0.065, 0.075, 0.1, seg=16, rot=(math.pi / 2, 0, 0), loc=(0, -0.28, hz + 0.09)), P['gold'], head)
            part('lampglass', cyl(0.052, 0.052, 0.012, seg=16, rot=(math.pi / 2, 0, 0), loc=(0, -0.335, hz + 0.09)), P['window'], head,
                 outline=False, emission=True)
            # The pick hangs low by his side, its head pointing outwards (away from the face).
            part('handle', cyl(0.022, 0.022, 0.5, loc=(0.02, -0.06, -0.3)), P['wood_dark'], arm)
            part('pick', cyl(0.032, 0.032, 0.2, seg=10, rot=(0, math.pi / 2, 0), loc=(0.1, -0.06, -0.54)), P['steel'], arm)
            part('picktip', cyl(0.032, 0.0, 0.12, seg=8, rot=(0, math.pi / 2 + 0.35, 0), loc=(0.25, -0.06, -0.52)), P['steel'], arm, smooth=False)
            part('picktail', cyl(0.032, 0.0, 0.06, seg=8, rot=(0, -math.pi / 2, 0), loc=(-0.03, -0.06, -0.54)), P['steel'], arm, smooth=False)
        else:
            # Brokk the smith: bald with a leather headband and goggles pushed up, and a smith's hammer.
            part('band', torus(0.27, 0.035, loc=(0, 0, hz - 0.02)), P['leather'], head)
            for sx in (-1, 1):
                part('goggle', torus(0.055, 0.018, seg=16, ring=6, rot=(1.25, 0, 0), loc=(sx * 0.09, -0.22, hz + 0.03)), P['iron'], head)
                part('goggleglass', sphere(0.045, seg=12, rings=8, scale=(1, 0.4, 1), loc=(sx * 0.09, -0.225, hz + 0.03)), P['ember'], head,
                     outline=False, emission=True)
            part('handle', cyl(0.025, 0.025, 0.5, loc=(0, -0.06, -0.08)), P['wood_dark'], arm)
            part('hammerhead', box(scale=(0.26, 0.15, 0.15), loc=(0, -0.06, 0.2)), P['iron'], arm, smooth=False, bevel=0.02)
        return rig
    if who in ('jotun', 'trym'):
        # 0.8: no helmet for giants. The giant wears a fur cap and carries a stone club; Trym, king of the
        # giants, wears a heavy gold crown with blue stones and carries a great hammer.
        if who == 'jotun':
            # A shaggy fur hood with two short stone-grey horns, and a big nose.
            part('cap', sphere(0.31, scale=(1, 1, 0.95), loc=(0, 0.06, 0.24)), P['fur'], head)
            for sx in (-1, 1):
                part('tuft', sphere(0.09, seg=10, rings=6, loc=(sx * 0.2, 0.12, 0.45)), P['fur_light'], head)
                part('stonehorn', cyl(0.06, 0.01, 0.17, seg=8, rot=(0, sx * 0.7, 0), loc=(sx * 0.27, 0.02, hz + 0.14)), P['granite'], head, smooth=False)
            part('bignose', sphere(0.09, loc=(0, -0.29, 0.15)), shade(skin, -0.15), head)
        else:
            part('crown', cyl(0.3, 0.32, 0.1, loc=(0, 0, hz + 0.03)), P['gold'], head)
            for k in range(5):
                a = 2 * math.pi * k / 5 + math.pi / 2
                part('point', cyl(0.05, 0.0, 0.15, seg=8, loc=(0.31 * math.cos(a), 0.31 * math.sin(a), hz + 0.15)), P['gold'], head, smooth=False)
                part('crowngem', sphere(0.03, seg=10, rings=6, loc=(0.32 * math.cos(a), 0.32 * math.sin(a), hz + 0.04)), P['ice_dark'], head, outline=False)
            part('hair', sphere(0.28, cut=('above', 0.0), scale=(1, 1, 0.55), loc=(0, 0.02, hz)), P['beard_grey'], head)
        arm = rig['armR']
        if who == 'jotun':
            part('club', cyl(0.03, 0.08, 0.62, seg=10, rot=(0.25, 0, 0), loc=(0, -0.12, 0.0)), P['wood_light'], arm)
            part('clubstone', sphere(0.17, seg=10, rings=7, scale=(1, 1, 0.85), loc=(0.04, -0.16, 0.36)), P['granite'], arm, smooth=False)
        else:
            part('handle', cyl(0.03, 0.03, 0.62, seg=10, rot=(0.25, 0, 0), loc=(0, -0.14, 0.02)), P['wood_dark'], arm)
            part('hammerhead', box(scale=(0.36, 0.22, 0.22), loc=(0, -0.22, 0.34)), P['steel_dark'], arm, smooth=False, bevel=0.03)
            part('hammerband', box(scale=(0.06, 0.23, 0.23), loc=(0, -0.22, 0.34)), P['gold'], arm, smooth=False, bevel=0.01, outline=False)
        return rig
    if who == 'loke':
        # A two-pointed trickster's hood in green and black with gold bells – no helmet for Loke.
        part('hood', sphere(0.3, scale=(1, 1, 0.9), loc=(0, 0.06, 0.24)), P['loke'], head)
        part('band', torus(0.27, 0.035, rot=(0.2, 0, 0), loc=(0, -0.03, 0.2)), P['gold'], head)
        for sx, col in ((-1, P['loke']), (1, P['loke_dark'])):
            for k in range(6):  # each point curls out and down
                u = k / 5
                part('point', sphere(0.09 - 0.045 * u, seg=14, rings=8,
                                     loc=(sx * (0.18 + 0.28 * u), 0.05, 0.42 + 0.2 * math.sin(u * 2.4))), col, head)
            part('bell', sphere(0.05, seg=12, rings=8, loc=(sx * 0.48, 0.05, 0.5)), P['gold'], head)
        for sx in (-1, 1):  # sly slanted brows on top of the usual ones
            part('slybrow', box(scale=(0.11, 0.03, 0.03), rot=(0, sx * 0.45, 0), loc=(sx * 0.09, -0.255, 0.3)), P['hair_red'], head,
                 smooth=False, outline=False)
        return rig
    helm, helm_dark = (P['rust'], P['rust_dark']) if who == 'draug' else (P['steel'], P['steel_dark'])
    part('helmet', sphere(0.29, cut=('above', 0.0), scale=(1, 1, 0.8), loc=(0, 0, hz)), helm, head)
    part('rim', torus(0.29, 0.03, loc=(0, 0, hz)), helm_dark, head)
    if who in ('harald', 'ulvhild'):  # a gold crown around the helmet marks the jarl
        part('crown', cyl(0.305, 0.315, 0.07, loc=(0, 0, hz + 0.03)), P['gold'], head)
        for k in range(6):
            a = 2 * math.pi * k / 6 + math.pi / 6
            part('point', cyl(0.035, 0.0, 0.09, seg=8, loc=(0.31 * math.cos(a), 0.31 * math.sin(a), hz + 0.1)), P['gold'], head, smooth=False)
    else:
        part('knob', sphere(0.045, loc=(0, 0, hz + 0.235)), helm_dark, head)
    for sx in (-1, 1):
        if who == 'valkyrie':  # small white wings on the helmet instead of horns
            for k in range(3):
                part('helmwing', sphere(1, seg=12, rings=8, scale=(0.05, 0.13 - 0.025 * k, 0.03), rot=(0, sx * (0.7 + 0.25 * k), 0),
                                        loc=(sx * (0.3 + 0.03 * k), 0.04 + 0.03 * k, hz + 0.08 + 0.06 * k)), P['feather'], head)
            continue
        part('horn', cyl(0.07, 0.035, 0.2, rot=(0, sx * 1.0, 0), loc=(sx * 0.32, 0, hz + 0.12)), P['horn'], head)
        if who == 'draug' and sx > 0:
            continue  # one horn broken off
        if who == 'danny' and sx > 0:  # Danny's right horn droops: it points down instead of up
            part('horntip', cyl(0.038, 0.004, 0.16, rot=(0, math.pi - 0.5, 0), loc=(sx * 0.43, 0, hz - 0.02)), P['horn'], head)
            continue
        part('horntip', cyl(0.038, 0.004, 0.16, rot=(0, sx * 0.25, 0), loc=(sx * 0.41, 0, hz + 0.26)), P['horn'], head)

    # props
    if who in ('ragnar', 'freja', 'harald', 'ylva', 'ulvhild'):
        k = {'ragnar': 1.0, 'freja': 0.72, 'harald': 1.15, 'ylva': 0.72, 'ulvhild': 1.15}[who]
        arm = rig['armR']
        part('handle', cyl(0.022 * k, 0.022 * k, 0.55 * k, loc=(0, -0.06, -0.2 + 0.12 * k)), P['wood_dark'], arm)
        part('blade', sphere(1, seg=24, rings=12, cut=('above', 0.0), scale=(0.17 * k, 0.025, 0.15 * k), rot=(0, math.pi / 2, 0),
                             loc=(0.015, -0.06, -0.2 + 0.34 * k)), P['steel'], arm)
    if who == 'valkyrie':  # a spear with a gold point
        arm = rig['armR']
        part('shaft', cyl(0.02, 0.02, 0.95, seg=10, loc=(0, -0.06, -0.05)), P['wood_dark'], arm)
        part('point', cyl(0.05, 0.0, 0.16, seg=8, loc=(0, -0.06, 0.5)), P['gold'], arm, smooth=False)
    if who == 'bjorn':
        arm = rig['armL']
        sh = empty('shield', (-0.02, -0.16, -0.16), arm)
        part('shield', cyl(0.21, 0.21, 0.045, rot=(math.pi / 2, 0, 0)), P['blue'], sh)
        part('stripe', box(scale=(0.06, 0.05, 0.4), loc=(0, -0.002, 0)), P['white'], sh, smooth=False, outline=False)
        part('shieldrim', torus(0.21, 0.025, rot=(math.pi / 2, 0, 0)), P['gold'], sh)
        part('boss', sphere(0.06, loc=(0, -0.03, 0)), P['gold'], sh)
    return rig


def pose_viking(rig, anim, t):
    """t in [0, 1). Sets every joint for one frame of an animation."""
    p = 2 * math.pi * t
    hips, head = rig['hips'], rig['head']
    hips.location.z = 0.30
    for k in ('hips', 'head', 'legL', 'legR', 'armL', 'armR'):
        rig[k].rotation_euler = (0, 0, 0)
    rig['armL'].rotation_euler.y = 0.12   # slightly away from the body
    rig['armR'].rotation_euler.y = -0.12
    if anim == 'idle':
        hips.location.z = 0.30 + 0.012 * math.sin(p)
        head.rotation_euler.x = 0.05 * math.sin(p)
        head.rotation_euler.y = 0.04 * math.sin(p + 1)
        rig['armL'].rotation_euler.x = 0.08 * math.sin(p)
        rig['armR'].rotation_euler.x = -0.08 * math.sin(p)
    elif anim in ('run', 'carry'):
        hips.location.z = 0.30 + 0.04 * abs(math.sin(p))
        hips.rotation_euler.x = 0.16
        rig['legL'].rotation_euler.x = 0.75 * math.sin(p)
        rig['legR'].rotation_euler.x = -0.75 * math.sin(p)
        head.rotation_euler.x = -0.1
        if anim == 'run':
            rig['armL'].rotation_euler.x = -0.7 * math.sin(p)
            rig['armR'].rotation_euler.x = 0.7 * math.sin(p)
        else:  # arms raised out to the sides (straight up would hide them behind the big head)
            lift = 2.15 + 0.08 * math.sin(p)
            rig['armL'].rotation_euler = (0.15, lift, 0)
            rig['armR'].rotation_euler = (0.15, -lift, 0)
            hips.rotation_euler.x = 0.06
            head.rotation_euler.x = -0.05
    elif anim == 'attack':
        # Raise the axe out to the side and up, chop down in front, recover.
        # (Swinging around x would point straight at the camera and barely read.)
        def lerp(a, b, u):
            return a + (b - a) * u
        if t < 0.4:
            u = math.sin((t / 0.4) * math.pi / 2)
            ry, rx = lerp(-0.12, -2.3, u), lerp(0, 0.2, u)
        elif t < 0.6:
            u = (t - 0.4) / 0.2
            ry, rx = lerp(-2.3, -0.35, u), lerp(0.2, -1.1, u)
        else:
            u = (t - 0.6) / 0.4
            ry, rx = lerp(-0.35, -0.12, u), lerp(-1.1, 0, u)
        rig['armR'].rotation_euler = (rx, ry, 0)
        hips.rotation_euler.z = 0.25 * math.sin(p)
        hips.rotation_euler.x = 0.14 if 0.4 <= t < 0.7 else 0.0
        head.rotation_euler.x = 0.1 if 0.4 <= t < 0.7 else 0.0
        rig['armL'].rotation_euler.y = 0.12 + 0.5 * math.sin(math.pi * t)
    elif anim == 'victory':
        # Jump and cheer with both arms up to the sides.
        hop = abs(math.sin(p))
        hips.location.z = 0.30 + 0.1 * hop
        lift = 2.8 + 0.15 * math.sin(2 * p)
        rig['armL'].rotation_euler = (-0.35, lift, 0)
        rig['armR'].rotation_euler = (-0.35, -lift, 0)
        rig['legL'].rotation_euler.x = 0.3 * hop
        rig['legR'].rotation_euler.x = -0.3 * hop
        head.rotation_euler.x = -0.15
        head.rotation_euler.y = 0.12 * math.sin(p)
    elif anim == 'look':
        # The scout raises her spyglass and scans the island: arm up in front, head tipped back, a slow sweep.
        breath = math.sin(p)
        rig['armR'].rotation_euler = (-2.45 + 0.06 * breath, -0.35, 0)
        rig['armL'].rotation_euler = (-0.6, 0.5, 0)
        hips.rotation_euler.x = -0.08
        hips.location.z = 0.30 + 0.01 * breath
        head.rotation_euler.x = -0.22 + 0.04 * breath
    elif anim == 'fly':
        # The valkyrie in flight: lifted off the ground, leaning forward, legs trailing, spear held forward.
        hips.location.z = 0.42 + 0.03 * math.sin(p)
        hips.rotation_euler.x = 0.32
        rig['legL'].rotation_euler.x = -0.35
        rig['legR'].rotation_euler.x = -0.55
        rig['armR'].rotation_euler = (-1.2, -0.1, 0)
        rig['armL'].rotation_euler = (0.3, 0.6, 0)
        head.rotation_euler.x = -0.25
    elif anim == 'fail':
        # Slump: head drops, arms hang, a slow sad shake. Played once; the last frame holds.
        u = min(1.0, t / 0.5)
        hips.location.z = 0.30 - 0.07 * u
        hips.rotation_euler.x = 0.1 * u
        head.rotation_euler.x = 0.32 * u
        head.rotation_euler.z = 0.22 * math.sin(2 * p) * u
        rig['armL'].rotation_euler = (0.35 * u, -0.15 * u, 0)
        rig['armR'].rotation_euler = (0.35 * u, 0.15 * u, 0)
        rig['legL'].rotation_euler.y = -0.12 * u
        rig['legR'].rotation_euler.y = 0.12 * u
    if 'wingL' in rig:  # the valkyrie's wings: folded back at rest, a full beat in flight
        beat = {'fly': 0.6, 'victory': 0.35, 'run': 0.2}.get(anim, 0.06)
        for side, sx in (('L', -1), ('R', 1)):
            rig['wing' + side].rotation_euler = (0.2, sx * beat * math.sin(p), sx * -0.35)


# ---------------------------------------------------------------- loot (ui-settings.md §5)
def build_barrel(color):
    team = P[color]
    root = empty('root')
    prof = [(0.21 + 0.05 * math.sin(math.pi * k / 10), 0.62 * k / 10) for k in range(11)]
    part('body', lathe(prof), team, root)
    for z in (0.1, 0.5):
        rr = 0.21 + 0.05 * math.sin(math.pi * z / 0.62) + 0.012
        part('hoop', lathe([(rr, z - 0.03), (rr, z + 0.03)]), P['steel_dark'], root, smooth=True)
    part('lid', cyl(0.205, 0.205, 0.025, loc=(0, 0, 0.625)), P['wood_light'], root, smooth=False)
    part('plank', box(scale=(0.025, 0.36, 0.006), loc=(0, 0, 0.64)), P['wood'], root, smooth=False, outline=False)
    return root


def build_chest(color):
    team = P[color]
    root = empty('root')
    part('base', box(scale=(0.58, 0.4, 0.3), loc=(0, 0, 0.15)), P['wood'], root, smooth=False, bevel=0.03)
    for x in (-0.15, 0.15):
        part('panel', box(scale=(0.2, 0.02, 0.2), loc=(x, -0.2, 0.15)), team, root, smooth=False, bevel=0.01, outline=False)
    part('lid', cyl(0.2, 0.2, 0.58, rot=(0, math.pi / 2, 0), scale=(1, 1, 1), loc=(0, 0, 0.3)), team, root)
    part('trim', box(scale=(0.6, 0.42, 0.04), loc=(0, 0, 0.3)), P['gold'], root, smooth=False, bevel=0.012)
    for x in (-0.22, 0.22):
        part('band', torus(0.205, 0.022, rot=(0, math.pi / 2, 0), loc=(x, 0, 0.3)), P['gold'], root)
        part('bandside', box(scale=(0.045, 0.42, 0.3), loc=(x, 0, 0.15)), P['gold'], root, smooth=False, bevel=0.01)
    part('lock', box(scale=(0.1, 0.04, 0.11), loc=(0, -0.21, 0.27)), P['gold'], root, smooth=False, bevel=0.015)
    part('keyhole', box(scale=(0.02, 0.01, 0.04), loc=(0, -0.235, 0.26)), P['ink'], root, smooth=False, outline=False)
    return root


def build_house(color, opened=False):
    """opened: after the first hit - door smashed, a roof slab knocked loose, planks on the ground."""
    team = P[color]
    root = empty('root')
    part('walls', box(scale=(0.56, 0.46, 0.36), loc=(0, 0, 0.18)), P['wood_light'], root, smooth=False, bevel=0.02)
    for z in (0.09, 0.18, 0.27):
        part('log', box(scale=(0.57, 0.47, 0.012), loc=(0, 0, z)), P['wood'], root, smooth=False, outline=False)
    if opened:
        part('doorway', box(scale=(0.13, 0.02, 0.21), loc=(0, -0.236, 0.105)), P['black'], root, smooth=False, outline=False)
        part('door', box(scale=(0.13, 0.21, 0.02), rot=(0, 0, 0.5), loc=(0.12, -0.42, 0.012)), P['wood_dark'], root, smooth=False, bevel=0.01)
        for x, y, a in ((-0.22, -0.4, 0.9), (-0.1, -0.5, -0.4)):
            part('plank', box(scale=(0.16, 0.035, 0.02), rot=(0, 0, a), loc=(x, y, 0.01)), P['wood'], root, smooth=False)
    else:
        part('door', box(scale=(0.13, 0.02, 0.21), loc=(0, -0.235, 0.105)), P['wood_dark'], root, smooth=False, bevel=0.01)
    for x in (-0.17, 0.17):
        part('window', box(scale=(0.09, 0.02, 0.09), loc=(x, -0.236, 0.2)), P['window'], root, smooth=False, outline=False, emission=True, )
        part('frame', box(scale=(0.11, 0.015, 0.11), loc=(x, -0.232, 0.2)), P['wood_dark'], root, smooth=False, outline=False)
    # Gable walls in wood, roof as two coloured slabs with an overhang, so the slopes read as a roof.
    z0, z1, hy = 0.34, 0.64, 0.3
    for x in (-0.275, 0.275):
        part('gable', poly([(x, -hy, z0), (x, hy, z0), (x, 0, z1)], [(0, 1, 2)]), P['wood_light'], root, smooth=False)
    ang = math.atan2(z1 - z0, hy)
    slab = math.hypot(z1 - z0, hy) + 0.07
    for sy in (-1, 1):
        cy, cz = sy * hy / 2, (z0 + z1) / 2
        nrm = Vector((0, sy * math.sin(ang), math.cos(ang)))  # outward normal of this slope
        loc = Vector((0, cy, cz)) + nrm * 0.025 + Vector((0, sy * 0.025, -0.02))
        loose = opened and sy < 0  # the front slab is torn off
        if loose:
            part('loft', box(scale=(0.54, slab - 0.06, 0.02), rot=(-sy * ang, 0, 0), loc=tuple(loc - nrm * 0.03)), P['black'], root,
                 smooth=False, outline=False)
            for x, y, a in ((0.24, -0.46, 0.5), (0.33, -0.36, -0.3), (-0.32, -0.3, 1.2)):
                part('tile', box(scale=(0.12, 0.07, 0.02), rot=(0, 0, a), loc=(x, y, 0.012)), team, root, smooth=False, bevel=0.005)
        else:
            part('roof', box(scale=(0.68, slab, 0.05), rot=(-sy * ang, 0, 0), loc=tuple(loc)), team, root, smooth=False, bevel=0.015)
        for k in (0.3, 0.6):  # shingle rows
            l2 = Vector((0, sy * hy * (1 - k), z0 + (z1 - z0) * k)) + nrm * 0.052
            if loose:
                continue
            part('shingle', box(scale=(0.69, 0.02, 0.012), rot=(-sy * ang, 0, 0), loc=tuple(l2)), shade(team, -0.25), root, smooth=False, outline=False)
    for sx in (-1, 1):
        part('beam', box(scale=(0.035, 0.035, 0.22), rot=(0, sx * 0.55, 0), loc=(sx * 0.05, 0.0, 0.7)), P['wood_dark'], root, smooth=False, bevel=0.008)
    return root


def build_stone(_color=None):
    """A chunky boulder with a smaller rock leaning on it."""
    root = empty('root')
    part('boulder', sphere(0.3, seg=10, rings=7, cut=('above', -0.02), scale=(1.15, 0.95, 0.95), loc=(0, 0, 0.02)), P['stone'], root, smooth=False)
    part('rock', sphere(0.15, seg=8, rings=6, cut=('above', -0.01), scale=(1.1, 1, 0.85), loc=(0.27, -0.12, 0)), shade(P['stone'], 0.18), root, smooth=False)
    part('moss', sphere(0.1, seg=10, rings=6, cut=('above', 0), scale=(1.4, 1, 0.35), loc=(-0.08, -0.02, 0.27)), '#6CBB48', root, outline=False)
    return root


def build_hidden(_color=None):
    """Loot under a tarp tied with rope; the colour underneath is a secret."""
    root = empty('root')
    part('tarp', sphere(0.33, seg=20, rings=12, cut=('above', 0.0), scale=(1.1, 0.95, 1.05)), P['tarp'], root)
    part('hem', torus(0.34, 0.035, scale=(1.08, 0.93, 1), loc=(0, 0, 0.03)), shade(P['tarp'], -0.15), root)
    for a in (0.0, math.pi / 2):
        part('rope', sphere(0.337, seg=24, rings=12, cut=('above', 0.0), scale=(1.1, 0.07, 1.06), rot=(0, 0, a)), P['rope'], root, outline=False)
    part('knot', sphere(0.05, loc=(0, 0, 0.35)), P['rope'], root)
    return root


def build_key(color):
    """A big key in its team colour standing upright and facing the camera, shaped like a key icon
    (ring, shaft, teeth) so it never reads as a barrel at phone size. The colour decides who may take it."""
    team = P[color]
    dark = shade(team, -0.3)
    root = empty('root')
    key = empty('key', (0.1, 0, 0.02), root)
    key.rotation_euler = (0, math.radians(-20), math.radians(22))
    key.scale = (0.78, 0.78, 0.78)  # undo the loot turn so it faces the camera
    part('bow', torus(0.17, 0.065, seg=32, ring=12, rot=(math.pi / 2, 0, 0), loc=(0, 0, 0.74)), team, key)
    part('bowrim', torus(0.17, 0.03, seg=32, ring=8, rot=(math.pi / 2, 0, 0), loc=(0, -0.045, 0.74)), P['gold'], key, outline=False)
    part('collar', torus(0.07, 0.028, seg=20, ring=8, loc=(0, 0, 0.53)), P['gold'], key)
    part('shaft', cyl(0.05, 0.05, 0.5, seg=16, loc=(0, 0, 0.31)), team, key)
    part('tip', sphere(0.05, seg=12, rings=8, loc=(0, 0, 0.06)), team, key, outline=False)
    for z, w in ((0.1, 0.17), (0.22, 0.12)):
        part('tooth', box(scale=(w, 0.08, 0.075), loc=(w / 2 + 0.02, 0, z)), team, key, smooth=False, bevel=0.015)
        part('notch', box(scale=(w * 0.6, 0.02, 0.02), loc=(w / 2 + 0.03, -0.045, z)), dark, key, smooth=False, outline=False)
    return root


def build_padlock(color):
    """A big padlock in the colour of the key that opens it, placed where the chest's lock is so the
    two frames line up in the game. A gold plate with a keyhole makes it read as a lock at small size."""
    team = P[color]
    root = empty('root')
    lock = empty('lock', (0, -0.3, 0.2), root)
    lock.scale = (1.5, 1.5, 1.5)
    part('shackle', torus(0.09, 0.032, seg=24, ring=10, rot=(math.pi / 2, 0, 0), loc=(0, 0, 0.13)), P['steel'], lock)
    part('body', box(scale=(0.28, 0.1, 0.22), loc=(0, 0, 0.02)), team, lock, smooth=False, bevel=0.03)
    part('plate', box(scale=(0.15, 0.02, 0.14), loc=(0, -0.055, 0.02)), P['gold'], lock, smooth=False, outline=False)
    part('hole', sphere(0.03, seg=12, rings=8, loc=(0, -0.068, 0.045)), P['ink'], lock, outline=False)
    part('slot', box(scale=(0.018, 0.01, 0.055), loc=(0, -0.068, 0.0)), P['ink'], lock, smooth=False, outline=False)
    return root


def build_ice(_color=None):
    """A block of ice that encloses one loot object (drawn semi-transparent on top of it)."""
    root = empty('root')
    part('block', box(scale=(0.66, 0.54, 0.62), loc=(0, 0, 0.31)), P['ice'], root, smooth=False, bevel=0.07)
    part('top', box(scale=(0.5, 0.4, 0.02), loc=(0, 0, 0.625)), P['white'], root, smooth=False, outline=False)
    for x, z, a in ((-0.18, 0.4, 0.5), (-0.08, 0.46, 0.5), (0.2, 0.22, -0.4)):  # glints on the front face
        part('glint', box(scale=(0.03, 0.01, 0.2), rot=(0, a, 0), loc=(x, -0.275, z)), P['white'], root, smooth=False, outline=False, emission=True)
    for x in (-0.2, 0.05, 0.24):  # icicles hanging from the top edge
        part('icicle', cyl(0.04, 0.0, 0.13, seg=8, rot=(math.pi, 0, 0), loc=(x, -0.27, 0.56)), P['ice_dark'], root, smooth=False, outline=False)
    return root


def build_heavy(color):
    """0.8: heavy treasure – a big iron-bound chest lashed to a wooden sledge. It fills two carry slots."""
    team = P[color]
    root = empty('root')
    for y in (-0.17, 0.17):  # sledge runners, curled at the front
        part('runner', box(scale=(0.7, 0.05, 0.04), loc=(0, y, 0.02)), P['wood_dark'], root, smooth=False, bevel=0.01)
        part('curl', torus(0.06, 0.022, seg=16, ring=6, rot=(math.pi / 2, 0, 0), loc=(0.36, y, 0.07)), P['wood_dark'], root)
    part('base', box(scale=(0.62, 0.44, 0.34), loc=(0, 0, 0.22)), shade(team, -0.15), root, smooth=False, bevel=0.03)
    part('lid', box(scale=(0.64, 0.46, 0.1), loc=(0, 0, 0.42)), team, root, smooth=False, bevel=0.03)
    for x in (-0.24, 0.0, 0.24):  # thick iron bands
        part('band', box(scale=(0.06, 0.47, 0.48), loc=(x, 0, 0.25)), P['iron'], root, smooth=False, bevel=0.012)
        for z in (0.12, 0.3):
            part('rivet', sphere(0.018, seg=8, rings=6, loc=(x, -0.24, z)), P['steel'], root, outline=False)
    part('rope', torus(0.33, 0.016, seg=24, ring=6, scale=(1, 0.75, 1), rot=(0, math.pi / 2, 0), loc=(0, 0, 0.25)), P['rope'], root)
    part('weight', box(scale=(0.16, 0.03, 0.1), loc=(0, -0.24, 0.42)), P['gold'], root, smooth=False, bevel=0.01)
    return root


def build_snow(_color=None):
    """0.8: a heap of avalanche snow that buries one loot object (drawn semi-transparent on top of it)."""
    root = empty('root')
    part('heap', sphere(1, seg=20, rings=12, cut=('above', 0.0), scale=(0.42, 0.34, 0.5), loc=(0, 0, 0.02)), P['snow'], root)
    for x, y, r in ((-0.22, -0.1, 0.17), (0.2, -0.12, 0.15), (0.0, 0.14, 0.2), (0.05, -0.2, 0.12)):
        part('lump', sphere(r, seg=14, rings=8, scale=(1, 1, 0.75), loc=(x, y, 0.1)), P['snow_shade'] if x > 0.1 else P['snow'], root)
    for x, z in ((-0.12, 0.42), (0.1, 0.3)):  # a few rocks swept along
        part('pebble', sphere(0.04, seg=8, rings=5, loc=(x, -0.3, z)), P['granite'], root, smooth=False, outline=False)
    return root


def build_cart(_color=None):
    """0.9: the front half of a mine cart, drawn in front of the loot that rides in it."""
    root = empty('root')
    part('front', box(scale=(0.76, 0.06, 0.3), loc=(0, -0.24, 0.2)), P['wood'], root, smooth=False, bevel=0.02)
    for x in (-0.36, 0.36):
        part('side', box(scale=(0.06, 0.4, 0.3), loc=(x, -0.06, 0.2)), P['wood_dark'], root, smooth=False, bevel=0.02)
    for z in (0.08, 0.32):
        part('band', box(scale=(0.8, 0.07, 0.045), loc=(0, -0.25, z)), P['iron'], root, smooth=False, bevel=0.01)
    for x in (-0.26, 0.26):
        part('wheel', cyl(0.1, 0.1, 0.05, seg=20, rot=(math.pi / 2, 0, 0), loc=(x, -0.29, 0.03)), P['iron'], root)
        part('hub', sphere(0.035, seg=10, rings=6, loc=(x, -0.32, 0.03)), P['rail'], root, outline=False)
    return root


def build_rubble(_color=None):
    """0.9: rock from a cave-in burying one loot object (drawn a little see-through on top of it)."""
    root = empty('root')
    for x, y, z, r, col in ((-0.2, -0.08, 0.12, 0.2, 'mine_rock'), (0.18, -0.1, 0.12, 0.19, 'granite_dark'), (0.0, 0.12, 0.18, 0.23, 'mine_rock'),
                            (-0.04, -0.18, 0.32, 0.16, 'granite'), (0.2, 0.06, 0.34, 0.13, 'mine_dark'), (-0.22, 0.1, 0.34, 0.12, 'granite')):
        part('rock', sphere(r, seg=8, rings=5, scale=(1.1, 1, 0.8), loc=(x, y, z)), P[col], root, smooth=False)
    for x, z in ((-0.3, 0.05), (0.32, 0.04), (0.05, 0.02)):
        part('pebble', sphere(0.05, seg=6, rings=4, loc=(x, -0.3, z)), P['granite'], root, smooth=False, outline=False)
    return root


def build_props(_color=None):
    """0.9: timber props holding up the roof over a cave-in treasure (posts at the sides, a beam above)."""
    root = empty('root')
    for x in (-0.38, 0.38):
        part('post', box(scale=(0.07, 0.07, 0.8), loc=(x, -0.18, 0.4)), P['wood'], root, smooth=False, bevel=0.012)
    part('beam', box(scale=(0.92, 0.09, 0.08), loc=(0, -0.18, 0.82)), P['wood_dark'], root, smooth=False, bevel=0.012)
    part('crack', box(scale=(0.18, 0.02, 0.02), rot=(0, 0.5, 0), loc=(0.12, -0.235, 0.84)), P['black'], root, smooth=False, outline=False)
    part('lantern', cyl(0.045, 0.05, 0.09, seg=10, loc=(-0.38, -0.26, 0.62)), P['window'], root, outline=False, emission=True)
    return root


def build_keg(color):
    """A squat black powder keg with a band in the team colour, a skull-free warning stripe and a lit fuse."""
    team = P[color]
    root = empty('root')
    prof = [(0.19 + 0.045 * math.sin(math.pi * k / 10), 0.5 * k / 10) for k in range(11)]
    part('body', lathe(prof), P['soot'], root)
    part('band', lathe([(0.238, 0.2), (0.238, 0.31)]), team, root)
    for z in (0.06, 0.44):
        rr = 0.19 + 0.045 * math.sin(math.pi * z / 0.5) + 0.01
        part('hoop', lathe([(rr, z - 0.02), (rr, z + 0.02)]), P['steel_dark'], root)
    part('lid', cyl(0.19, 0.19, 0.02, loc=(0, 0, 0.505)), P['ash'], root, smooth=False)
    part('fuse', cyl(0.014, 0.014, 0.16, seg=8, rot=(0.35, 0.25, 0), loc=(0.03, -0.02, 0.58)), P['rope'], root)
    part('spark', sphere(0.045, seg=10, rings=6, loc=(0.06, -0.05, 0.66)), P['lava_hot'], root, outline=False, emission=True)
    part('spark2', sphere(0.028, seg=8, rings=6, loc=(0.09, -0.07, 0.69)), P['lava'], root, outline=False, emission=True)
    return root


def build_cage(color):
    """A round cage with bars in the team colour. The prisoner is drawn by the game behind the bars."""
    team = P[color]
    root = empty('root')
    part('base', cyl(0.3, 0.32, 0.07, seg=28, loc=(0, 0, 0.035)), P['wood'], root, bevel=0.01)
    part('ring', torus(0.28, 0.022, seg=32, ring=8, loc=(0, 0, 0.62)), team, root)
    part('ringlow', torus(0.28, 0.018, seg=32, ring=8, loc=(0, 0, 0.09)), team, root)
    for k in range(10):  # only the bars in front and at the sides (the back ones would hide the prisoner)
        a = math.pi * (1.05 + 0.9 * k / 9)
        part('bar', cyl(0.016, 0.016, 0.56, seg=8, loc=(0.28 * math.cos(a), 0.28 * math.sin(a), 0.36)), team, root)
    for k in range(4):
        a = math.pi * k / 4
        part('dome', torus(0.28, 0.014, seg=24, ring=6, rot=(math.pi / 2, 0, a), loc=(0, 0, 0.62), scale=(1, 1, 0.55)), team, root, outline=False)
    part('hook', torus(0.05, 0.014, seg=16, ring=6, rot=(math.pi / 2, 0, 0), loc=(0, 0, 0.8)), P['steel_dark'], root)
    part('lock', box(scale=(0.09, 0.03, 0.08), loc=(0, -0.29, 0.3)), P['gold'], root, smooth=False)
    return root


def build_gold(_color=None):
    """Asgård's golden treasure: a heap of coins with a goblet and a red gem. No colour – anyone may take it."""
    root = empty('root')
    part('heap', sphere(0.3, seg=24, rings=12, cut=('above', 0.0), scale=(1.15, 1.0, 0.5)), P['gold'], root)
    for k in range(14):  # coins lying on and around the heap
        a = 2.4 * k
        r = 0.12 + 0.2 * ((k * 37) % 10) / 10
        z = max(0.02, 0.2 * (1 - (r / 0.34) ** 2))
        part('coin', cyl(0.06, 0.06, 0.016, seg=16, rot=(0.6 * math.sin(k), 0.5 * math.cos(k * 1.3), 0),
                         loc=(r * math.cos(a), r * math.sin(a) * 0.9, z)), P['gold'] if k % 3 else P['gold_dark'], root)
    # Three towers of stacked coins on the heap, and a red gem in front.
    for (cx, cy, n) in ((-0.13, 0.0, 4), (0.12, 0.04, 3), (0.0, 0.14, 5)):
        for k in range(n):
            part('stack', cyl(0.075, 0.075, 0.028, seg=20, loc=(cx + 0.006 * math.sin(k * 2.1), cy, 0.12 + 0.032 * k)),
                 P['gold'] if k % 2 else P['gold_dark'], root)
    part('gem', sphere(0.045, seg=12, rings=8, loc=(0.02, -0.2, 0.1)), P['red'], root, emission=True)
    for x, z in ((-0.2, 0.12), (0.22, 0.1), (-0.13, 0.25)):  # glints
        part('glint', sphere(0.025, seg=8, rings=6, loc=(x, -0.27, z)), P['white'], root, outline=False, emission=True)
    return root


def build_gate(color):
    """Valhalla's gate: a marble arch with a lintel in the gate's colour and a round gold plaque, drawn on top
    of the loot it guards (like the padlock). The game writes how many items are still needed on the plaque."""
    team = P[color]
    root = empty('root')
    gate = empty('gate', (0, -0.3, 0), root)
    gate.rotation_euler.z = math.radians(22)  # undo the loot turn so the arch faces the camera
    for x in (-0.3, 0.3):
        part('pillar', cyl(0.055, 0.05, 0.56, seg=12, loc=(x, 0, 0.28)), P['marble'], gate)
        part('base', box(scale=(0.14, 0.14, 0.05), loc=(x, 0, 0.025)), P['marble_shade'], gate, smooth=False, bevel=0.01)
        part('capital', box(scale=(0.14, 0.14, 0.04), loc=(x, 0, 0.58)), P['marble_shade'], gate, smooth=False, bevel=0.01)
    part('lintel', box(scale=(0.78, 0.13, 0.1), loc=(0, 0, 0.65)), team, gate, smooth=False, bevel=0.02)
    part('trim', box(scale=(0.8, 0.14, 0.025), loc=(0, 0, 0.71)), P['gold'], gate, smooth=False, bevel=0.008)
    part('plaque', cyl(0.11, 0.11, 0.04, seg=24, rot=(math.pi / 2, 0, 0), loc=(0, -0.09, 0.65)), P['gold'], gate)
    part('plaquein', cyl(0.085, 0.085, 0.02, seg=24, rot=(math.pi / 2, 0, 0), loc=(0, -0.11, 0.65)), shade(team, -0.35), gate, outline=False)
    return root


def build_wisp(color):
    """Niflheim's will-o'-wisp (0.7): a glowing flame in its colour floating over a pale stone, with a bright core."""
    team = P[color]
    root = empty('root')
    part('stone', sphere(1, seg=14, rings=8, cut=('above', 0.0), scale=(0.24, 0.2, 0.09)), P['mist'], root, smooth=False)
    part('flame', sphere(1, seg=24, rings=14, scale=(0.2, 0.2, 0.22), loc=(0, 0, 0.34)), team, root, emission=True)
    part('tip', cyl(0.17, 0.0, 0.34, seg=16, loc=(0, 0, 0.6)), team, root, emission=True)
    part('inner', sphere(1, seg=18, rings=10, scale=(0.12, 0.08, 0.15), loc=(0, -0.14, 0.36)), shade(team, 0.45), root, outline=False, emission=True)
    part('core', sphere(0.055, seg=14, rings=8, loc=(0, -0.21, 0.34)), P['white'], root, outline=False, emission=True)
    for k, (x, z) in enumerate(((-0.26, 0.2), (0.27, 0.46), (0.18, 0.12))):  # drifting sparks
        part('spark', sphere(0.03, seg=8, rings=6, loc=(x, -0.05, z)), P['white'] if k % 2 else shade(team, 0.4), root,
             outline=False, emission=True)
    return root


def build_shackle(_color=None):
    """The chain overlay (0.7): an iron cuff around the loot with a short chain hanging from it."""
    root = empty('root')
    sh = empty('shackle', (0, -0.3, 0.14), root)
    sh.rotation_euler.z = math.radians(22)
    sh.scale = (1.35, 1.35, 1.35)  # face the camera like the gate
    part('cuff', torus(0.13, 0.035, seg=24, ring=10, rot=(math.pi / 2, 0, 0)), P['iron'], sh)
    part('rivet', sphere(0.035, seg=10, rings=6, loc=(0, -0.04, 0.13)), P['steel'], sh)
    for k in range(3):  # links trailing off to the side
        part('link', torus(0.06, 0.018, seg=16, ring=8, rot=(math.pi / 2 if k % 2 else 0, 0, 0),
                           loc=(0.17 + 0.09 * k, 0, -0.03 - 0.03 * k)), P['iron'], sh)
    return root


def build_raven(t):
    """A cartoon raven seen from the side, wings at phase t (0..1 of one flap)."""
    root = empty('root')
    blk = P['raven']
    part('body', sphere(1, scale=(0.3, 0.16, 0.17), loc=(0, 0, 0)), blk, root)
    part('head', sphere(0.13, loc=(0.3, 0, 0.1)), blk, root)
    part('beak', cyl(0.05, 0.0, 0.16, seg=10, rot=(0, math.pi / 2, 0), loc=(0.47, 0, 0.08)), '#5A5F6A', root)
    part('eye', sphere(0.03, seg=10, rings=6, loc=(0.36, -0.11, 0.15)), P['white'], root, outline=False)
    part('pupil', sphere(0.016, seg=8, rings=6, loc=(0.375, -0.13, 0.155)), P['black'], root, outline=False)
    part('tail', box(scale=(0.24, 0.12, 0.03), rot=(0, 0.25, 0), loc=(-0.36, 0, -0.02)), blk, root, smooth=False)
    flap = math.sin(2 * math.pi * t)
    for side in (-1, 1):
        wing = empty('wing', (0, side * 0.1, 0.1), root)
        wing.rotation_euler = (side * (0.2 + 0.8 * flap), 0, side * -0.45)  # swept back
        part('feathers', sphere(1, seg=20, rings=10, scale=(0.17, 0.4, 0.03), loc=(0, side * 0.34, 0)), '#343A48', wing)
        for k in range(3):  # three long primary feathers
            part('primary', sphere(1, seg=12, rings=6, scale=(0.05, 0.16, 0.02), loc=(-0.06 - 0.05 * k, side * (0.72 - 0.03 * k), 0)),
                 '#2B2F38', wing)
    for side in (-1, 1):
        part('leg', cyl(0.012, 0.012, 0.12, seg=6, loc=(0.02, side * 0.05, -0.2)), '#5A5F6A', root, outline=False)
    return root


RAVEN_W, RAVEN_H, RAVEN_FRAMES = 200, 160, 6


def render_raven(manifest):
    frames = []
    for f in range(RAVEN_FRAMES):
        reset_scene()
        OUTLINE_W[0] = 0.014
        build_raven(f / RAVEN_FRAMES)
        cam = camera((0, 0, 0.05), 1.9, (RAVEN_W, RAVEN_H), elev=30)
        path = os.path.join(TMP, 'raven', f'fly_{f:02d}.png')
        render_to(path)
        frames.append(path)
    rel = 'assets/fx/raven.webp'
    pack(frames, RAVEN_W, RAVEN_H, 3, os.path.join(PUBLIC, rel))
    manifest['raven'] = {'sheet': rel, 'frameWidth': RAVEN_W, 'frameHeight': RAVEN_H, 'originX': 0.5, 'originY': 0.5,
                         'anims': {'fly': {'start': 0, 'end': RAVEN_FRAMES - 1, 'fps': 12}}}



# ---------------------------------------------------------------- bosses (0.5)
# Each boss stands in the sea next to the island: a few idle frames plus a portrait for the story cards.
def water_ring(root, r=0.55):
    part('sea', cyl(r, r, 0.02, seg=40, loc=(0, 0, 0.0)), P['sea'], root, outline=False)
    part('foam', torus(r * 0.82, 0.035, seg=40, ring=8, scale=(1, 1, 0.6), loc=(0, 0, 0.02)), P['white'], root, outline=False)


def build_serpent(t):
    """A sea serpent: two coils out of the water and a tall neck with a finned head, facing the viewer."""
    root = empty('root')
    water_ring(root, 0.75)
    p = 2 * math.pi * t
    body, belly = P['serpent'], P['serpent_belly']
    # Two coils (half rings standing in the water) behind the neck.
    for k, (x, r) in enumerate(((-0.5, 0.2), (0.45, 0.17))):
        rise = 0.02 * math.sin(p + k * 2)
        for i in range(11):
            a = math.pi * i / 10
            part('coil', sphere(0.085 - 0.01 * k, seg=14, rings=8, loc=(x + r * math.cos(a), 0.2, r * math.sin(a) + rise)), body, root)
        for i in (3, 5, 7):
            a = math.pi * i / 10
            part('spike', cyl(0.04, 0.0, 0.09, seg=8, loc=(x + (r + 0.07) * math.cos(a), 0.2, (r + 0.07) * math.sin(a) + rise)),
                 P['serpent_fin'], root, smooth=False)
    # The neck: a column of shrinking spheres, swaying.
    sway = 0.05 * math.sin(p)
    neck = []
    for i in range(14):
        u = i / 13
        x = 0.0 + sway * u + 0.08 * math.sin(u * math.pi)
        z = 0.02 + 0.95 * u
        r = 0.15 - 0.05 * u
        neck.append((x, z))
        part('neck', sphere(r, seg=16, rings=10, loc=(x, 0, z)), body, root)
        part('belly', sphere(r * 0.75, seg=14, rings=8, scale=(1, 0.6, 1), loc=(x, -r * 0.55, z)), belly, root, outline=False)
        if i % 3 == 1 and i < 12:
            part('fin', poly([(0, 0, 0), (0, 0.16, 0.06), (0, 0.02, 0.14)], [(0, 1, 2)], loc=(x, r * 0.6, z)), P['serpent_fin'], root, smooth=False)
    hx, hz = neck[-1]
    head = empty('head', (hx, 0, hz + 0.08), root)
    head.rotation_euler = (0.05 * math.sin(p + 1), 0, 0.08 * math.sin(p))
    part('skull', sphere(1, scale=(0.2, 0.2, 0.15), loc=(0, 0, 0)), body, head)
    part('snout', sphere(1, scale=(0.13, 0.17, 0.09), loc=(0, -0.17, -0.03)), body, head)
    part('jaw', sphere(1, scale=(0.12, 0.15, 0.05), loc=(0, -0.15, -0.1)), belly, head)
    part('mouth', sphere(1, scale=(0.1, 0.05, 0.025), loc=(0, -0.28, -0.07)), P['mouth'], head, outline=False)
    for sx in (-1, 1):
        part('eye', sphere(0.06, seg=16, rings=10, loc=(sx * 0.1, -0.12, 0.08)), P['lava_hot'], head, emission=True)
        part('pupil', box(scale=(0.014, 0.02, 0.07), loc=(sx * 0.1, -0.175, 0.08)), P['black'], head, smooth=False, outline=False)
        part('fang', cyl(0.018, 0.0, 0.07, seg=8, rot=(math.pi, 0, 0), loc=(sx * 0.05, -0.3, -0.09)), P['white'], head, smooth=False)
        part('frill', poly([(0, 0, 0), (sx * 0.22, 0.08, 0.12), (sx * 0.2, 0.12, -0.06)], [(0, 1, 2)], loc=(sx * 0.14, 0.02, 0.0)),
             P['serpent_fin'], head, smooth=False)
    part('crest', poly([(0, -0.1, 0), (0, 0.18, 0.06), (0, 0.04, 0.22)], [(0, 1, 2)], loc=(0, 0, 0.1)), P['serpent_fin'], head, smooth=False)
    return root


def build_ulvhild(t):
    """Jarl Ulvhild: a jarl with silver braids, a violet cloak and a wolf pelt, standing on a rock in the sea."""
    root = empty('root')
    water_ring(root, 0.55)
    part('rock', sphere(1, scale=(0.42, 0.34, 0.16), loc=(0, 0, 0.02)), P['stone'], root)
    rig = build_viking('ulvhild')
    rig['root'].parent = root
    rig['root'].location.z = 0.14
    pose_viking(rig, 'idle', t)
    # A thick wolf-fur collar around her shoulders, with two paws hanging in front.
    hips = rig['hips']
    part('fur', torus(0.25, 0.08, seg=28, ring=10, scale=(1, 0.9, 0.7), loc=(0, 0, 0.38)), P['wolf_dark'], hips)
    for sx in (-1, 1):
        part('paw', sphere(1, scale=(0.06, 0.05, 0.1), loc=(sx * 0.12, -0.25, 0.27)), P['wolf_dark'], hips)
    return root


def build_ymer(t):
    """Ymer the Frost Giant: an icy giant rising waist-deep from the sea, icicle beard and crystal shoulders."""
    root = empty('root')
    water_ring(root, 0.7)
    p = 2 * math.pi * t
    body = empty('body', (0, 0, 0.012 * math.sin(p)), root)
    body.rotation_euler = (0, 0.03 * math.sin(p), 0)
    skin, ice = P['giant_skin'], P['giant_ice']
    part('torso', sphere(1, scale=(0.4, 0.3, 0.42), loc=(0, 0, 0.3)), ice, body)
    part('chest', sphere(1, scale=(0.28, 0.12, 0.18), loc=(0, -0.21, 0.4)), skin, body, outline=False)
    for sx in (-1, 1):
        part('shoulder', sphere(0.14, loc=(sx * 0.4, 0, 0.58)), ice, body)
        for k in range(2):
            part('crystal', cyl(0.045, 0.0, 0.16 - 0.04 * k, seg=6, rot=(0, sx * (0.5 + 0.4 * k), 0),
                                loc=(sx * (0.44 + 0.07 * k), 0.0, 0.68 - 0.04 * k)), P['ice_dark'], body, smooth=False)
        arm = empty('arm', (sx * 0.46, 0, 0.52), body)
        arm.rotation_euler = (0.1 * math.sin(p + sx), sx * 0.25, 0)
        part('upper', sphere(1, scale=(0.13, 0.13, 0.26), loc=(0, 0, -0.18)), ice, arm)
        part('fist', sphere(0.15, loc=(0, -0.04, -0.44)), skin, arm)
    head = empty('head', (0, 0, 0.98), body)
    head.rotation_euler = (0.04 * math.sin(p), 0, 0.05 * math.sin(p + 1))
    part('skull', sphere(0.24, scale=(1, 0.95, 1.05)), skin, head)
    part('brow', box(scale=(0.36, 0.08, 0.06), loc=(0, -0.2, 0.06)), ice, head, smooth=False, bevel=0.02)
    for sx in (-1, 1):
        part('eye', sphere(0.04, seg=12, rings=8, loc=(sx * 0.09, -0.21, 0.0)), '#E8FBFF', head, emission=True, outline=False)
    part('nose', sphere(0.06, loc=(0, -0.25, -0.04)), ice, head)
    for k in range(7):  # the icicle beard
        x = -0.15 + 0.05 * k
        length = 0.22 + 0.1 * math.sin(k * 1.7) ** 2
        part('icicle', cyl(0.045, 0.0, length, seg=6, rot=(math.pi, 0, 0), loc=(x, -0.17, -0.12 - length / 2)), P['ice'], head, smooth=False)
    for k in range(5):  # a crown of ice spikes
        a = math.pi * (0.15 + 0.7 * k / 4)
        part('spike', cyl(0.05, 0.0, 0.2, seg=6, rot=(-0.2, (a - math.pi / 2) * 0.6, 0),
                          loc=(0.2 * math.cos(a), 0.03, 0.2 + 0.05 * math.sin(a))), P['ice_dark'], head, smooth=False)
    return root


def build_surt(t):
    """Surtr the Fire Giant: black basalt with glowing lava cracks, burning hair and a flaming sword raised high."""
    root = empty('root')
    p = 2 * math.pi * t
    part('lavapool', cyl(0.65, 0.65, 0.02, seg=40), P['lava'], root, outline=False, emission=True)
    part('crust', torus(0.55, 0.05, seg=40, ring=8, scale=(1, 1, 0.5), loc=(0, 0, 0.02)), P['basalt'], root)
    body = empty('body', (0, 0, 0.012 * math.sin(p)), root)
    rock, glow, hot = P['soot'], P['lava'], P['lava_hot']
    part('torso', sphere(1, scale=(0.44, 0.3, 0.44), loc=(0, 0, 0.32)), rock, body)
    for k, (x, z, rz) in enumerate(((-0.12, 0.45, 0.5), (0.1, 0.3, -0.4), (-0.05, 0.18, 0.2), (0.18, 0.52, 0.9))):
        part('crack', box(scale=(0.18, 0.02, 0.025), rot=(0, rz, 0), loc=(x, -0.29, z)), hot if k % 2 else glow, body,
             smooth=False, outline=False, emission=True)
    for sx in (-1, 1):
        part('shoulder', sphere(0.19, loc=(sx * 0.42, 0, 0.6)), P['basalt'], body)
        part('spike', cyl(0.06, 0.0, 0.16, seg=6, rot=(0, sx * 0.5, 0), loc=(sx * 0.5, 0, 0.76)), rock, body, smooth=False)
    # Left arm on the hip, right arm raising the burning sword.
    armL = empty('armL', (-0.5, 0, 0.55), body)
    armL.rotation_euler = (0, 0.5, 0)
    part('upper', sphere(1, scale=(0.12, 0.12, 0.24), loc=(0, 0, -0.17)), rock, armL)
    part('fist', sphere(0.13, loc=(0, 0, -0.4)), P['basalt'], armL)
    armR = empty('armR', (0.5, 0, 0.6), body)
    armR.rotation_euler = (0.1 * math.sin(p), -2.5, 0)
    part('upper', sphere(1, scale=(0.12, 0.12, 0.24), loc=(0, 0, -0.17)), rock, armR)
    part('fist', sphere(0.13, loc=(0, 0, -0.4)), P['basalt'], armR)
    part('guard', box(scale=(0.28, 0.06, 0.05), loc=(0, 0, -0.5)), P['gold'], armR, smooth=False, bevel=0.01)
    part('blade', box(scale=(0.09, 0.03, 0.75), loc=(0, 0, -0.9)), hot, armR, smooth=False, emission=True)
    for k in range(5):
        f = 0.5 + 0.5 * math.sin(p * 2 + k)
        part('flame', cyl(0.07, 0.0, 0.18 + 0.08 * f, seg=8, rot=(0, 0.3 * math.sin(k), 0), loc=(0.07 * math.sin(k * 2.3), 0, -0.6 - 0.16 * k)),
             glow, armR, smooth=False, outline=False, emission=True)
    head = empty('head', (0, 0, 0.84), body)
    head.rotation_euler = (0.04 * math.sin(p), 0, 0.05 * math.sin(p + 1))
    part('skull', sphere(0.23, scale=(1, 0.95, 1.05)), P['basalt'], head)
    part('jaw', sphere(1, scale=(0.18, 0.14, 0.1), loc=(0, -0.08, -0.15)), rock, head)
    part('mouth', box(scale=(0.16, 0.02, 0.03), loc=(0, -0.21, -0.1)), hot, head, smooth=False, outline=False, emission=True)
    for sx in (-1, 1):
        part('eye', sphere(0.045, seg=12, rings=8, scale=(1.3, 1, 0.7), loc=(sx * 0.09, -0.2, 0.03)), hot, head, emission=True, outline=False)
        part('horn', cyl(0.06, 0.0, 0.26, seg=8, rot=(0, sx * 0.7, 0), loc=(sx * 0.24, 0, 0.18)), P['ash'], head, smooth=False)
    for k in range(6):  # hair of fire
        f = 0.5 + 0.5 * math.sin(p * 2 + k * 1.3)
        x = -0.15 + 0.06 * k
        part('fire', cyl(0.07, 0.0, 0.2 + 0.1 * f, seg=8, rot=(0.2, 0.25 * (x / 0.15), 0), loc=(x, 0.06, 0.28)),
             hot if k % 2 else glow, head, smooth=False, outline=False, emission=True)
    return root


def build_loke(t):
    """Loke the trickster: a grinning god in a two-pointed hood on a rock in the sea, a green flame of magic in
    one hand and a golden mask – his lies – in the other."""
    root = empty('root')
    water_ring(root, 0.55)
    part('rock', sphere(1, scale=(0.42, 0.34, 0.16), loc=(0, 0, 0.02)), P['stone'], root)
    rig = build_viking('loke')
    rig['root'].parent = root
    rig['root'].location.z = 0.14
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armL'].rotation_euler = (-0.9, 0.5, 0)
    rig['armR'].rotation_euler = (-1.1 + 0.08 * math.sin(p), -0.4, 0)
    flame = empty('flame', (0, -0.02, -0.34), rig['armL'])
    for k in range(4):
        f = 0.5 + 0.5 * math.sin(p * 2 + k * 1.6)
        part('magic', cyl(0.06 - 0.01 * k, 0.0, 0.16 + 0.06 * f, seg=8, rot=(0.3 * math.sin(k), 0.3 * math.cos(k), 0),
                          loc=(0.02 * math.sin(k * 2), 0, -0.04 - 0.04 * k)), P['magic'] if k % 2 else P['loke'], flame,
             smooth=False, outline=False, emission=True)
    mask = empty('mask', (0, -0.08, -0.36), rig['armR'])
    mask.rotation_euler = (math.pi / 2 + 0.3, 0, 0)
    part('mask', sphere(1, seg=18, rings=10, cut=('above', 0.0), scale=(0.15, 0.17, 0.06)), P['gold'], mask)
    for sx in (-1, 1):
        part('maskeye', sphere(0.025, seg=8, rings=6, loc=(sx * 0.055, -0.04, 0.05)), P['black'], mask, outline=False)
    part('maskgrin', box(scale=(0.1, 0.02, 0.012), loc=(0, 0.06, 0.05)), P['black'], mask, smooth=False, outline=False)
    return root


def build_hel(t):
    """Hel, Loke's daughter and queen of the dead (0.7): half her face snow-white, half dark, an iron crown, a staff
    with a pale spirit flame, standing on a dark rock in drifting mist."""
    root = empty('root')
    water_ring(root, 0.55)
    part('rock', sphere(1, scale=(0.42, 0.34, 0.16), loc=(0, 0, 0.02)), P['basalt'], root)
    rig = build_viking('hel')
    rig['root'].parent = root
    rig['root'].location.z = 0.14
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armR'].rotation_euler = (-0.5 + 0.04 * math.sin(p), -0.35, 0)
    rig['armL'].rotation_euler = (-0.5, 0.5, 0)
    rig['flame'].scale = (1, 1, 1 + 0.15 * math.sin(p * 2))
    for k in range(6):  # mist puffs around the rock
        a = 2 * math.pi * k / 6 + p / 3
        part('mistpuff', sphere(0.13 + 0.03 * (k % 2), seg=12, rings=8, scale=(1.4, 1, 0.5), loc=(0.48 * math.cos(a), 0.36 * math.sin(a), 0.1)),
             P['mist'], root, outline=False)
    return root


def build_trym(t):
    """Trym, king of the giants (0.8): a grey-bearded giant with a gold crown, a fur mantle and a great hammer,
    on a snowy mountain top with snow drifting past."""
    root = empty('root')
    water_ring(root, 0.6)
    part('peak', cyl(0.62, 0.18, 0.42, seg=9, loc=(0, 0, 0.0)), P['granite'], root, smooth=False)
    part('peaksnow', cyl(0.3, 0.17, 0.08, seg=9, loc=(0, 0, 0.19)), P['snow'], root, smooth=False, outline=False)
    part('ledge', sphere(1, seg=10, rings=6, cut=('above', 0.0), scale=(0.3, 0.22, 0.12), loc=(0.42, -0.1, -0.05)), P['granite_dark'], root, smooth=False)
    rig = build_viking('trym')
    rig['root'].parent = root
    rig['root'].location.z = 0.22
    rig['root'].scale = (1.15, 1.15, 1.15)
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armR'].rotation_euler = (-0.35 + 0.08 * math.sin(p), -0.2, 0)
    rig['armL'].rotation_euler = (0.2, 0.3, 0)
    for k in range(7):  # snowflakes drifting down and sideways
        a = 2 * math.pi * k / 7
        z = (0.2 + 1.3 * ((k / 7 - t) % 1))
        part('flake', sphere(0.03, seg=8, rings=5, loc=(0.62 * math.cos(a), 0.3 * math.sin(a) - 0.2, z)), P['snow'], root, outline=False)
    return root


def build_brokk(t):
    """Brokk the dwarf smith (0.9): at his anvil on a rocky ledge, hammer raised, with glowing coals and sparks."""
    root = empty('root')
    water_ring(root, 0.6)
    part('ledge', cyl(0.62, 0.5, 0.3, seg=9, loc=(0, 0, -0.02)), P['mine_rock'], root, smooth=False)
    part('anvilbase', box(scale=(0.16, 0.14, 0.16), loc=(0.3, -0.28, 0.21)), P['iron'], root, smooth=False, bevel=0.02)
    part('anvil', box(scale=(0.34, 0.16, 0.09), loc=(0.3, -0.28, 0.33)), P['steel_dark'], root, smooth=False, bevel=0.02)
    part('horn', cyl(0.07, 0.0, 0.18, seg=8, rot=(0, math.pi / 2, 0), loc=(0.55, -0.28, 0.34)), P['steel_dark'], root, smooth=False)
    part('hotiron', box(scale=(0.16, 0.05, 0.025), loc=(0.3, -0.28, 0.39)), P['ember'], root, smooth=False, outline=False, emission=True)
    part('forge', cyl(0.2, 0.24, 0.2, seg=10, loc=(-0.38, 0.12, 0.25)), P['mine_dark'], root, smooth=False)
    part('coals', sphere(0.17, seg=10, rings=6, cut=('above', 0.0), scale=(1, 1, 0.4), loc=(-0.38, 0.12, 0.35)), P['ember'], root,
         outline=False, emission=True)
    rig = build_viking('brokk')
    rig['root'].parent = root
    rig['root'].location = (-0.05, 0.0, 0.13)
    rig['root'].rotation_euler.z = math.radians(-25)
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armR'].rotation_euler = (-1.6 - 0.9 * max(0.0, math.sin(p)), 0, 0)  # the hammer rises and falls
    for k in range(6):  # sparks flying off the anvil
        a = 2 * math.pi * k / 6
        u = (k / 6 + t) % 1
        part('spark', sphere(0.022, seg=6, rings=4, loc=(0.3 + 0.35 * u * math.cos(a), -0.28 + 0.2 * u * math.sin(a), 0.42 + 0.45 * u - 0.5 * u * u)),
             P['lava_hot'], root, outline=False, emission=True)
    return root


def build_julbocken(t):
    """Julbocken (0.9, Midvinterblot): Freja's straw Yule goat come alive – big, with red ribbons, frost-blue eyes
    and curled horns, stamping on an ice floe while snow drifts past."""
    root = empty('root')
    water_ring(root, 0.7)
    part('floe', cyl(0.62, 0.55, 0.12, seg=9, loc=(0, 0, 0.0)), P['ice'], root, smooth=False)
    part('floesnow', cyl(0.5, 0.45, 0.05, seg=9, loc=(0, 0, 0.07)), P['snow'], root, smooth=False, outline=False)
    p = 2 * math.pi * t
    goat = empty('goat', (0, 0, 0.08 + 0.015 * abs(math.sin(p))), root)
    goat.rotation_euler.z = math.radians(-28)
    goat.scale = (1.35, 1.35, 1.35)
    straw, dark = P['straw'], P['straw_dark']
    part('body', sphere(1, scale=(0.32, 0.16, 0.16), loc=(0, 0, 0.5)), straw, goat)
    for k in range(5):  # straw bands around the body
        part('band', torus(0.155, 0.014, seg=20, ring=6, rot=(0, math.pi / 2, 0), loc=(-0.24 + 0.12 * k, 0, 0.5)), dark, goat, outline=False)
    for i, x in enumerate((-0.22, 0.22)):
        for j, y in enumerate((-0.08, 0.08)):
            lift = 0.05 * max(0.0, math.sin(p + math.pi * (i + j)))  # stamping
            part('leg', cyl(0.04, 0.032, 0.4, seg=10, loc=(x, y, 0.22 + lift)), straw, goat)
    neck = empty('neck', (0.3, 0, 0.6), goat)
    neck.rotation_euler.y = 0.12 * math.sin(p)
    part('neck', cyl(0.075, 0.065, 0.3, seg=12, rot=(0, math.radians(-30), 0), loc=(0.04, 0, 0.08)), straw, neck)
    part('head', sphere(1, scale=(0.14, 0.09, 0.09), loc=(0.15, 0, 0.21)), straw, neck)
    part('beard', cyl(0.04, 0.0, 0.12, seg=8, rot=(math.pi, 0, 0), loc=(0.24, 0, 0.12)), dark, neck, smooth=False)
    for y in (-0.05, 0.05):
        part('eye', sphere(0.028, seg=10, rings=6, loc=(0.22, y * 1.3, 0.24)), P['spirit'], neck, outline=False, emission=True)
        for k in range(14):  # horns curling back
            a = k / 13 * math.pi * 1.1
            part('horn', sphere(0.036 - 0.0012 * k, seg=10, rings=6, loc=(0.13 - 0.1 * math.sin(a), y * 1.5, 0.27 + 0.1 * (1 - math.cos(a)))), dark, neck, outline=False)
    part('tail', sphere(0.05, loc=(-0.33, 0, 0.58)), straw, goat)
    for x in (-0.12, 0.12):
        part('ribbon', torus(0.165, 0.025, seg=24, ring=8, rot=(0, math.pi / 2, 0), loc=(x, 0, 0.5)), P['sail_red'], goat, outline=False)
    part('ribbon', torus(0.08, 0.022, seg=20, ring=8, rot=(0, math.radians(60), 0), loc=(0.33, 0, 0.66)), P['sail_red'], goat, outline=False)
    for k in range(7):  # snowflakes drifting down
        a = 2 * math.pi * k / 7
        z = 0.2 + 1.3 * ((k / 7 - t) % 1)
        part('flake', sphere(0.03, seg=8, rings=5, loc=(0.62 * math.cos(a), 0.3 * math.sin(a) - 0.2, z)), P['snow'], root, outline=False)
    return root


def build_varfrosten(t):
    """Vårfrosten (0.9, Vårblot): the spring frost that will not let go – an icy old man with a beard of snow and a
    crown of icicles, holding a frozen birch twig, on a rock where green shoots peek out of the snow."""
    root = empty('root')
    water_ring(root, 0.55)
    part('rock', sphere(1, scale=(0.42, 0.34, 0.16), loc=(0, 0, 0.02)), P['stone'], root)
    part('rocksnow', sphere(1, seg=16, rings=8, cut=('above', 0.0), scale=(0.3, 0.24, 0.1), loc=(0.05, 0.04, 0.1)), P['snow'], root, outline=False)
    for k in range(5):  # green shoots in the snow
        a = 2 * math.pi * k / 5 + 0.4
        part('shoot', cyl(0.02, 0.0, 0.1, seg=6, loc=(0.36 * math.cos(a), 0.26 * math.sin(a), 0.14)), P['leaf'], root, smooth=False)
    rig = build_viking('varfrosten')
    rig['root'].parent = root
    rig['root'].location.z = 0.14
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armL'].rotation_euler = (-0.9 + 0.05 * math.sin(p), 0.35, 0)
    rig['armR'].rotation_euler = (-0.4, -0.5, 0)
    for k in range(4):  # frost breath drifting from his mouth
        u = (k / 4 + t) % 1
        part('breath', sphere(0.05 + 0.06 * u, seg=10, rings=6, loc=(-0.1 - 0.4 * u, -0.45 - 0.2 * u, 1.0 + 0.1 * u)), P['mist'], root, outline=False)
    return root


def build_nacken(t):
    """Näcken (0.9, Midsommar): the Neck, sitting on a stone in the stream and playing his fiddle, with a crown of
    water lilies, lily pads drifting round him."""
    root = empty('root')
    water_ring(root, 0.6)
    part('rock', sphere(1, scale=(0.4, 0.32, 0.18), loc=(0, 0, 0.02)), P['granite'], root)
    part('rockmoss', sphere(1, seg=16, rings=8, cut=('above', 0.0), scale=(0.26, 0.2, 0.08), loc=(-0.08, 0.06, 0.13)), P['moss'], root, outline=False)
    p = 2 * math.pi * t
    for k in range(5):  # lily pads, with a flower on every other one
        a = 2 * math.pi * k / 5 + p / 6
        x, y = 0.5 * math.cos(a), 0.34 * math.sin(a) - 0.05
        part('pad', cyl(0.08, 0.08, 0.01, seg=14, loc=(x, y, 0.025)), P['pine'], root, outline=False)
        if k % 2 == 0:
            part('flower', sphere(0.04, seg=10, rings=6, loc=(x, y, 0.05)), P['white'], root, outline=False)
    rig = build_viking('nacken')
    rig['root'].parent = root
    rig['root'].location.z = 0.16
    pose_viking(rig, 'idle', t)
    # The fiddle under his chin (left arm up), the bow sweeping across it (right arm).
    rig['armL'].rotation_euler = (-1.9, 0.75, 0)
    rig['armR'].rotation_euler = (-1.25, -0.25 - 0.35 * math.sin(p), 0)
    rig['head'].rotation_euler.y = -0.18
    for k in range(3):  # music notes rising
        u = (k / 3 + t) % 1
        part('note', sphere(0.035, seg=8, rings=6, loc=(0.35 + 0.15 * u, -0.3, 1.0 + 0.5 * u)), P['ink'], root, outline=False)
        part('notestem', box(scale=(0.008, 0.008, 0.06), loc=(0.38 + 0.15 * u, -0.3, 1.06 + 0.5 * u)), P['ink'], root, smooth=False, outline=False)
    return root


def build_alvkungen(t):
    """Alvkungen (0.9, Alvablot): the Elf King in his silver cloak and crown of hoarfrost, holding a lantern on a
    staff, on a mossy stone in the mist with will-o'-wisps circling."""
    root = empty('root')
    water_ring(root, 0.55)
    part('rock', sphere(1, scale=(0.42, 0.34, 0.16), loc=(0, 0, 0.02)), P['granite_dark'], root)
    rig = build_viking('alvkungen')
    rig['root'].parent = root
    rig['root'].location.z = 0.14
    pose_viking(rig, 'idle', t)
    p = 2 * math.pi * t
    rig['armR'].rotation_euler = (-0.45 + 0.04 * math.sin(p), -0.3, 0)
    rig['armL'].rotation_euler = (-0.6, 0.5, 0)
    rig['lamp'].rotation_euler.x = 0.12 * math.sin(p)
    for k in range(6):  # mist around the stone
        a = 2 * math.pi * k / 6 + p / 3
        part('mistpuff', sphere(0.13 + 0.03 * (k % 2), seg=12, rings=8, scale=(1.4, 1, 0.5), loc=(0.48 * math.cos(a), 0.36 * math.sin(a), 0.1)),
             P['mist'], root, outline=False)
    for k in range(4):  # will-o'-wisps on both sides, bobbing and switching colour (never in front of his face)
        a = math.pi / 4 + math.pi / 2 * k + 0.3 * math.sin(p)
        c = (P['red'], P['blue'], P['yellow'])[(k + int(t * 4)) % 3]
        part('wisp', sphere(0.05, seg=10, rings=6, loc=(0.6 * math.cos(a), 0.3 * math.sin(a), 0.55 + 0.12 * math.sin(p + k))), c, root,
             outline=False, emission=True)
    return root


BOSS_BUILDERS = {'serpent': build_serpent, 'ulvhild': build_ulvhild, 'ymer': build_ymer, 'surt': build_surt, 'loke': build_loke, 'hel': build_hel,
                 'trym': build_trym, 'brokk': build_brokk,
                 'julbocken': build_julbocken, 'varfrosten': build_varfrosten, 'nacken': build_nacken, 'alvkungen': build_alvkungen}
# Camera target height and ortho scale per boss (the serpent and Surt's sword are tall).
BOSS_CAMERA = {'serpent': (0, 0.55, 2.0), 'ulvhild': (0, 0.72, 1.85), 'ymer': (0, 0.6, 1.9), 'surt': (0.15, 0.75, 2.5),
               'loke': (0, 0.74, 1.9), 'hel': (0, 0.78, 1.95), 'trym': (0, 0.85, 2.15), 'brokk': (0, 0.62, 1.9),
               'julbocken': (0, 0.7, 1.9), 'varfrosten': (0, 0.78, 1.95), 'nacken': (0, 0.74, 1.9), 'alvkungen': (0, 0.8, 2.0)}
BOSS_PORTRAIT = {'serpent': (0, 1.05, 0.75), 'ulvhild': (0, 1.2, 0.85), 'ymer': (0, 1.0, 0.95), 'surt': (0, 0.95, 0.95),
                 'loke': (0, 1.24, 0.95), 'hel': (0, 1.22, 0.95), 'trym': (0, 1.42, 1.05), 'brokk': (0, 1.05, 0.95),
                 'julbocken': (0.42, 1.1, 1.0), 'varfrosten': (0, 1.12, 1.0), 'nacken': (0, 1.08, 0.95), 'alvkungen': (0, 1.18, 1.0)}
BOSS_FRAME, BOSS_FRAMES = 240, 4


def render_boss(key, manifest):
    frames = []
    for f in range(BOSS_FRAMES):
        reset_scene()
        OUTLINE_W[0] = 0.014
        BOSS_BUILDERS[key](f / BOSS_FRAMES)
        x, z, ortho = BOSS_CAMERA[key]
        camera((x, 0, z), ortho, (BOSS_FRAME, BOSS_FRAME), elev=14)
        path = os.path.join(TMP, 'bosses', f'{key}_{f:02d}.png')
        render_to(path)
        frames.append(path)
    rel = f'assets/bosses/{key}.webp'
    pack(frames, BOSS_FRAME, BOSS_FRAME, BOSS_FRAMES, os.path.join(PUBLIC, rel))
    # Portrait: the head, nearly frontal.
    reset_scene()
    OUTLINE_W[0] = 0.012
    BOSS_BUILDERS[key](0)
    x, z, ortho = BOSS_PORTRAIT[key]
    camera((x, 0, z), ortho, (160, 160), elev=6)
    tmp = os.path.join(TMP, 'bosses', f'{key}_portrait.png')
    render_to(tmp)
    prel = f'assets/bosses/{key}-portrait.webp'
    pack([tmp], 160, 160, 1, os.path.join(PUBLIC, prel))
    manifest.setdefault('bosses', {})[key] = {
        'sheet': rel, 'portrait': prel, 'frameWidth': BOSS_FRAME, 'frameHeight': BOSS_FRAME,
        'anims': {'idle': {'start': 0, 'end': BOSS_FRAMES - 1, 'fps': 4}},
    }


# ---------------------------------------------------------------- longship (ui-settings.md §4)
# Longship looks: the default one plus three unlocked by stars in Skeppsvarvet (0.4).
SHIP_STYLES = {
    'ormen': {'sail': ('#D8342B', '#F4EAD8'), 'dragon': '#D9A441', 'shields': ('#D8342B', '#F4EAD8'), 'horn': '#F4E6C8'},
    'havsorn': {'sail': ('#2F6FA8', '#F4EAD8'), 'dragon': '#E8EEF2', 'shields': ('#2F6FA8', '#F4EAD8'), 'horn': '#F5C542'},
    'nordstjarnan': {'sail': ('#22365F', '#22365F'), 'dragon': '#A9B3BD', 'shields': ('#22365F', '#F5C542'), 'horn': '#F4E6C8',
                     'star': True},
    'ymer': {'sail': ('#2A1D17', '#F5C542'), 'dragon': '#B8322A', 'shields': ('#2A1D17', '#F5C542'), 'horn': '#F5C542'},
    'surt': {'sail': ('#F2642A', '#FFC23D'), 'dragon': '#2A2224', 'shields': ('#F2642A', '#2A2224'), 'horn': '#FFC23D'},
    'gyllene': {'sail': ('#F5C542', '#FFFFFF'), 'dragon': '#F5C542', 'shields': ('#F5C542', '#FFFFFF'), 'horn': '#FFFFFF',
                'star': True},
    # 0.7: Naglfar, the ship from Niflheim – mist grey and bone white with a half moon on the sail.
    'naglfar': {'sail': ('#6E7A86', '#8B96A1'), 'dragon': '#EDE6D3', 'shields': ('#3A4250', '#EDE6D3'), 'horn': '#9FE6FF',
                'moon': True},
    # 0.8: Jotunbjörn, the ship from Jotunheim – granite grey and snow white with a mountain on the sail.
    'jotun': {'sail': ('#9FB0C0', '#A9B9C8'), 'dragon': '#7C8894', 'shields': ('#56616C', '#F1F6FA'), 'horn': '#F1F6FA',
              'peaks': True},
    # 0.9: Skidbladner, the ship the dwarves forged – soot and ember with an anvil on the sail, a dragon of dark iron.
    'skidbladner': {'sail': ('#2F2A27', '#3B3536'), 'dragon': '#4A4F57', 'shields': ('#2F2A27', '#FF8A3D'), 'horn': '#FF8A3D',
                    'anvil': True},
}


def build_ship(style='ormen'):
    st = SHIP_STYLES[style]
    root = empty('root')
    part('hull', sphere(1, seg=40, rings=20, cut=('below', 0.0), scale=(1.25, 0.36, 0.32), loc=(0, 0, 0.27)), P['wood'], root)
    part('strake', sphere(1, seg=40, rings=20, cut=('below', 0.0), scale=(1.27, 0.37, 0.1), loc=(0, 0, 0.2)), P['wood_dark'], root)
    part('deck', cyl(1, 1, 0.04, seg=40, scale=(1.22, 0.34, 1), loc=(0, 0, 0.27)), P['wood_light'], root, smooth=False)
    # dragon prow (+x) and curled stern (-x)
    for k in range(7):
        u = k / 6
        part('neck', sphere(0.12 - 0.04 * u, loc=(1.1 + 0.4 * u, 0, 0.25 + 0.55 * u * u ** 0.2)), st['dragon'], root)
    part('dragonhead', sphere(1, scale=(0.17, 0.1, 0.11), loc=(1.56, 0, 0.86)), st['dragon'], root)
    part('snout', sphere(1, scale=(0.1, 0.07, 0.06), loc=(1.7, 0, 0.83)), st['dragon'], root)
    for sy in (-1, 1):
        part('dragoneye', sphere(0.025, seg=10, rings=6, loc=(1.6, sy * 0.09, 0.9)), P['black'], root, outline=False)
        part('dragonhorn', cyl(0.03, 0.004, 0.14, rot=(sy * 0.4, -0.9, 0), loc=(1.48, sy * 0.05, 0.98)), st['horn'], root)
    for k in range(7):
        u = k / 6
        ang = u * math.pi * 1.1
        part('tail', sphere(0.11 - 0.05 * u, loc=(-1.1 - 0.25 * math.sin(ang), 0, 0.25 + 0.25 * (1 - math.cos(ang)) + 0.15 * u)), st['dragon'], root)
    # mast, yard, striped sail
    part('mast', cyl(0.035, 0.03, 1.35, loc=(0, 0.02, 0.9)), P['wood_dark'], root)
    part('yard', cyl(0.025, 0.025, 1.1, rot=(0, math.pi / 2, 0), loc=(0, -0.02, 1.48)), P['wood_dark'], root)
    n = 6
    for i in range(n):
        x = -0.5 + (i + 0.5) / n
        bulge = -0.07 * math.cos(x * math.pi)
        part('sail', box(scale=(1.0 / n + 0.002, 0.025, 0.82), loc=(x, -0.05 + bulge, 1.05)),
             st['sail'][i % 2], root, smooth=False, outline=False)
    part('sailedge', box(scale=(1.02, 0.03, 0.03), loc=(0, -0.06, 0.64)), P['wood_dark'], root, smooth=False, outline=False)
    if st.get('star'):  # a gold compass star on the sail
        for sx, sz, a in ((0.05, 0.5, 0), (0.5, 0.05, 0), (0.035, 0.3, 45), (0.035, 0.3, -45)):
            part('star', box(scale=(sx, 0.012, sz), rot=(0, math.radians(a), 0), loc=(0, -0.145, 1.05)), P['gold'], root, smooth=False, outline=False)
        part('starcore', sphere(0.05, seg=12, rings=8, loc=(0, -0.15, 1.05)), P['gold'], root, outline=False)
    if st.get('moon'):  # a half moon: a bone-white disc with its dark half
        part('moon', cyl(0.24, 0.24, 0.012, seg=32, rot=(math.pi / 2, 0, 0), loc=(0, -0.145, 1.05)), P['bone'], root, outline=False)
        part('moondark', cyl(0.24, 0.24, 0.012, seg=32, scale=(0.5, 1, 1), rot=(math.pi / 2, 0, 0), loc=(0.12, -0.152, 1.05)),
             P['hel_dark'], root, outline=False)
    if st.get('peaks'):  # three snowy mountain peaks on the sail
        for x, h, w in ((-0.22, 0.42, 0.26), (0.08, 0.56, 0.32), (0.32, 0.36, 0.22)):
            part('peak', poly([(x - w / 2, -0.145, 0.68), (x + w / 2, -0.145, 0.68), (x, -0.145, 0.68 + h)], [(0, 1, 2)]),
                 P['granite_dark'], root, smooth=False, outline=False)
            part('peaksnow', poly([(x - w * 0.18, -0.15, 0.68 + h * 0.64), (x + w * 0.18, -0.15, 0.68 + h * 0.64), (x, -0.15, 0.68 + h)], [(0, 1, 2)]),
                 P['snow'], root, smooth=False, outline=False)
    if st.get('anvil'):  # an ember-orange anvil on the soot sail
        part('anvil', box(scale=(0.42, 0.012, 0.1), loc=(0, -0.145, 1.12)), P['ember'], root, smooth=False, outline=False, emission=True)
        part('anvilwaist', box(scale=(0.14, 0.012, 0.14), loc=(0, -0.145, 1.0)), P['ember'], root, smooth=False, outline=False, emission=True)
        part('anvilfoot', box(scale=(0.3, 0.012, 0.07), loc=(0, -0.145, 0.9)), P['ember'], root, smooth=False, outline=False, emission=True)
        part('anvilhorn', poly([(0.21, -0.145, 1.17), (0.21, -0.145, 1.07), (0.38, -0.145, 1.15)], [(0, 1, 2)]), P['ember'], root,
             smooth=False, outline=False, emission=True)
    # shields along the side facing the camera
    for i in range(7):
        x = -0.84 + i * 0.28
        part('shield', cyl(0.1, 0.1, 0.03, rot=(math.pi / 2, 0, 0), loc=(x, -0.335, 0.25)), st['shields'][i % 2], root)
        part('shieldrim', torus(0.1, 0.014, seg=24, ring=8, rot=(math.pi / 2, 0, 0), loc=(x, -0.35, 0.25)), P['gold'], root, outline=False)
        part('boss', sphere(0.028, seg=12, rings=8, loc=(x, -0.36, 0.25)), P['gold'], root, outline=False)
    return root


def build_boat(color):
    """A small colour ship (snäcka) with a sail in its team colour – extra seats for that colour."""
    team = P[color]
    root = empty('root')
    part('hull', sphere(1, seg=32, rings=16, cut=('below', 0.0), scale=(0.72, 0.3, 0.26), loc=(0, 0, 0.22)), P['wood'], root)
    part('strake', sphere(1, seg=32, rings=16, cut=('below', 0.0), scale=(0.74, 0.31, 0.08), loc=(0, 0, 0.17)), team, root)
    part('deck', cyl(1, 1, 0.03, seg=32, scale=(0.69, 0.28, 1), loc=(0, 0, 0.22)), P['wood_light'], root, smooth=False)
    for sx in (-1, 1):  # curled prow and stern
        for k in range(5):
            u = k / 4
            ang = u * math.pi * 0.9
            part('curl', sphere(0.075 - 0.025 * u, loc=(sx * (0.66 + 0.12 * math.sin(ang)), 0, 0.22 + 0.16 * (1 - math.cos(ang)) + 0.1 * u)), P['wood_dark'], root)
    part('mast', cyl(0.025, 0.022, 0.8, loc=(0, 0.02, 0.6)), P['wood_dark'], root)
    part('yard', cyl(0.018, 0.018, 0.62, rot=(0, math.pi / 2, 0), loc=(0, -0.02, 0.95)), P['wood_dark'], root)
    part('sail', box(scale=(0.58, 0.02, 0.46), loc=(0, -0.05, 0.71)), team, root, smooth=False)
    part('band', box(scale=(0.59, 0.025, 0.08), loc=(0, -0.055, 0.71)), P['sail_cream'], root, smooth=False, outline=False)
    for x in (-0.36, 0.0, 0.36):
        part('shield', cyl(0.075, 0.075, 0.025, rot=(math.pi / 2, 0, 0), loc=(x, -0.29, 0.2)), team, root)
        part('boss', sphere(0.022, seg=10, rings=6, loc=(x, -0.305, 0.2)), P['gold'], root, outline=False)
    return root


# ---------------------------------------------------------------- rendering + packing
def render_to(path):
    s = bpy.context.scene
    os.makedirs(os.path.dirname(path), exist_ok=True)
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def anchor(cam, world_point):
    s = bpy.context.scene
    v = world_to_camera_view(s, cam, Vector(world_point))
    return round(v.x, 4), round(1 - v.y, 4)


SHEET_QUALITY = 86  # lossy WebP keeps the download small (alpha included)


def save_image(img, path, quality=None):
    if path.endswith('.webp'):
        img.file_format = 'WEBP'
        img.filepath_raw = path
        img.save(quality=quality or SHEET_QUALITY)
    else:
        img.file_format = 'PNG'
        img.filepath_raw = path
        img.save()


def fade_png(path, factor):
    """Multiply a rendered PNG's alpha in place (used for the see-through ice block)."""
    img = bpy.data.images.load(path)
    px = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    px[:, 3] *= factor
    w, h = img.size
    bpy.data.images.remove(img)
    out = bpy.data.images.new('faded', w, h, alpha=True)
    out.pixels.foreach_set(px.ravel())
    save_image(out, path)
    bpy.data.images.remove(out)


def pack(paths, fw, fh, cols, out_path, quality=None):
    n = len(paths)
    cols = min(cols, n)
    rows = math.ceil(n / cols)
    W, H = cols * fw, rows * fh
    sheet = np.zeros((H, W, 4), dtype=np.float32)
    buf = np.empty(fw * fh * 4, dtype=np.float32)
    for i, p in enumerate(paths):
        img = bpy.data.images.load(p)
        img.pixels.foreach_get(buf)
        px = buf.reshape(fh, fw, 4)
        r, c = divmod(i, cols)
        sheet[H - (r + 1) * fh:H - r * fh, c * fw:(c + 1) * fw] = px
        bpy.data.images.remove(img)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out = bpy.data.images.new('sheet', W, H, alpha=True)
    out.pixels.foreach_set(sheet.ravel())
    save_image(out, out_path, quality)
    bpy.data.images.remove(out)
    return cols, rows



VIKING_ANIMS = [('idle', 12, 8), ('run', 10, 16), ('attack', 10, 18), ('carry', 10, 14), ('victory', 10, 12), ('fail', 10, 9)]
# Every rendered character: (file name, builder name, team colour or None). Harald (the jarl) comes in all three colours.
CHARACTERS = {
    'ragnar': ('ragnar', 'red'), 'bjorn': ('bjorn', 'blue'), 'freja': ('freja', 'yellow'),
    'harald-red': ('harald', 'red'), 'harald-blue': ('harald', 'blue'), 'harald-yellow': ('harald', 'yellow'),
    'ylva': ('ylva', None), 'sigrid': ('sigrid', None), 'valkyrie': ('valkyrie', None), 'draug': ('draug', None),
    'danny': ('danny', None), 'jotun': ('jotun', None),
    'dwarf-red': ('dwarf', 'red'), 'dwarf-blue': ('dwarf', 'blue'), 'dwarf-yellow': ('dwarf', 'yellow'),
}
EXTRA_ANIMS = {'sigrid': [('look', 10, 10)], 'valkyrie': [('fly', 8, 14)]}  # character-specific animations
VIKING_FRAME = 192  # shown at ~92 logical px = 184 px on the 2x canvas
VIKING_QUALITY = 78  # character sheets are the bulk of the download


def render_viking(key, manifest):
    who, color = CHARACTERS[key]
    reset_scene()
    OUTLINE_W[0] = 0.013
    rig = build_viking(who, color)
    rig['root'].rotation_euler.z = math.radians(20)
    cam = camera((0, 0, 0.62), 1.7, (VIKING_FRAME, VIKING_FRAME), elev=22)
    frames, anims, idx = [], {}, 0
    for name, count, fps in VIKING_ANIMS + EXTRA_ANIMS.get(who, []):
        for f in range(count):
            pose_viking(rig, name, f / count)
            path = os.path.join(TMP, key, f'{name}_{f:02d}.png')
            render_to(path)
            frames.append(path)
        anims[name] = {'start': idx, 'end': idx + count - 1, 'fps': fps}
        idx += count
    rel = f'assets/characters/{key}/{key}.webp'
    pack(frames, VIKING_FRAME, VIKING_FRAME, 8, os.path.join(PUBLIC, rel), quality=VIKING_QUALITY)
    ox, oy = anchor(cam, (0, 0, 0))
    # portrait: head and shoulders, nearly frontal
    pose_viking(rig, 'idle', 0)
    rig['root'].rotation_euler.z = math.radians(12)
    bpy.data.objects.remove(cam)
    camera((0, 0, 0.92), 1.2, (208, 208), elev=8)
    prel = f'assets/characters/{key}/portrait.webp'
    tmp = os.path.join(TMP, key, 'portrait.png')
    render_to(tmp)
    pack([tmp], 208, 208, 1, os.path.join(PUBLIC, prel))
    entry = {
        'name': key, 'sheet': rel, 'portrait': prel, 'frameWidth': VIKING_FRAME, 'frameHeight': VIKING_FRAME,
        'originX': ox, 'originY': oy, 'anims': anims,
    }
    if who == 'harald':
        manifest.setdefault('jarls', {})[color] = entry
    elif who == 'ylva':
        manifest['wild'] = entry
    elif who == 'sigrid':
        manifest['scout'] = entry
    elif who == 'valkyrie':
        manifest['valkyrie'] = entry
    elif who == 'draug':
        manifest['draug'] = entry
    elif who == 'danny':
        manifest['danny'] = entry
    elif who == 'jotun':
        manifest['giant'] = entry
    elif who == 'dwarf':
        manifest.setdefault('dwarves', {})[color] = entry
    else:
        manifest['vikings'][color] = entry


LOOT_FRAME = 160  # shown at ~81 logical px


def render_loot(manifest):
    frames, names = [], []
    builders = {
        'barrel': build_barrel, 'chest': build_chest, 'house': build_house,
        'house-open': lambda c: build_house(c, opened=True),
    }
    jobs = [(kind, build, color) for kind, build in builders.items() for color in ('red', 'blue', 'yellow')]
    jobs += [('stone', build_stone, None), ('hidden', build_hidden, None)]
    # 0.4 – Isriket: keys per colour, and overlays drawn on top of other loot (padlocks per key colour, ice).
    jobs += [('key', build_key, color) for color in ('red', 'blue', 'yellow')]
    jobs += [('padlock', build_padlock, color) for color in ('red', 'blue', 'yellow')]
    jobs += [('ice', build_ice, None)]
    # 0.5 – Muspelheim: powder kegs and cages per colour.
    jobs += [('keg', build_keg, color) for color in ('red', 'blue', 'yellow')]
    jobs += [('cage', build_cage, color) for color in ('red', 'blue', 'yellow')]
    # 0.6 – Asgård: the golden treasure and Valhalla's gate (an overlay per colour). New frames go last,
    # so every older frame keeps its index.
    jobs += [('gold', build_gold, None)]
    jobs += [('gate', build_gate, color) for color in ('red', 'blue', 'yellow')]
    # 0.7 – Niflheim: the will-o'-wisp per colour and the chain's shackle overlay.
    jobs += [('wisp', build_wisp, color) for color in ('red', 'blue', 'yellow')]
    jobs += [('shackle', build_shackle, None)]
    # 0.8 – Jotunheim: heavy treasure per colour and the avalanche's snow overlay.
    jobs += [('heavy', build_heavy, color) for color in ('red', 'blue', 'yellow')]
    jobs += [('snow', build_snow, None)]
    # 0.9 – Svartalfheim: the mine cart (in front of its loot), the cave-in's rubble and the timber props.
    jobs += [('cart', build_cart, None), ('rubble', build_rubble, None), ('props', build_props, None)]
    plaque = None
    for kind, build, color in jobs:
            reset_scene()
            OUTLINE_W[0] = 0.012
            root = build(color)
            root.rotation_euler.z = math.radians(-22)
            cam = camera((0, 0, 0.33), 1.0, (LOOT_FRAME, LOOT_FRAME), elev=28)
            name = f'{kind}-{color}' if color else kind
            path = os.path.join(TMP, 'loot', f'{name}.png')
            render_to(path)
            if kind == 'gate' and plaque is None:
                # Where the gate's plaque lands in the frame, so the game can write the count on it.
                bpy.context.view_layer.update()
                ob = next(o for o in bpy.data.objects if o.name.startswith('plaquein'))
                pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
                plaque = anchor(cam, sum(pts, Vector((0, 0, 0))) / len(pts))
            if kind in ('ice', 'snow'):
                fade_png(path, 0.68 if kind == 'ice' else 0.72)  # see-through, so the frozen loot shows inside
            frames.append(path)
            names.append(name)
    ox, oy = anchor(cam, (0, 0, 0))
    rel = 'assets/loot/loot.webp'
    pack(frames, LOOT_FRAME, LOOT_FRAME, 3, os.path.join(PUBLIC, rel))
    manifest['loot'] = {'sheet': rel, 'frameWidth': LOOT_FRAME, 'frameHeight': LOOT_FRAME, 'originX': ox, 'originY': oy,
                        'frames': {n: i for i, n in enumerate(names)}}
    if plaque:
        manifest['loot']['gatePlaque'] = list(plaque)


SHIP_W, SHIP_H, SHIP_FRAMES = 424, 272, 12


def render_ship(manifest):
    """The longship in every style. 'ormen' is the default ship (manifest['ship']); the others are
    the ships unlocked in Skeppsvarvet (manifest['shipVariants'])."""
    manifest['shipVariants'] = {}
    for style in SHIP_STYLES:
        reset_scene()
        OUTLINE_W[0] = 0.02
        root = build_ship(style)
        cam = camera((0.1, 0, 0.7), 3.6, (SHIP_W, SHIP_H), elev=18)
        frames = []
        for f in range(SHIP_FRAMES):
            p = 2 * math.pi * f / SHIP_FRAMES
            root.location.z = 0.02 * math.sin(p)
            root.rotation_euler = (0.025 * math.sin(p + 0.6), 0.035 * math.sin(p), 0)
            path = os.path.join(TMP, 'ship', f'{style}_{f:02d}.png')
            render_to(path)
            frames.append(path)
        rel = 'assets/ships/longship.webp' if style == 'ormen' else f'assets/ships/longship-{style}.webp'
        pack(frames, SHIP_W, SHIP_H, 4, os.path.join(PUBLIC, rel))
        ox, oy = anchor(cam, (0, 0, 0.22))
        info = {'sheet': rel, 'frameWidth': SHIP_W, 'frameHeight': SHIP_H, 'originX': ox, 'originY': oy,
                'anims': {'bob': {'start': 0, 'end': SHIP_FRAMES - 1, 'fps': 8}}}
        manifest['shipVariants'][style] = info
        if style == 'ormen':
            manifest['ship'] = info
        print(f'[viking-loot] rendered ship {style}')


# ---------------------------------------------------------------- cosmetics (0.6): sails and shield rows
# Each cosmetic is an overlay sheet with the same frames and camera as the longship: only the sail
# (or the shields) is visible, everything else on the ship is a holdout so it hides what is behind it.
# The overlay fits every ship style, since all longships share the same sail and shields.
# Kusten, Fjordarna, Isriket, Muspelheim, Asgård, Niflheim, Jotunheim
HERO_SAIL_COLORS = ['#2F6FA8', '#3E7D6A', '#6FA9CF', '#9A2B1E', '#5B3E8C', '#55606B', '#7C838C', '#3A2E2A']


def _hero_crown(u, v, bg):
    """Hjältemod's sail: a golden crown with three gems and a gold border, on the world's colour."""
    x, y = u - 0.5, (v - 0.5) * 0.82
    if abs(x) > 0.44 or abs(y) > 0.35:
        return P['gold']
    if abs(x) > 0.42 or abs(y) > 0.33:
        return P['gold_dark']
    for gx in (-0.11, 0.0, 0.11):  # the gems on the band
        if math.hypot(x - gx, y + 0.1) < 0.035:
            return ('#E5484D', '#458FC4', '#E5484D')[round(gx / 0.11) + 1]
    if abs(x) < 0.22 and -0.15 < y < -0.05:
        return P['gold_dark'] if y < -0.135 else P['gold']
    for px, top in ((-0.19, 0.12), (0.0, 0.17), (0.19, 0.12)):  # the three points, each with a ball on top
        if -0.05 <= y < top - abs(x - px) * 2.6 and abs(x) < 0.22:
            return P['gold']
        if math.hypot(x - px, y - top - 0.02) < 0.03:
            return P['gold']
    return bg


SAILS = {
    # id: pattern(u, v) → hex colour; u 0..1 left→right, v 0..1 bottom→top
    'rutor': lambda u, v: P['sail_red'] if (int(u * 4) + int(v * 4)) % 2 else P['sail_cream'],
    'korset': lambda u, v: P['gold'] if (0.3 <= u <= 0.44 or 0.42 <= v <= 0.58) else '#2F6FA8',
    'fjord': lambda u, v: ('#3E7D6A', P['sail_cream'], '#2F6FA8', P['sail_cream'], '#3E7D6A')[min(4, int(v * 5))],
    'frost': lambda u, v: (lambda d: P['ice_dark'] if 0.62 <= d <= 1 else (P['ice'] if d < 0.62 else P['snow']))(
        abs(u - 0.5) / 0.36 + abs(v - 0.5) / 0.42),
    'glod': lambda u, v: P['lava'] if ((v + abs(u - 0.5) * 0.9) * 2.5 + 0.2) % 1 < 0.4 else P['soot'],
    'regnbage': lambda u, v: RAINBOW[5 - min(5, int(v * 6))],
    'sol': lambda u, v: (lambda r: P['gold'] if r < 0.24 else (P['sail_red'] if r < 0.31 else P['sail_cream']))(
        math.hypot(u - 0.5, (v - 0.5) * 0.82)),
    # 0.6 fas 5 – the events and the weekly challenge
    'midvinter': lambda u, v: _snowflake(u, v),
    'var': lambda u, v: _flower(u, v),
    'midsommar': lambda u, v: _wreath(u, v),
    'alva': lambda u, v: _lanterns(u, v),
    'vagor': lambda u, v: P['white'] if (((v - 0.5) * 0.82 + 0.035 * math.sin((u - 0.5) * 6 * math.pi)) * 5.5) % 1 < 0.24 else '#2F6FA8',
    'sparre': lambda u, v: P['sail_red'] if (((u - 0.5) + (v - 0.5) * 0.82) * 4.5) % 1 < 0.5 else P['gold'],
    # 0.7 – Skattkistan
    'runor': lambda u, v: _runes(u, v),
    'nattsol': lambda u, v: _midnight_sun(u, v),
    # 0.8 – Hjältemod: every crown of a world gives a golden crown on the world's own colour
    **{f'hjalte-{w}': (lambda bg: lambda u, v: _hero_crown(u, v, bg))(bg) for w, bg in enumerate(HERO_SAIL_COLORS)},
}


def _xy(u, v):
    """Sail coordinates in world units from the centre (the sail is 1.0 wide and 0.82 tall)."""
    return u - 0.5, (v - 0.5) * 0.82


def _seg_dist(x, y, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - ax - t * dx, y - ay - t * dy)


# Rune shapes as strokes in a 0..1 cell (x right, y up): ᚱ, ᛉ, ᛏ, ᚠ.
RUNES = [
    [(0.3, 0.05, 0.3, 0.95), (0.3, 0.95, 0.72, 0.75), (0.72, 0.75, 0.3, 0.55), (0.3, 0.55, 0.72, 0.05)],
    [(0.5, 0.05, 0.5, 0.95), (0.5, 0.55, 0.2, 0.9), (0.5, 0.55, 0.8, 0.9)],
    [(0.5, 0.05, 0.5, 0.95), (0.5, 0.95, 0.2, 0.68), (0.5, 0.95, 0.8, 0.68)],
    [(0.3, 0.05, 0.3, 0.95), (0.3, 0.9, 0.75, 0.68), (0.3, 0.62, 0.75, 0.4)],
]


def _runes(u, v):
    """Skattkistan's rune sail: a band of golden runes across dark red, gold edges top and bottom."""
    if v < 0.07 or v > 0.93:
        return P['gold']
    if not 0.3 <= v <= 0.7:
        return '#6E1E16'
    k = min(3, int(u * 4))
    cx, cy = u * 4 - k, (v - 0.3) / 0.4
    if any(_seg_dist(cx, cy, *seg) < 0.075 for seg in RUNES[k]):
        return P['gold']
    return '#8A2A1E'


def _midnight_sun(u, v):
    """The midnight sun sitting on a night-blue sea, with a gold path on the water and a few stars."""
    x, y = u - 0.5, v - 0.32
    if v < 0.32:  # the sea, with the sun's path
        return P['gold'] if abs(x) < 0.05 + 0.1 * (0.32 - v) and int(v * 30) % 2 == 0 else '#1B2A4E'
    r = math.hypot(x, y * 0.82)
    if r < 0.18:
        return '#F2A33A' if r > 0.15 else P['gold']
    for sx, sy in ((0.15, 0.85), (0.8, 0.78), (0.65, 0.92), (0.3, 0.7)):
        if math.hypot(u - sx, (v - sy) * 0.82) < 0.018:
            return P['white']
    return '#22365F'


def _snowflake(u, v):
    x, y = _xy(u, v)
    d = 9.0
    for k in range(3):  # three bars through the centre, with small branches near each end
        a = math.pi / 2 + k * math.pi / 3
        ex, ey = 0.3 * math.cos(a), 0.3 * math.sin(a)
        d = min(d, _seg_dist(x, y, -ex, -ey, ex, ey))
        for sgn in (1, -1):
            bx, by = sgn * ex * 0.62, sgn * ey * 0.62
            for turn in (0.6, -0.6):
                b = a + (0 if sgn > 0 else math.pi) + turn
                d = min(d, _seg_dist(x, y, bx, by, bx + 0.09 * math.cos(b), by + 0.09 * math.sin(b)))
    return P['white'] if d < 0.022 else '#22365F'


def _flower(u, v):
    x, y = _xy(u, v)
    if math.hypot(x, y) < 0.075:
        return P['gold']
    for k in range(6):
        a = k * math.pi / 3
        if math.hypot(x - 0.16 * math.cos(a), y - 0.16 * math.sin(a)) < 0.095:
            return P['white']
    return '#8CC084'


def _wreath(u, v):
    x, y = _xy(u, v)
    r = math.hypot(x, y)
    for k, col in enumerate(('#E5484D', P['gold'], '#458FC4', '#F49AC1') * 2):
        a = k * math.pi / 4 + math.pi / 8
        if math.hypot(x - 0.255 * math.cos(a), y - 0.255 * math.sin(a)) < 0.05:
            return col
    return '#3C9445' if 0.22 < r < 0.29 else P['sail_cream']


def _lanterns(u, v):
    x, y = _xy(u, v)
    for cx in (-0.3, 0.0, 0.3):
        for cy in (-0.22, 0.0, 0.22):
            d = math.hypot(x - cx, y - cy)
            big = 0.07 if (cx, cy) == (0.0, 0.0) else 0.045
            if d < big:
                return P['lava_hot']
            if d < big + 0.025:
                return '#7A4FA0'
    return '#2E2440'

SHIELDS = {
    # id: design(i, angle, radius) → hex colour for shield number i (0..6), a point at angle (rad) and radius (0..1)
    'havet': lambda i, a, r: ('#2F6FA8', P['white'])[i % 2],
    'lag': lambda i, a, r: (P['red'], P['blue'], P['yellow'])[i % 3],
    'delad': lambda i, a, r: (P['sail_red'], P['sail_cream'])[(math.cos(a) > 0) ^ (i % 2)],
    'krut': lambda i, a, r: P['lava'] if int((a % (2 * math.pi)) / (math.pi / 3)) % 2 else P['soot'],
    'drake': lambda i, a, r: ('#3E8E5A', P['gold'])[(int((a % (2 * math.pi)) / (math.pi / 2)) + i) % 2],
    'guld': lambda i, a, r: P['gold_dark'] if 0.45 < r < 0.7 else P['gold'],
    # 0.7 – Skattkistan
    'runor': lambda i, a, r: P['gold'] if 0.5 < r < 0.68 and int((a % (2 * math.pi)) / (math.pi / 6)) % 2 else ('#6E1E16' if r < 0.5 or r >= 0.68 else '#8A2A1E'),
    'ek': lambda i, a, r: ('#8C624A', '#B9875A')[(int(r * 6 + 0.4 * math.sin(a * 3 + i)) + i) % 2],
}


def multi_part(name, faces, colors, parent=None, outline=False, share=False):
    """One object from (verts, material index) quads/tris; colors lists the materials in index order.
    share=True welds equal corners, so a closed shape gets consistent normals (needed for the outline)."""
    bm = bmesh.new()
    seen = {}

    def vert(v):
        if not share:
            return bm.verts.new(v)
        k = tuple(round(c, 6) for c in v)
        if k not in seen:
            seen[k] = bm.verts.new(v)
        return seen[k]
    for vs, mi in faces:
        f = bm.faces.new([vert(v) for v in vs])
        f.material_index = mi
        f.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for c in colors:
        me.materials.append(mat(c))
    if outline and OUTLINE_W[0] > 0:
        me.materials.append(mat(P['ink'], outline=True))
        so = ob.modifiers.new('Outline', 'SOLIDIFY')
        so.thickness = OUTLINE_W[0]
        so.offset = 1.0
        so.use_flip_normals = True
        so.use_rim = False
        so.material_offset = len(colors)
    if parent:
        ob.parent = parent
    return ob


def _cube(c, h):
    """The six faces of an axis-aligned box: centre c, half sizes h."""
    (x, y, z), (a, b, d) = c, h
    v = [(x + sx * a, y + sy * b, z + sz * d) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    return [(v[0], v[1], v[3], v[2]), (v[4], v[6], v[7], v[5]), (v[0], v[4], v[5], v[1]),
            (v[2], v[3], v[7], v[6]), (v[0], v[2], v[6], v[4]), (v[1], v[5], v[7], v[3])]


def build_sail_overlay(pattern, root):
    """The longship's sail (six bulging strips, as in build_ship) cut into small cells coloured by pattern."""
    n, sub, rows = 6, 10, 48
    w, top, h = 1.0, 1.46, 0.82
    colors, faces = [], []
    for i in range(n):
        x0 = -0.5 + i / n
        bulge = -0.07 * math.cos((x0 + 0.5 / n) * math.pi)
        y = -0.05 + bulge
        for k in range(sub):
            cx = x0 + (k + 0.5) / (n * sub)
            for j in range(rows):
                cz = top - h + (j + 0.5) * h / rows
                col = pattern((cx + 0.5) / w, (cz - (top - h)) / h)
                if col not in colors:
                    colors.append(col)
                hx = 0.5 / (n * sub) + (0.001 if k in (0, sub - 1) else 0.0005)
                for f in _cube((cx, y, cz), (hx, 0.0125, h / rows / 2 + 0.0005)):
                    faces.append((f, colors.index(col)))
    return multi_part('sail', faces, colors, root)


def build_shield_overlay(design, root):
    """The seven shields along the side, each a disc of coloured sectors (rim and boss as on the ship)."""
    seg, rings = 32, 6
    dy = -0.03  # a little in front of the hull, which cuts the ship's own middle shields
    for i in range(7):
        x = -0.84 + i * 0.28
        colors, faces = [], []
        for k in range(seg):
            a0, a1 = 2 * math.pi * k / seg, 2 * math.pi * (k + 1) / seg
            for j in range(rings):
                r0, r1 = 0.1 * j / rings, 0.1 * (j + 1) / rings
                col = design(i, (a0 + a1) / 2, (j + 0.5) / rings)
                if col not in colors:
                    colors.append(col)
                pt = lambda r, a, y: (x + r * math.cos(a), y, 0.25 + r * math.sin(a)) if r else (x, y, 0.25)
                front = [pt(r0, a0, -0.35 + dy), pt(r1, a0, -0.35 + dy), pt(r1, a1, -0.35 + dy), pt(r0, a1, -0.35 + dy)]
                back = [pt(r0, a1, -0.32 + dy), pt(r1, a1, -0.32 + dy), pt(r1, a0, -0.32 + dy), pt(r0, a0, -0.32 + dy)]
                if j == 0:  # the centre: triangles
                    front, back = front[:3], back[1:]
                faces += [(front, colors.index(col)), (back, colors.index(col))]
                if j == rings - 1:
                    faces.append(([pt(r1, a0, -0.35 + dy), pt(r1, a0, -0.32 + dy), pt(r1, a1, -0.32 + dy), pt(r1, a1, -0.35 + dy)], colors.index(col)))
        multi_part('shield', faces, colors, root, outline=True, share=True)
        part('shieldrim', torus(0.1, 0.014, seg=24, ring=8, rot=(math.pi / 2, 0, 0), loc=(x, -0.35 + dy, 0.25)), P['gold'], root, outline=False)
        part('boss', sphere(0.028, seg=12, rings=8, loc=(x, -0.36 + dy, 0.25)), P['gold'], root, outline=False)


def render_cosmetics(manifest, only=None):
    """Every sail and shield row as an overlay sheet (manifest['cosmetics'])."""
    cos = manifest.setdefault('cosmetics', {})
    jobs = [('sail', k, v) for k, v in SAILS.items()] + [('shields', k, v) for k, v in SHIELDS.items()]
    for slot, key, fn in jobs:
        if only and key not in only:
            continue
        reset_scene()
        OUTLINE_W[0] = 0.02
        root = build_ship('ormen')
        hide = {'sail', 'shield', 'shieldrim', 'boss'} if slot == 'sail' else {'shield', 'shieldrim', 'boss'}
        for ob in list(bpy.data.objects):
            if ob.type == 'MESH' and ob.name.split('.')[0] in hide:
                bpy.data.objects.remove(ob)
        holdouts = [ob for ob in bpy.data.objects if ob.type == 'MESH']
        if slot == 'sail':
            build_sail_overlay(fn, root)
        else:
            build_shield_overlay(fn, root)
        for ob in holdouts:
            ob.is_holdout = True
        cam = camera((0.1, 0, 0.7), 3.6, (SHIP_W, SHIP_H), elev=18)
        frames = []
        for f in range(SHIP_FRAMES):
            p = 2 * math.pi * f / SHIP_FRAMES
            root.location.z = 0.02 * math.sin(p)
            root.rotation_euler = (0.025 * math.sin(p + 0.6), 0.035 * math.sin(p), 0)
            path = os.path.join(TMP, 'cosmetics', f'{slot}-{key}_{f:02d}.png')
            render_to(path)
            frames.append(path)
        rel = f'assets/ships/{slot}-{key}.webp'
        pack(frames, SHIP_W, SHIP_H, 4, os.path.join(PUBLIC, rel))
        cos.setdefault(slot, {})[key] = rel
        print(f'[viking-loot] rendered {slot} {key}')


# ---------------------------------------------------------------- event decorations (0.6 fas 5)
# One still image per event, set on a corner of the island during the event's raids.
def build_julbock(_=None):
    """The straw Yule goat with red ribbons."""
    straw, dark = '#E2B54A', '#B8862E'
    root = empty('root')
    part('body', sphere(1, scale=(0.32, 0.15, 0.15), loc=(0, 0, 0.5)), straw, root)
    for x in (-0.22, 0.22):
        for y in (-0.08, 0.08):
            part('leg', cyl(0.035, 0.03, 0.4, seg=10, loc=(x, y, 0.22)), straw, root)
    part('neck', cyl(0.07, 0.06, 0.3, seg=12, rot=(0, math.radians(-30), 0), loc=(0.32, 0, 0.66)), straw, root)
    part('head', sphere(1, scale=(0.13, 0.08, 0.08), loc=(0.44, 0, 0.8)), straw, root)
    for y in (-0.05, 0.05):
        for k in range(14):  # horns curling back (overlapping beads make one smooth horn)
            a = k / 13 * math.pi * 1.1
            part('horn', sphere(0.034 - 0.0012 * k, seg=10, rings=6, loc=(0.42 - 0.1 * math.sin(a), y * 1.4, 0.86 + 0.1 * (1 - math.cos(a)))), dark, root, outline=False)
    part('tail', sphere(0.05, loc=(-0.33, 0, 0.58)), straw, root)
    for x in (-0.12, 0.12):  # red ribbons round the body
        part('ribbon', torus(0.15, 0.025, seg=24, ring=8, rot=(0, math.pi / 2, 0), loc=(x, 0, 0.5)), P['sail_red'], root, outline=False)
    part('ribbon', torus(0.07, 0.022, seg=20, ring=8, rot=(0, math.radians(60), 0), loc=(0.35, 0, 0.7)), P['sail_red'], root, outline=False)
    return root


def build_bjorkris(_=None):
    """Birch twigs in a pot with bright feathers (Vårblot)."""
    root = empty('root')
    part('pot', cyl(0.16, 0.12, 0.26, seg=20, loc=(0, 0, 0.13)), '#B8622E', root)
    part('potrim', torus(0.16, 0.025, seg=24, ring=8, loc=(0, 0, 0.26)), shade('#B8622E', -0.2), root, outline=False)
    cols = ('#E5484D', P['gold'], '#458FC4', '#F49AC1', '#5BBF5A', '#F28C38')
    for k in range(7):
        a = k / 7 * 2 * math.pi
        lean = 0.2 + 0.12 * (k % 2)
        tip = (math.cos(a) * lean, math.sin(a) * lean * 0.6, 1.0 + 0.08 * (k % 3))
        mid = (tip[0] / 2, tip[1] / 2, (0.26 + tip[2]) / 2)
        ln = math.dist((0, 0, 0.26), tip)
        tilt = math.atan2(math.hypot(tip[0], tip[1]), tip[2] - 0.26)
        twig = part('twig', cyl(0.014, 0.008, ln, seg=8), '#5B3A20', root, outline=False)
        twig.location = mid
        twig.rotation_euler = (0, tilt, a)
        part('feather', sphere(1, scale=(0.05, 0.03, 0.08), loc=tip), cols[k % len(cols)], root)
    return root


def build_majstang(_=None):
    """The midsummer pole: green-clad, a cross bar with two wreaths and ribbons."""
    green = '#3C9445'
    root = empty('root')
    part('pole', cyl(0.035, 0.03, 1.25, seg=12, loc=(0, 0, 0.62)), green, root)
    part('bar', cyl(0.03, 0.03, 0.62, seg=12, rot=(0, math.pi / 2, 0), loc=(0, 0, 1.0)), green, root)
    for x in (-0.27, 0.27):
        part('wreath', torus(0.12, 0.035, seg=28, ring=8, rot=(math.pi / 2, 0, 0), loc=(x, 0, 0.84)), green, root)
        for k in range(6):
            a = k * math.pi / 3
            part('flower', sphere(0.028, seg=8, rings=6, loc=(x + 0.12 * math.cos(a), -0.035, 0.84 + 0.12 * math.sin(a))),
                 ('#E5484D', P['gold'], '#F49AC1')[k % 3], root, outline=False)
    for z in (0.2, 0.42, 0.64):  # flowers along the pole
        part('flower', sphere(0.03, seg=8, rings=6, loc=(0, -0.035, z)), ('#E5484D', P['gold'], '#458FC4')[int(z * 10) % 3], root, outline=False)
    part('top', sphere(0.05, loc=(0, 0, 1.27)), green, root)
    for x, col in ((-0.05, '#458FC4'), (0.05, P['gold'])):  # ribbons from the top
        part('band', box(scale=(0.03, 0.01, 0.45), rot=(0, math.radians(8 if x > 0 else -8), 0), loc=(x * 2, -0.02, 1.0)), col, root, smooth=False, outline=False)
    part('base', cyl(0.1, 0.12, 0.05, seg=16, loc=(0, 0, 0.02)), '#5B3A20', root)
    return root


def build_lyktor(_=None):
    """Two lantern posts for Alvablot, the lanterns glowing."""
    root = empty('root')
    for x, h in ((-0.2, 0.95), (0.22, 0.75)):
        part('post', cyl(0.03, 0.03, h, seg=10, loc=(x, 0, h / 2)), P['wood_dark'], root)
        part('arm', cyl(0.018, 0.018, 0.16, seg=8, rot=(0, math.pi / 2, 0), loc=(x + 0.08, 0, h - 0.03)), P['wood_dark'], root, outline=False)
        lx, lz = x + 0.15, h - 0.17
        part('lamp', box(scale=(0.11, 0.11, 0.15), loc=(lx, 0, lz)), '#3B2A20', root, smooth=False)
        part('glow', box(scale=(0.09, 0.115, 0.12), loc=(lx, 0, lz)), P['lava_hot'], root, smooth=False, outline=False, emission=True)
        part('cap', cyl(0.085, 0.0, 0.08, seg=4, rot=(0, 0, math.pi / 4), loc=(lx, 0, lz + 0.11)), '#3B2A20', root, smooth=False)
        part('foot', cyl(0.07, 0.08, 0.04, seg=12, loc=(x, 0, 0.02)), P['stone'], root)
    return root


DECOR = {'julbock': build_julbock, 'bjorkris': build_bjorkris, 'majstang': build_majstang, 'lyktor': build_lyktor}
DECOR_FRAME = 160


def render_decor(manifest):
    out = manifest.setdefault('decor', {})
    for key, build in DECOR.items():
        reset_scene()
        OUTLINE_W[0] = 0.012
        root = build()
        root.rotation_euler.z = math.radians(-22)
        camera((0, 0, 0.62), 1.45, (DECOR_FRAME, DECOR_FRAME), elev=22)
        path = os.path.join(TMP, 'decor', f'{key}.png')
        render_to(path)
        rel = f'assets/decor/{key}.webp'
        pack([path], DECOR_FRAME, DECOR_FRAME, 1, os.path.join(PUBLIC, rel))
        out[key] = rel
        print(f'[viking-loot] rendered decor {key}')


BOAT_W, BOAT_H = 200, 176


def render_boats(manifest):
    """One small colour ship per team colour, packed side by side."""
    frames = []
    for color in ('red', 'blue', 'yellow'):
        reset_scene()
        OUTLINE_W[0] = 0.016
        build_boat(color)
        cam = camera((0, 0, 0.5), 1.9, (BOAT_W, BOAT_H), elev=18)
        path = os.path.join(TMP, 'boats', f'boat-{color}.png')
        render_to(path)
        frames.append(path)
    rel = 'assets/ships/boats.webp'
    pack(frames, BOAT_W, BOAT_H, 3, os.path.join(PUBLIC, rel))
    ox, oy = anchor(cam, (0, 0, 0.2))
    manifest['boats'] = {'sheet': rel, 'frameWidth': BOAT_W, 'frameHeight': BOAT_H, 'originX': ox, 'originY': oy,
                         'frames': {'red': 0, 'blue': 1, 'yellow': 2}}


# ---------------------------------------------------------------- island (background)
# The island is laid out in the game's logical 360x640 coordinates: the image covers
# x 0..360, y ISLAND_TOP..ISLAND_TOP+ISLAND_H and is drawn at 2x for the zoomed camera.
ISLAND_TOP, ISLAND_H, ISLAND_ELEV, PX = 36, 372, 50.0, 0.01
ISLAND_CY = ISLAND_TOP + ISLAND_H / 2


def L(lx, ly, z=0.0):
    """Game (logical) coordinates on the ground → world, so the render lines up with the loot layout."""
    return Vector(((lx - 180) * PX, (ISLAND_CY - ly) * PX / math.sin(math.radians(ISLAND_ELEV)), z))


def rrect(x, y, w, h, r, seg=8):
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def slab(top, bottom, z_top, z_bottom):
    """A prism between two outlines (same point count) given in logical coordinates."""
    def b(bm):
        t = [bm.verts.new(L(x, y, z_top)) for x, y in top]
        u = [bm.verts.new(L(x, y, z_bottom)) for x, y in bottom]
        n = len(t)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((u[i], u[j], t[j], t[i]))
        bm.faces.new(t)
        bm.faces.new(list(reversed(u)))
    return b


def ground_disc(lx, ly, w, h, z, thick=0.01, seg=20):
    """A flat ellipse lying on the ground, w x h in logical px as seen in the game."""
    def b(bm):
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=0.5, radius2=0.42, depth=thick)
        sy = h * PX / math.sin(math.radians(ISLAND_ELEV))
        bmesh.ops.transform(bm, matrix=M(loc=L(lx, ly, z + thick / 2), scale=(w * PX, sy, 1)), verts=bm.verts[:])
    return b


def build_spire(lx, ly, s):
    """Muspelheim: a basalt spire with glowing cracks instead of a tree."""
    root = empty('spire', L(lx, ly))
    part('spire', cyl(0.13 * s, 0.03 * s, 0.62 * s, seg=7, loc=(0, 0, 0.31 * s)), P['basalt'], root, smooth=False)
    part('spire2', cyl(0.08 * s, 0.02 * s, 0.38 * s, seg=6, loc=(0.12 * s, 0.03 * s, 0.19 * s)), P['ash'], root, smooth=False)
    part('crack', box(scale=(0.02 * s, 0.01, 0.3 * s), rot=(0, 0.2, 0), loc=(0.01, -0.1 * s, 0.25 * s)), P['lava'], root,
         smooth=False, outline=False, emission=True)
    return root


def build_pillar(lx, ly, s):
    """Asgård: a white marble pillar with a gold band instead of a tree."""
    root = empty('pillar', L(lx, ly))
    part('base', box(scale=(0.2 * s, 0.2 * s, 0.06 * s), loc=(0, 0, 0.03 * s)), P['marble_shade'], root, smooth=False, bevel=0.01)
    part('shaft', cyl(0.075 * s, 0.065 * s, 0.7 * s, seg=12, loc=(0, 0, 0.41 * s)), P['marble'], root, smooth=False)
    part('band', cyl(0.08 * s, 0.08 * s, 0.04 * s, seg=12, loc=(0, 0, 0.62 * s)), P['gold'], root)
    part('capital', box(scale=(0.22 * s, 0.22 * s, 0.06 * s), loc=(0, 0, 0.78 * s)), P['marble_shade'], root, smooth=False, bevel=0.01)
    return root


def build_bifrost(a, b, height):
    """The rainbow bridge Bifrost: six coloured bands arching from logical point a to b."""
    root = empty('bifrost')
    pa, pb = L(*a), L(*b)
    for band, col in enumerate(RAINBOW):
        lift = 0.07 * (len(RAINBOW) - 1 - band)
        for i in range(41):
            u = i / 40
            pos = pa.lerp(pb, u)
            pos.z = 0.03 + (height + lift) * math.sin(math.pi * u)
            part('arc', sphere(0.05, seg=10, rings=6, loc=tuple(pos)), col, root, outline=False, emission=band in (2, 3))
    return root


def build_deadtree(lx, ly, s):
    """Niflheim: a bare dead tree with crooked branches instead of a green one."""
    root = empty('deadtree', L(lx, ly))
    part('trunk', cyl(0.07 * s, 0.035 * s, 0.7 * s, seg=8, rot=(0.08, 0.05, 0), loc=(0, 0, 0.35 * s)), P['deadwood'], root, smooth=False)
    for k, (a, z, ln) in enumerate(((0.9, 0.36, 0.26), (-1.0, 0.44, 0.22), (0.7, 0.52, 0.18), (-0.6, 0.27, 0.16))):
        part('branch', cyl(0.022 * s, 0.006 * s, ln * s, seg=6, rot=(0.2 * (k % 2), a, k * 1.3),
                           loc=(0.08 * s * math.copysign(1, a), 0, z * s + 0.05 * s)), P['deadwood'], root, smooth=False)
    return root


def build_gravestone(lx, ly, s):
    """Niflheim: a leaning rune stone, frosted on top."""
    root = empty('gravestone', L(lx, ly))
    root.rotation_euler = (0.12, -0.1, 0.3)
    part('stone', box(scale=(0.16 * s, 0.06 * s, 0.26 * s), loc=(0, 0, 0.12 * s)), '#7F8A92', root, smooth=False, bevel=0.02)
    part('top', sphere(0.08 * s, seg=12, rings=8, scale=(1, 0.4, 0.6), loc=(0, 0, 0.25 * s)), '#7F8A92', root)
    part('rime', sphere(0.075 * s, seg=12, rings=8, cut=('above', 0.0), scale=(1.05, 0.45, 0.5), loc=(0, 0, 0.27 * s)), P['mist'], root, outline=False)
    part('rune', box(scale=(0.02 * s, 0.01, 0.12 * s), loc=(0, -0.035 * s, 0.13 * s)), P['spirit'], root, smooth=False, outline=False, emission=True)
    return root


def build_tree(lx, ly, s, snow=False):
    root = empty('tree', L(lx, ly))
    part('trunk', cyl(0.04 * s, 0.035 * s, 0.24 * s, seg=10, loc=(0, 0, 0.12 * s)), P['wood_dark'], root)
    greens = ('#2C6B4A', '#357A55', '#428A61') if snow else ('#2F7D3A', '#3C9445', '#4FAE52')
    for i, col in enumerate(greens):
        r = (0.21 - i * 0.05) * s
        z = (0.36 + i * 0.22) * s
        part('crown', cyl(r, 0.0, 0.42 * s, seg=14, loc=(0, 0, z)), col, root, smooth=False)
        if snow:  # a snow cap on every tier
            part('snowcap', cyl(r * 0.62, 0.0, 0.26 * s, seg=14, loc=(0, 0, z + 0.09 * s)), P['snow'], root, smooth=False, outline=False)
    return root


def build_rock(lx, ly, s, snow=False):
    root = empty('rock', L(lx, ly))
    part('rock', sphere(0.2 * s, seg=9, rings=6, cut=('above', -0.02), scale=(1.15, 0.9, 0.62)), '#8E9196', root, smooth=False)
    part('rock2', sphere(0.11 * s, seg=8, rings=5, cut=('above', -0.01), loc=(0.19 * s, -0.08 * s, 0), scale=(1, 0.9, 0.7)),
         '#A7A9AD', root, smooth=False)
    if snow:
        part('rocksnow', sphere(0.16 * s, seg=9, rings=6, cut=('above', 0.0), scale=(1.15, 0.9, 0.35), loc=(0, 0, 0.06 * s)), P['snow'], root, outline=False)
    return root


def build_pine(lx, ly, s):
    """Jotunheim: a tall dark pine with snow on its branches."""
    root = empty('pine', L(lx, ly))
    part('trunk', cyl(0.035 * s, 0.03 * s, 0.2 * s, seg=8, loc=(0, 0, 0.1 * s)), P['wood_dark'], root)
    for i in range(4):
        r = (0.17 - i * 0.035) * s
        z = (0.28 + i * 0.19) * s
        part('crown', cyl(r, 0.0, 0.34 * s, seg=10, loc=(0, 0, z)), P['pine'], root, smooth=False)
        part('snowcap', cyl(r * 0.55, 0.0, 0.2 * s, seg=10, loc=(0, 0, z + 0.08 * s)), P['snow'], root, smooth=False, outline=False)
    return root


def build_peak(lx, ly, s):
    """Jotunheim: a small granite peak with a snow cap, standing at the edge of the island."""
    root = empty('peak', L(lx, ly))
    part('rock', cyl(0.24 * s, 0.02 * s, 0.62 * s, seg=6, loc=(0, 0, 0.31 * s)), P['granite'], root, smooth=False)
    part('rock2', cyl(0.15 * s, 0.02 * s, 0.38 * s, seg=5, loc=(0.16 * s, 0.04 * s, 0.19 * s)), P['granite_dark'], root, smooth=False)
    part('cap', cyl(0.1 * s, 0.0, 0.2 * s, seg=6, loc=(0, 0, 0.53 * s)), P['snow'], root, smooth=False, outline=False)
    return root


def build_crystal(lx, ly, s):
    """Svartalfheim: a cluster of glowing crystals on a dark rock."""
    root = empty('crystals', L(lx, ly))
    part('base', sphere(0.16 * s, seg=8, rings=5, cut=('above', -0.02), scale=(1.2, 0.9, 0.6)), P['mine_dark'], root, smooth=False)
    for k, (dx, dy, h, a) in enumerate(((0, 0, 0.5, 0), (0.08, 0.03, 0.34, 0.4), (-0.08, 0.02, 0.38, -0.35), (0.03, -0.07, 0.26, 0.2))):
        part('crystal', cyl(0.05 * s, 0.0, h * s, seg=5, rot=(0, a, 0), loc=(dx * s, dy * s, h * s / 2)),
             P['crystal'] if k % 2 == 0 else P['crystal_dark'], root, smooth=False, emission=k == 0)
    return root


def build_minepost(lx, ly, s):
    """Svartalfheim: a timber post with a hanging lantern."""
    root = empty('minepost', L(lx, ly))
    part('post', box(scale=(0.06 * s, 0.06 * s, 0.6 * s), loc=(0, 0, 0.3 * s)), P['wood'], root, smooth=False, bevel=0.01)
    part('arm', box(scale=(0.2 * s, 0.05 * s, 0.05 * s), loc=(0.08 * s, 0, 0.58 * s)), P['wood_dark'], root, smooth=False, bevel=0.01)
    part('lantern', cyl(0.045 * s, 0.05 * s, 0.1 * s, seg=10, loc=(0.16 * s, 0, 0.47 * s)), P['window'], root, outline=False, emission=True)
    part('lanterncap', cyl(0.06 * s, 0.0, 0.05 * s, seg=10, loc=(0.16 * s, 0, 0.545 * s)), P['iron'], root, smooth=False)
    return root


def build_island(snow=False, lava=False, gold=False, mist=False, mountain=False, mine=False):
    """The island under the loot. snow=True: the winter version used in Isriket; lava=True: Muspelheim;
    gold=True: Asgård (0.6), with marble pillars, gold ponds and the rainbow bridge."""
    C = {
        'cliff': '#7A8591' if snow else '#7D8086', 'sand': '#D6E1E8' if snow else '#E6CF98',
        'grass': P['snow'] if snow else '#6CBB48', 'patch': P['snow_shade'] if snow else '#86CC5B',
        'cobble': '#B7C6D2' if snow else '#D3CBB8',
        'bush': ('#3F7F63', '#4C8E70') if snow else ('#4FAE52', '#5FBF5A'),
    }
    if lava:
        C = {'cliff': '#2E292A', 'sand': '#4A4244', 'grass': '#5E5553', 'patch': P['lava'], 'cobble': '#766B68',
             'bush': (P['basalt'], P['ash'])}
    if gold:
        C = {'cliff': '#CFC6B4', 'sand': '#F2DE9C', 'grass': '#8ED36A', 'patch': P['gold'], 'cobble': P['marble'],
             'bush': ('#5FBF5A', P['gold'])}
    if mist:  # 0.7 – Niflheim: frost-blue ground, bone-white stones and dark misty pools
        C = {'cliff': '#4F5B66', 'sand': '#B9C6CF', 'grass': '#8FA2A8', 'patch': '#33475A', 'cobble': '#A3AFB4',
             'bush': ('#5E6E6A', '#73827E')}
    if mountain:  # 0.8 – Jotunheim: grey granite and windswept snow with patches of tough grass
        C = {'cliff': P['granite_dark'], 'sand': '#AEB7BF', 'grass': '#DDE6EC', 'patch': '#8D9A7C', 'cobble': '#CDD7DE',
             'bush': (P['pine'], '#3B6E57')}
    if mine:  # 0.9 – Svartalfheim: dark mine rock, cobbled floor, embers and glowing crystals
        C = {'cliff': P['mine_dark'], 'sand': '#6A615A', 'grass': '#7A706A', 'patch': '#5A524D', 'cobble': '#958A82',
             'bush': (P['mine_rock'], '#665D57')}
    root = empty('island')
    x, y, w, h = 8, 58, 344, 326  # ISLAND in RaidScene.ts
    part('cliff', slab(rrect(x, y, w, h - 4, 30), rrect(x - 4, y + 4, w + 8, h + 4, 34), -0.03, -0.4),
         C['cliff'], root, smooth=False, bevel=0.015)
    part('sand', slab(rrect(x, y, w, h - 4, 30), rrect(x, y, w, h - 4, 30), 0.0, -0.03), C['sand'], root, smooth=False)
    part('grass', slab(rrect(x + 11, y + 8, w - 22, h - 28, 22), rrect(x + 8, y + 8, w - 16, h - 22, 25), 0.035, 0.0),
         C['grass'], root, smooth=False, bevel=0.012)
    for px, py, pw, ph in ((70, 110, 70, 26), (260, 150, 80, 30), (120, 330, 90, 24), (300, 300, 50, 22), (190, 230, 110, 34)):
        if lava:  # glowing lava pools with a hot core
            part('lavapool', ground_disc(px, py, pw * 0.8, ph * 0.8, 0.036, 0.004), C['patch'], root, outline=False, emission=True)
            part('lavacore', ground_disc(px, py, pw * 0.4, ph * 0.4, 0.037, 0.004), P['lava_hot'], root, outline=False, emission=True)
        elif gold:  # small golden ponds that shine
            part('goldpond', ground_disc(px, py, pw * 0.75, ph * 0.75, 0.036, 0.004), C['patch'], root, outline=False, emission=True)
        elif mine:  # dark pits with a glowing ember at the bottom
            part('pit', ground_disc(px, py, pw * 0.8, ph * 0.8, 0.036, 0.004), C['patch'], root, outline=False)
            part('ember', ground_disc(px, py, pw * 0.25, ph * 0.3, 0.037, 0.004), P['ember'], root, outline=False, emission=True)
        elif mountain:  # tufts of grass showing through the snow, with a flat stone
            part('patch', ground_disc(px, py, pw * 0.8, ph * 0.8, 0.035, 0.004), C['patch'], root, outline=False)
            part('slab', ground_disc(px + 8, py + 2, pw * 0.3, ph * 0.4, 0.036, 0.02), P['granite'], root, outline=False)
        elif mist:  # dark pools with a pale ring of mist
            part('mistring', ground_disc(px, py, pw * 0.9, ph * 0.9, 0.0355, 0.004), P['mist'], root, outline=False)
            part('pool', ground_disc(px, py, pw * 0.7, ph * 0.7, 0.036, 0.004), C['patch'], root, outline=False)
        else:
            part('patch', ground_disc(px, py, pw, ph, 0.035, 0.004), C['patch'], root, outline=False)
    for r in range(7):
        for c in range(9):
            if (r * 7 + c * 3) % 4 != 0:
                part('cobble', ground_disc(48 + c * 33 + (r % 2) * 15, 92 + r * 42, 20, 11, 0.035, 0.012),
                     C['cobble'], root, outline=False)
    for tx, ty, ts in ((26, 120, 1.0), (334, 104, 1.1), (30, 300, 0.95), (336, 260, 1.0), (346, 180, 0.8)):
        if lava:
            build_spire(tx, ty, ts)
        elif gold:
            build_pillar(tx, ty, ts)
        elif mist:
            build_deadtree(tx, ty, ts)
        elif mountain:
            build_pine(tx, ty, ts * 1.1)
        elif mine:
            build_minepost(tx, ty, ts) if (tx + ty) % 2 else build_crystal(tx, ty, ts)
        else:
            build_tree(tx, ty, ts, snow)
    for rx, ry, rs in ((22, 210, 0.8), (340, 350, 0.9), (300, 76, 0.7), (60, 368, 0.8)):
        build_rock(rx, ry, rs, snow or mountain)
    # a small dock reaching out towards the longship
    for k in range(5):
        part('dockplank', box(scale=(0.42, 0.075 / math.sin(math.radians(ISLAND_ELEV)), 0.025), loc=L(92, 366 + k * 9, 0.03)),
             P['wood_light'] if k % 2 else P['wood'], root, smooth=False, bevel=0.006)
    for px in (72, 112):
        for py in (370, 404):
            part('post', cyl(0.025, 0.025, 0.2, seg=8, loc=L(px, py, -0.05)), P['wood_dark'], root)
    for bx, by in ((18, 160), (342, 312), (24, 352)):
        part('bush', sphere(0.12, seg=12, rings=8, cut=('above', 0), loc=L(bx, by), scale=(1.2, 1, 0.8)), C['bush'][0], root)
        part('bush2', sphere(0.08, seg=12, rings=8, cut=('above', 0), loc=L(bx + 10, by + 4), scale=(1.2, 1, 0.8)), C['bush'][1], root)
        if mine:
            part('ore', sphere(0.035, seg=8, rings=5, loc=L(bx + 4, by - 2, 0.08)), P['gold'], root, outline=False)
        if snow or mountain:
            part('bushsnow', sphere(0.1, seg=12, rings=8, cut=('above', 0), loc=L(bx, by, 0.05), scale=(1.2, 1, 0.45)), P['snow'], root, outline=False)
    if gold:  # Bifrost arches over the back corner, away from the loot
        build_bifrost((236, 66), (352, 66), 0.3)
    if mine:  # crystal clusters along the back and the edges
        for gx, gy, gs in ((246, 66, 1.0), (296, 60, 1.25), (18, 232, 0.85), (348, 140, 0.8)):
            build_crystal(gx, gy, gs)
    if mountain:  # granite peaks along the back and the edges
        for gx, gy, gs in ((246, 66, 0.95), (296, 60, 1.2), (18, 232, 0.8), (348, 140, 0.75)):
            build_peak(gx, gy, gs)
    if mist:  # rune stones along the back and the edges
        for gx, gy, gs in ((250, 70, 0.9), (300, 64, 0.75), (16, 236, 0.8), (346, 140, 0.7)):
            build_gravestone(gx, gy, gs)
    # flowers and tufts (or ice crystals in winter) scattered along the edges, away from the loot grid
    for i, (fx, fy) in enumerate(((40, 80), (200, 66), (320, 140), (28, 250), (338, 220), (150, 372), (250, 370), (90, 70))):
        if lava:  # small flames
            part('flame', cyl(0.035, 0.0, 0.11, seg=6, loc=L(fx, fy, 0.09)), P['lava'], root, smooth=False, outline=False, emission=True)
            part('flame2', cyl(0.02, 0.0, 0.07, seg=6, loc=L(fx + 6, fy + 2, 0.07)), P['lava_hot'], root, smooth=False, outline=False, emission=True)
        elif mist:  # small floating spirit lights and bones
            part('spiritlight', sphere(0.028, seg=8, rings=6, loc=L(fx, fy, 0.12)), P['spirit'], root, outline=False, emission=True)
            part('bone', cyl(0.012, 0.012, 0.09, seg=6, rot=(math.pi / 2, 0, 0.7 * i), loc=L(fx + 9, fy + 3, 0.045)), P['bone'], root)
        elif gold:  # white and gold flowers
            part('flower', sphere(0.024, seg=8, rings=6, loc=L(fx, fy, 0.05)), (P['white'], P['gold'])[i % 2], root)
            part('tuft', cyl(0.03, 0.0, 0.06, seg=5, loc=L(fx + 9, fy + 3, 0.065)), '#5FBF5A', root, smooth=False, outline=False)
        elif mine:  # small glowing crystals and gold nuggets
            part('crystal', cyl(0.03, 0.0, 0.1, seg=5, loc=L(fx, fy, 0.09)), P['crystal'], root, smooth=False, emission=True)
            part('nugget', sphere(0.022, seg=8, rings=5, loc=L(fx + 8, fy + 3, 0.05)), P['gold'], root, outline=False)
        elif snow or mountain:
            part('crystal', cyl(0.03, 0.0, 0.1, seg=4, loc=L(fx, fy, 0.09)), P['ice'], root, smooth=False)
            part('crystal2', cyl(0.022, 0.0, 0.07, seg=4, rot=(0, 0.5, 0), loc=L(fx + 7, fy + 2, 0.07)), P['ice_dark'], root, smooth=False)
        else:
            part('flower', sphere(0.022, seg=8, rings=6, loc=L(fx, fy, 0.05)), ('#FFFFFF', '#F5C542', '#F59B9B')[i % 3], root)
            part('tuft', cyl(0.03, 0.0, 0.06, seg=5, loc=L(fx + 9, fy + 3, 0.065)), '#4E9E3A', root, smooth=False, outline=False)
    return root


def render_island(manifest, snow=False, lava=False, gold=False, mist=False, mountain=False, mine=False):
    reset_scene()
    OUTLINE_W[0] = 0.012
    build_island(snow, lava, gold, mist, mountain, mine)
    res = (720, ISLAND_H * 2)
    camera((0, 0, 0), 3.6, res, elev=ISLAND_ELEV)
    name = 'island-mine' if mine else 'island-mountain' if mountain else 'island-mist' if mist else 'island-gold' if gold else 'island-lava' if lava else 'island-snow' if snow else 'island'
    tmp = os.path.join(TMP, 'island', f'{name}.png')
    render_to(tmp)
    rel = f'assets/island/{name}.webp'
    pack([tmp], res[0], res[1], 1, os.path.join(PUBLIC, rel))
    key = 'islandMine' if mine else 'islandMountain' if mountain else 'islandMist' if mist else 'islandGold' if gold else 'islandLava' if lava else 'islandSnow' if snow else 'island'
    manifest[key] = {'image': rel, 'x': 0, 'y': ISLAND_TOP, 'width': 360, 'height': ISLAND_H}


# ---------------------------------------------------------------- Vikingabyn (0.8 fas 6)
# One painted village: a background (meadow, fjord, paths and empty plots) and every building at
# every level, each rendered alone with the same camera and cropped, so the app can stack them.
VIL_W, VIL_H = 720, 960          # rendered at 2x; shown at 360 x 480 logical px
VIL_ORTHO, VIL_ELEV, VIL_TARGET = 5.6, 40.0, (0, 0.62, 0)
VS = 1.25  # the layout is drawn at 48° and stretched in depth for the lower 40° camera
VIL_SLOTS = {  # ground position of each building (y grows away from the camera)
    'jarl': (0.0, 2.75 * VS), 'temple': (1.42, 2.3 * VS), 'meadhall': (-1.38, 2.15 * VS), 'longhouse': (0.0, 1.05 * VS),
    'smithy': (1.45, 0.75 * VS), 'runestone': (-1.42, 0.55 * VS), 'statue': (0.0, -0.4 * VS), 'shipwright': (1.3, -1.45 * VS),
    'harbour': (-0.95, -2.35 * VS), 'dwarfgate': (-1.52, -0.86 * VS),
}
VIL_TURN = {'jarl': -12, 'temple': -22, 'meadhall': 22, 'longhouse': 14, 'smithy': -24, 'runestone': 20, 'statue': 18,
            'shipwright': -14, 'harbour': 0, 'dwarfgate': 24}  # each building turns a little so a gable shows
VIL_SHORE = -1.85 * VS
TURF, TURF_DARK = '#6E9A3E', '#557D2E'


def vil_camera():
    return camera(VIL_TARGET, VIL_ORTHO, (VIL_W, VIL_H), elev=VIL_ELEV)


def flat(rx, ry, z, color, root, loc=(0, 0), seg=24, outline=False, emission=False, thick=0.01):
    return part('flat', cyl(1, 1, thick, seg=seg, scale=(rx, ry, 1), loc=(loc[0], loc[1], z + thick / 2)), color, root,
                outline=outline, emission=emission, smooth=False)


def gable_house(root, cx, cy, w, d, h, rh, wall, roof, door=True, windows=2, over=0.06):
    """A wooden house with two roof slabs; the front (-y) faces the camera."""
    part('walls', box(scale=(w, d, h), loc=(cx, cy, h / 2)), wall, root, smooth=False, bevel=0.012)
    for z in (h * 0.3, h * 0.65):
        part('log', box(scale=(w + 0.01, d + 0.01, 0.01), loc=(cx, cy, z)), shade(wall, -0.3), root, smooth=False, outline=False)
    for x in (cx - w / 2, cx + w / 2):
        part('gable', poly([(x, cy - d / 2, h), (x, cy + d / 2, h), (x, cy, h + rh)], [(0, 1, 2)]), wall, root, smooth=False)
    ang = math.atan2(rh, d / 2)
    slab_l = math.hypot(rh, d / 2) + over
    for sy in (-1, 1):
        nrm = Vector((0, sy * math.sin(ang), math.cos(ang)))
        loc = Vector((cx, cy + sy * d / 4, h + rh / 2)) + nrm * 0.025 + Vector((0, sy * over / 2, -0.01))
        part('roof', box(scale=(w + 2 * over, slab_l, 0.05), rot=(-sy * ang, 0, 0), loc=tuple(loc)), roof, root, smooth=False, bevel=0.012)
        for k in (0.35, 0.7):
            l2 = Vector((cx, cy + sy * (d / 2) * (1 - k), h + rh * k)) + nrm * 0.052
            part('ridge', box(scale=(w + 2 * over + 0.01, 0.018, 0.012), rot=(-sy * ang, 0, 0), loc=tuple(l2)), shade(roof, -0.22), root,
                 smooth=False, outline=False)
    fy = cy - d / 2 - 0.006
    if door:
        part('door', box(scale=(0.13, 0.02, 0.2), loc=(cx, fy, 0.1)), P['wood_dark'], root, smooth=False, bevel=0.006)
    if windows:
        xs = [cx + (i + 0.5) / windows * w - w / 2 for i in range(windows)] if not door else \
             [cx + s * w * 0.3 for s in (-1, 1)][:windows]
        for x in xs:
            part('window', box(scale=(0.08, 0.02, 0.07), loc=(x, fy, h * 0.6)), P['window'], root, smooth=False, outline=False, emission=True)
            part('frame', box(scale=(0.1, 0.014, 0.09), loc=(x, fy + 0.004, h * 0.6)), P['wood_dark'], root, smooth=False, outline=False)


def banner(root, x, y, h, color, gold=False):
    part('pole', cyl(0.018, 0.016, h, seg=8, loc=(x, y, h / 2)), P['wood_dark'], root)
    part('banner', box(scale=(0.16, 0.012, 0.22), loc=(x + 0.09, y, h - 0.14)), color, root, smooth=False)
    part('bannerbar', cyl(0.01, 0.01, 0.2, seg=6, rot=(0, math.pi / 2, 0), loc=(x + 0.09, y, h - 0.02)), P['wood_dark'], root, outline=False)
    if gold:
        part('bannersun', cyl(0.045, 0.045, 0.014, seg=14, rot=(math.pi / 2, 0, 0), loc=(x + 0.09, y - 0.01, h - 0.14)), P['gold'], root, outline=False)
        part('poletop', sphere(0.03, seg=10, rings=6, loc=(x, y, h + 0.02)), P['gold'], root, outline=False)


def barrel(root, x, y, s=1.0, color=None):
    part('barrel', lathe([(0.06 * s, 0), (0.075 * s, 0.07 * s), (0.06 * s, 0.14 * s)], seg=14, loc=(x, y, 0)), color or P['wood'], root)
    part('hoop', torus(0.072 * s, 0.008, seg=16, ring=6, loc=(x, y, 0.07 * s)), P['steel_dark'], root, outline=False)


def build_longhouse(lv):
    root = empty('root')
    w = (1.0, 1.3, 1.6)[lv - 1]
    gable_house(root, 0, 0, w, 0.56, 0.3, 0.3, P['wood_light'], TURF, windows=2)
    if lv >= 2:  # shields along the wall
        n = 6
        for i in range(n):
            x = -w / 2 + 0.1 + i * (w - 0.2) / (n - 1)
            if abs(x) < 0.12:
                continue
            col = (P['red'], P['blue'], P['yellow'])[i % 3]
            part('shield', cyl(0.055, 0.055, 0.02, seg=16, rot=(math.pi / 2, 0, 0), loc=(x, -0.3, 0.2)), col, root)
            part('boss', sphere(0.016, seg=8, rings=6, loc=(x, -0.312, 0.2)), P['gold'], root, outline=False)
    if lv >= 3:  # gold dragon heads on the gables and a banner
        for sx in (-1, 1):
            for k in range(5):
                u = k / 4
                part('dragon', sphere(0.035 - 0.008 * u, seg=10, rings=6, loc=(sx * (w / 2 + 0.05 + 0.08 * u), 0, 0.6 + 0.1 * u)), P['gold'], root)
            part('dragonhead', sphere(1, scale=(0.06, 0.035, 0.035), loc=(sx * (w / 2 + 0.17), 0, 0.72)), P['gold'], root)
        banner(root, w / 2 + 0.12, -0.25, 0.75, P['sail_red'], gold=True)
    # a woodpile by the gable
    for k in range(3):
        part('log', cyl(0.028, 0.028, 0.22, seg=10, rot=(math.pi / 2, 0, 0), loc=(-w / 2 - 0.1, -0.1, 0.03 + 0.05 * k)), P['wood'], root)
    return root


def build_harbour(lv):
    root = empty('root')
    shore = VIL_SHORE - VIL_SLOTS['harbour'][1]  # local y of the shore line
    def pier(x, length):
        for k in range(int(length / 0.09)):
            y = shore + 0.05 - k * 0.09
            part('plank', box(scale=(0.34, 0.075, 0.025), loc=(x, y, 0.05)), P['wood_light'] if k % 2 else P['wood'], root, smooth=False, bevel=0.004)
        for y in (shore - 0.1, shore - length + 0.1):
            for sx in (-1, 1):
                part('post', cyl(0.025, 0.025, 0.2, seg=8, loc=(x + sx * 0.17, y, -0.02)), P['wood_dark'], root)
    pier(0.0, (0.7, 0.95, 0.95)[lv - 1])
    if lv >= 2:
        b = build_boat('red')
        b.parent = root
        b.scale = (0.5, 0.5, 0.5)
        b.location = (0.5, shore - 0.68, -0.06)
    if lv >= 3:
        pier(-0.75, 0.7)
        b = build_boat('blue')
        b.parent = root
        b.scale = (0.45, 0.45, 0.45)
        b.location = (-0.38, shore - 0.78, -0.06)
        for x, y in ((0.12, shore + 0.12), (-0.05, shore + 0.16)):
            barrel(root, x, y, 1.1)
    # rope coil and a bollard
    part('bollard', cyl(0.03, 0.03, 0.12, seg=10, loc=(0.13, shore - 0.15, 0.1)), P['wood_dark'], root)
    part('rope', torus(0.04, 0.012, seg=16, ring=6, loc=(-0.08, shore - 0.2, 0.07)), P['rope'], root, outline=False)
    return root


def build_smithy(lv):
    root = empty('root')
    w = 0.62 if lv < 3 else 0.78
    gable_house(root, 0, 0.05, w, 0.48, 0.28, 0.22, P['stone'], '#6B5B4E', windows=1)
    part('chimney', box(scale=(0.12, 0.12, 0.62), loc=(w / 2 - 0.12, 0.12, 0.31)), shade(P['stone'], -0.2), root, smooth=False, bevel=0.01)
    part('ember', box(scale=(0.08, 0.08, 0.02), loc=(w / 2 - 0.12, 0.12, 0.625)), P['lava_hot'], root, smooth=False, outline=False, emission=True)
    part('anvilbase', cyl(0.05, 0.06, 0.1, seg=10, loc=(-0.2, -0.42, 0.05)), P['wood_dark'], root)
    part('anvil', box(scale=(0.16, 0.07, 0.05), loc=(-0.2, -0.42, 0.125)), P['steel_dark'], root, smooth=False, bevel=0.008)
    if lv >= 2:  # an open forge under a lean-to, glowing
        part('forge', box(scale=(0.26, 0.2, 0.14), loc=(w / 2 + 0.18, -0.15, 0.07)), shade(P['stone'], -0.1), root, smooth=False, bevel=0.01)
        part('coals', box(scale=(0.18, 0.13, 0.02), loc=(w / 2 + 0.18, -0.15, 0.145)), P['lava'], root, smooth=False, outline=False, emission=True)
        for x in (w / 2 + 0.06, w / 2 + 0.3):
            part('leanpost', cyl(0.015, 0.015, 0.36, seg=6, loc=(x, -0.3, 0.18)), P['wood_dark'], root)
        part('leanroof', box(scale=(0.34, 0.36, 0.03), rot=(0.35, 0, 0), loc=(w / 2 + 0.18, -0.15, 0.38)), '#6B5B4E', root, smooth=False)
    if lv >= 3:  # a rack of axes and shields, and smoke
        part('rack', box(scale=(0.3, 0.03, 0.03), loc=(-w / 2 - 0.05, -0.32, 0.22)), P['wood_dark'], root, smooth=False)
        for i, x in enumerate((-w / 2 - 0.15, -w / 2 - 0.05, -w / 2 + 0.05)):
            part('axehandle', cyl(0.01, 0.01, 0.24, seg=6, loc=(x, -0.34, 0.12)), P['wood'], root, outline=False)
            part('axehead', box(scale=(0.06, 0.012, 0.05), loc=(x + 0.025, -0.35, 0.22)), P['steel'], root, smooth=False)
        for k, (dx, z, r) in enumerate(((0.0, 0.74, 0.06), (0.05, 0.86, 0.075), (0.02, 0.99, 0.09))):
            part('smoke', sphere(r, seg=12, rings=8, loc=(w / 2 - 0.12 + dx, 0.12, z)), '#C9CED3', root, outline=False)
    return root


def build_meadhall(lv):
    root = empty('root')
    w = (0.95, 1.05, 1.15)[lv - 1]
    gable_house(root, 0, 0.05, w, 0.62, 0.34, 0.34, P['wood'], P['sail_red'], windows=2)
    barrel(root, w / 2 + 0.05, -0.3)
    if lv >= 2:  # more barrels and a table with a bench outside
        barrel(root, w / 2 + 0.17, -0.25)
        barrel(root, w / 2 + 0.11, -0.28, 0.9)
        part('table', box(scale=(0.36, 0.12, 0.025), loc=(-w / 2 + 0.15, -0.5, 0.11)), P['wood_light'], root, smooth=False, bevel=0.004)
        for x in (-w / 2 + 0.02, -w / 2 + 0.28):
            part('leg', box(scale=(0.02, 0.1, 0.1), loc=(x, -0.5, 0.05)), P['wood_dark'], root, smooth=False, outline=False)
        part('bench', box(scale=(0.36, 0.05, 0.02), loc=(-w / 2 + 0.15, -0.62, 0.06)), P['wood'], root, smooth=False)
        part('horn', cyl(0.018, 0.006, 0.07, seg=8, rot=(0, 1.2, 0), loc=(-w / 2 + 0.1, -0.5, 0.15)), P['horn'], root, outline=False)
    if lv >= 3:  # banners and a gold horn over the door
        banner(root, -w / 2 - 0.1, -0.3, 0.8, P['gold'])
        banner(root, w / 2 + 0.28, -0.05, 0.8, P['gold'])
        part('goldhorn', cyl(0.035, 0.008, 0.18, seg=10, rot=(0, 1.3, 0), loc=(0, -0.37, 0.3)), P['gold'], root)
    return root


def runestone(root, x, y, h, glow):
    part('stone', box(scale=(0.16, 0.08, h), loc=(x, y, h / 2)), '#9A9DA2', root, smooth=False, bevel=0.03)
    part('cap', sphere(1, seg=12, rings=8, cut=('above', 0), scale=(0.08, 0.04, 0.06), loc=(x, y, h - 0.01)), '#9A9DA2', root)
    col = P['gold'] if glow else '#B8322A'
    for k in range(3):  # carved runes
        z = h * (0.3 + 0.22 * k)
        part('rune', box(scale=(0.012, 0.01, 0.08), loc=(x - 0.03, y - 0.041, z)), col, root, smooth=False, outline=False, emission=glow)
        part('rune', box(scale=(0.05, 0.01, 0.012), rot=(0, 0.6 if k % 2 else -0.6, 0), loc=(x + 0.02, y - 0.041, z)), col, root,
             smooth=False, outline=False, emission=glow)


def build_runestone(lv):
    root = empty('root')
    flat(0.42, 0.3, 0.0, '#A7A9AD', root, thick=0.012)
    runestone(root, 0, 0, 0.42, lv >= 3)
    if lv >= 2:
        runestone(root, -0.26, 0.1, 0.32, lv >= 3)
    if lv >= 3:
        runestone(root, 0.26, 0.12, 0.34, True)
        for a in range(8):
            ang = a / 8 * 2 * math.pi
            part('pebble', sphere(0.03, seg=8, rings=6, loc=(0.38 * math.cos(ang), 0.26 * math.sin(ang), 0.015)), '#C9CBCF', root, outline=False)
    return root


def build_temple(lv):
    root = empty('root')
    dark, roofc = '#4A3426', '#7A4A30'
    part('base', box(scale=(0.66, 0.66, 0.34), loc=(0, 0, 0.17)), P['wood'], root, smooth=False, bevel=0.012)
    part('door', box(scale=(0.14, 0.02, 0.22), loc=(0, -0.336, 0.11)), dark, root, smooth=False)
    z, r = 0.34, 0.56
    for k in range(lv):  # one roof tier per level, stacked like a stave church
        part('tier', cyl(r, r * 0.35, 0.2, seg=4, rot=(0, 0, math.pi / 4), loc=(0, 0, z + 0.1)), roofc, root, smooth=False)
        if k < lv - 1:
            part('drum', box(scale=(r * 0.55, r * 0.55, 0.14), loc=(0, 0, z + 0.26)), P['wood_light'], root, smooth=False)
            for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):  # dragon tips on the corners
                part('tip', cyl(0.02, 0.0, 0.1, seg=6, rot=(sy * 0.6, -sx * 0.6, 0), loc=(sx * r * 0.62, sy * r * 0.62, z + 0.06)),
                     P['gold'] if lv >= 3 else P['wood_dark'], root, smooth=False, outline=False)
        z += 0.3
        r *= 0.66
    part('spire', cyl(0.03, 0.0, 0.22, seg=6, loc=(0, 0, z + 0.03)), P['gold'] if lv >= 2 else P['wood_dark'], root, smooth=False)
    if lv >= 3:  # a fire bowl in front
        part('bowlfoot', cyl(0.03, 0.05, 0.14, seg=10, loc=(0.32, -0.5, 0.07)), P['stone'], root)
        part('bowl', sphere(0.08, seg=14, rings=8, cut=('below', 0), loc=(0.32, -0.5, 0.2)), P['stone'], root)
        part('fire', cyl(0.06, 0.0, 0.14, seg=7, loc=(0.32, -0.5, 0.25)), P['lava'], root, smooth=False, outline=False, emission=True)
        part('fire2', cyl(0.035, 0.0, 0.1, seg=7, loc=(0.32, -0.5, 0.25)), P['lava_hot'], root, smooth=False, outline=False, emission=True)
    return root


def build_shipwright(lv):
    root = empty('root')
    for x in (-0.42, 0.0, 0.42):  # the stocks
        part('stock', box(scale=(0.06, 0.3, 0.08), loc=(x, 0, 0.04)), P['wood_dark'], root, smooth=False)
    if lv == 1:  # a keel and its ribs
        part('keel', box(scale=(1.05, 0.04, 0.04), loc=(0, 0, 0.1)), P['wood'], root, smooth=False)
        for k in range(7):
            x = -0.42 + k * 0.14
            for sy in (-1, 1):
                part('rib', box(scale=(0.025, 0.025, 0.26), rot=(sy * 0.55, 0, 0), loc=(x, sy * 0.07, 0.21)), P['wood_light'], root, smooth=False, outline=False)
        part('stem', cyl(0.025, 0.02, 0.36, seg=8, rot=(0, 0.35, 0), loc=(0.56, 0, 0.24)), P['wood'], root)
    else:
        s = build_ship('ormen') if lv >= 3 else None
        if s is None:  # a planked hull without mast or sail
            s = empty('hull')
            part('hull', sphere(1, seg=40, rings=20, cut=('below', 0.0), scale=(1.25, 0.36, 0.32), loc=(0, 0, 0.27)), P['wood'], s)
            part('strake', sphere(1, seg=40, rings=20, cut=('below', 0.0), scale=(1.27, 0.37, 0.1), loc=(0, 0, 0.2)), P['wood_dark'], s)
            for k in range(5):
                part('rib', torus(0.3, 0.02, seg=20, ring=6, scale=(1, 1.15, 1), rot=(0, math.pi / 2, 0), loc=(-0.6 + k * 0.3, 0, 0.3)), P['wood_light'], s, outline=False)
        s.parent = root
        s.scale = (0.44, 0.44, 0.44)
        s.location = (0, 0, 0.02)
    # a stack of planks and a saw horse
    for k in range(3):
        part('plank', box(scale=(0.42, 0.07, 0.025), loc=(0.05, -0.36, 0.015 + k * 0.027)), P['wood_light'] if k % 2 else P['wood'], root, smooth=False)
    if lv >= 2:
        banner(root, -0.6, 0.1, 0.7, P['blue'])
    return root


def build_jarl(lv):
    root = empty('root')
    roof = P['gold'] if lv >= 3 else '#2F6FA8'
    gable_house(root, 0, 0.05, 1.0, 0.6, 0.34, 0.34, P['wood_light'], roof, windows=2)
    # a fence around the yard
    for i in range(12):
        x = -0.85 + i * (1.7 / 11)
        part('fence', box(scale=(0.03, 0.03, 0.14), loc=(x, -0.52, 0.07)), P['wood_dark'], root, smooth=False, outline=False)
    part('rail', box(scale=(0.7, 0.02, 0.02), loc=(-0.5, -0.52, 0.1)), P['wood'], root, smooth=False, outline=False)
    part('rail', box(scale=(0.7, 0.02, 0.02), loc=(0.5, -0.52, 0.1)), P['wood'], root, smooth=False, outline=False)
    if lv >= 2:  # a barn and a well
        gable_house(root, -0.78, 0.15, 0.42, 0.4, 0.22, 0.2, P['wood'], TURF, door=True, windows=0)
        part('well', cyl(0.08, 0.08, 0.1, seg=14, loc=(0.7, -0.25, 0.05)), P['stone'], root)
        part('wellwater', cyl(0.06, 0.06, 0.01, seg=14, loc=(0.7, -0.25, 0.1)), '#2F6FA8', root, outline=False)
        for sx in (-1, 1):
            part('wellpost', cyl(0.012, 0.012, 0.2, seg=6, loc=(0.7 + sx * 0.07, -0.25, 0.18)), P['wood_dark'], root, outline=False)
        part('wellroof', box(scale=(0.2, 0.14, 0.02), loc=(0.7, -0.25, 0.29)), TURF, root, smooth=False)
    if lv >= 3:
        banner(root, 0.62, -0.2, 0.95, P['sail_red'], gold=True)
        banner(root, -0.6, -0.22, 0.95, P['sail_red'], gold=True)
    return root


def build_statue(lv):
    root = empty('root')
    stone = ('#A3A7AD', '#B9733A', P['gold'])[lv - 1]
    rig = build_viking('ragnar', 'red')
    pose_viking(rig, 'victory', 0.4)
    rig['root'].parent = root
    rig['root'].scale = (0.38, 0.38, 0.38)
    rig['root'].location = (0, 0, 0.18)
    for ob in [o for o in bpy.context.scene.objects if o.type == 'MESH']:  # one material: stone, bronze or gold
        for slot in ob.material_slots:
            if slot.material and not slot.material.name.startswith('Outline'):
                slot.material = mat(stone)
    part('pedestal', box(scale=(0.28, 0.28, 0.18), loc=(0, 0, 0.09)), '#8E9196', root, smooth=False, bevel=0.015)
    part('plinth', box(scale=(0.36, 0.36, 0.04), loc=(0, 0, 0.02)), '#7D8086', root, smooth=False, bevel=0.01)
    if lv >= 3:
        part('trim', box(scale=(0.29, 0.29, 0.025), loc=(0, 0, 0.17)), P['gold'], root, smooth=False, outline=False)
        for a in range(6):  # flowers round the foot
            ang = a / 6 * 2 * math.pi
            part('flower', sphere(0.025, seg=8, rings=6, loc=(0.25 * math.cos(ang), 0.25 * math.sin(ang), 0.02)),
                 ('#E5484D', P['white'], P['gold'])[a % 3], root, outline=False)
    return root


def build_dwarfgate(lv):
    """0.9: Dvärgporten – a stone gateway cut into the rocky hill, with rails coming out. Level 2 adds iron doors
    with gold runes and two lanterns, level 3 a mine cart full of gold, glowing crystals and a dwarf banner."""
    root = empty('root')
    stone, dark = '#8A8378', P['mine_dark']
    part('face', box(scale=(0.62, 0.16, 0.42), loc=(0, 0.16, 0.21)), P['mine_rock'], root, smooth=False, bevel=0.03)
    for sx in (-1, 1):
        part('pillar', box(scale=(0.1, 0.1, 0.36), loc=(sx * 0.17, 0.05, 0.18)), stone, root, smooth=False, bevel=0.012)
    part('lintel', box(scale=(0.46, 0.11, 0.08), loc=(0, 0.05, 0.4)), stone, root, smooth=False, bevel=0.012)
    part('keystone', box(scale=(0.1, 0.12, 0.1), loc=(0, 0.04, 0.45)), shade(stone, 0.1), root, smooth=False, bevel=0.01)
    part('opening', box(scale=(0.24, 0.02, 0.32), loc=(0, 0.0, 0.16)), dark, root, smooth=False, outline=False)
    for sx in (-1, 1):  # rails out of the gate
        part('rail', box(scale=(0.014, 0.42, 0.014), loc=(sx * 0.07, -0.2, 0.012)), P['rail'], root, smooth=False, outline=False)
    for k in range(5):
        part('sleeper', box(scale=(0.22, 0.03, 0.01), loc=(0, -0.02 - 0.08 * k, 0.004)), P['wood_dark'], root, smooth=False, outline=False)
    if lv >= 2:
        for sx in (-1, 1):  # iron doors standing open, with gold runes
            part('door', box(scale=(0.12, 0.02, 0.3), rot=(0, 0, sx * 0.9), loc=(sx * 0.17, -0.05, 0.15)), P['iron'], root, smooth=False, bevel=0.006)
            part('rune', box(scale=(0.012, 0.012, 0.12), rot=(0, 0.4 * sx, sx * 0.9), loc=(sx * 0.17, -0.065, 0.17)), P['gold'], root, smooth=False, outline=False)
            part('lamppost', cyl(0.012, 0.012, 0.36, seg=6, loc=(sx * 0.33, -0.06, 0.18)), P['iron'], root)
            part('lamp', cyl(0.035, 0.035, 0.06, seg=8, loc=(sx * 0.33, -0.06, 0.38)), P['window'], root, smooth=False, outline=False, emission=True)
            part('lamptop', cyl(0.02, 0.045, 0.025, seg=8, loc=(sx * 0.33, -0.06, 0.42)), P['iron'], root, smooth=False)
    if lv >= 3:
        cart = empty('cart', (0.0, -0.36, 0.0), root)
        part('cartbox', box(scale=(0.2, 0.15, 0.1), loc=(0, 0, 0.09)), P['steel_dark'], cart, smooth=False, bevel=0.008)
        for sx in (-1, 1):
            for sy in (-1, 1):
                part('wheel', cyl(0.03, 0.03, 0.015, seg=12, rot=(0, math.pi / 2, 0), loc=(sx * 0.105, sy * 0.05, 0.03)), P['iron'], cart, smooth=False)
        for k in range(5):
            part('goldlump', sphere(0.035, seg=8, rings=6, loc=(-0.06 + 0.03 * k, 0.02 * (k % 2), 0.15)), P['gold'], cart)
        for x, y, h in ((-0.27, 0.2, 0.14), (-0.22, 0.24, 0.1), (0.26, 0.22, 0.13)):
            part('crystal', cyl(0.035, 0.0, h, seg=6, loc=(x, y, 0.42 + h / 2)), P['crystal'], root, smooth=False, emission=True)
        part('pole', cyl(0.012, 0.012, 0.36, seg=6, loc=(0.0, 0.18, 0.6)), P['wood_dark'], root)
        part('flag', box(scale=(0.14, 0.01, 0.1), loc=(0.07, 0.18, 0.72)), P['ember'], root, smooth=False)
        part('hammer', box(scale=(0.05, 0.012, 0.03), loc=(0.07, 0.172, 0.72)), P['steel_dark'], root, smooth=False, outline=False)
    return root


# ---------------------------------------------------------------- the living village (0.9)
# Extras placed on the village ground with the same camera: event shields and other keepsakes, the
# square's torches, the running event's decoration, and the feast (bonfire and bunting). Their glowing parts
# (`glow`) also make a night-light layer; `night` parts (torch flames) only show in that layer.
SHIELD_LOOKS = {'midvinterblot': ('#22365F', P['white']), 'varblot': ('#8BC34A', P['white']), 'midsommar': (P['gold'], '#E5484D'),
                'alvablot': ('#4B3A6B', P['window'])}


def build_keep_shield(event):
    root = empty('root')
    face, mark = SHIELD_LOOKS[event]
    part('post', cyl(0.014, 0.014, 0.26, seg=6, loc=(0, 0.02, 0.13)), P['wood_dark'], root)
    part('shield', cyl(0.075, 0.075, 0.02, seg=18, rot=(math.pi / 2 - 0.15, 0, 0), loc=(0, 0, 0.17)), face, root)
    part('rim', torus(0.075, 0.008, seg=18, ring=6, rot=(math.pi / 2 - 0.15, 0, 0), loc=(0, -0.012, 0.17)), P['gold'], root, outline=False)
    part('mark', sphere(0.025, seg=10, rings=6, scale=(1, 0.4, 1), loc=(0, -0.014, 0.17)), mark, root, outline=False)
    return root


def build_bauta():
    root = empty('root')
    part('bauta', box(scale=(0.12, 0.08, 0.36), rot=(0, 0.05, 0), loc=(0, 0, 0.18)), '#9A9DA3', root, smooth=False, bevel=0.03)
    for k in range(3):
        part('runes', box(scale=(0.06, 0.01, 0.012), loc=(0, -0.042, 0.12 + 0.07 * k)), P['sail_red'], root, smooth=False, outline=False)
    return root


def build_anvil():
    root = empty('root')
    part('stump', cyl(0.07, 0.08, 0.1, seg=12, loc=(0, 0, 0.05)), P['wood'], root)
    part('anvil', box(scale=(0.15, 0.07, 0.05), loc=(0, 0, 0.13)), P['steel_dark'], root, smooth=False, bevel=0.01)
    part('horn', cyl(0.03, 0.0, 0.08, seg=8, rot=(0, math.pi / 2, 0), loc=(0.11, 0, 0.135)), P['steel_dark'], root, smooth=False)
    part('glowiron', box(scale=(0.07, 0.025, 0.012), loc=(0, 0, 0.162)), P['ember'], root, smooth=False, outline=False, emission=True)
    return root


def build_dragonbanner():
    root = empty('root')
    part('pole', cyl(0.016, 0.016, 0.7, seg=8, loc=(0, 0, 0.35)), P['wood_dark'], root)
    part('top', sphere(0.03, seg=10, rings=6, loc=(0, 0, 0.72)), P['gold'], root, outline=False)
    part('cloth', box(scale=(0.26, 0.012, 0.18), loc=(0.14, 0, 0.58)), P['sail_red'], root, smooth=False)
    for k in range(4):  # a gold dragon winding across the cloth
        part('dragon', sphere(0.022, seg=8, rings=6, loc=(0.05 + 0.055 * k, -0.01, 0.58 + 0.03 * math.sin(k * 1.8))), P['gold'], root, outline=False)
    return root


def build_torch():
    root = empty('root')
    part('pole', cyl(0.014, 0.012, 0.32, seg=6, loc=(0, 0, 0.16)), P['wood_dark'], root)
    part('bowl', cyl(0.03, 0.04, 0.03, seg=8, loc=(0, 0, 0.33)), P['iron'], root, smooth=False)
    for k in range(3):
        f = part('flame', cyl(0.035 - 0.008 * k, 0.0, 0.09 - 0.015 * k, seg=8, loc=(0.008 * (k - 1), 0, 0.38 + 0.01 * k)),
                 (P['lava'], P['lava_hot'], P['window'])[k], root, smooth=False, outline=False, emission=True)
        f['night'] = True  # lit only in the evening and at night
    return root


def build_bonfire():
    root = empty('root')
    for k in range(8):
        a = 2 * math.pi * k / 8
        part('ringstone', sphere(0.035, seg=8, rings=6, scale=(1.2, 1, 0.7), loc=(0.14 * math.cos(a), 0.11 * math.sin(a), 0.02)), '#8E9196', root, smooth=False)
    for k in range(4):
        part('log', cyl(0.018, 0.018, 0.22, seg=8, rot=(0.6, 0, k * math.pi / 4), loc=(0, 0, 0.06)), P['wood'], root)
    for k, (h, c) in enumerate(((0.26, P['lava']), (0.2, P['lava_hot']), (0.12, P['window']))):
        part('fire', cyl(0.08 - 0.02 * k, 0.0, h, seg=9, loc=(0.01 * (k - 1), 0, 0.06 + h / 2)), c, root, smooth=False, outline=False, emission=True)
    return root


def build_bunting():
    """Flags on a rope across the square, between two poles."""
    root = empty('root')
    half, h = 1.22, 0.62
    for sx in (-1, 1):
        part('pole', cyl(0.016, 0.016, h, seg=6, loc=(sx * half, 0, h / 2)), P['wood_dark'], root)
    n = 15
    cols = (P['sail_red'], P['blue'], P['yellow'], P['white'])
    for i in range(n + 1):
        u = i / n
        x = -half + 2 * half * u
        z = h - 0.18 * (1 - (2 * u - 1) ** 2)  # sagging rope
        part('rope', sphere(0.012, seg=6, rings=4, loc=(x, 0, z)), P['rope'], root, outline=False)
        if 0 < i < n:
            part('pennant', poly([(x - 0.045, 0, z), (x + 0.045, 0, z), (x, 0, z - 0.1)], [(0, 1, 2)]), cols[i % 4], root, smooth=False)
    return root


def build_julgran():
    """A Christmas tree with baubles, a string of lights (lit at night) and a gold star."""
    root = empty('root')
    part('trunk', cyl(0.035, 0.03, 0.12, seg=10, loc=(0, 0, 0.06)), P['wood_dark'], root)
    for i, col in enumerate(('#24663A', '#2F7D3A', '#3C9445')):
        part('crown', cyl(0.24 - i * 0.06, 0.0, 0.36, seg=14, loc=(0, 0, 0.26 + i * 0.17)), col, root, smooth=False)
    for k in range(10):  # baubles round the tree
        a = 2.4 * k
        z = 0.2 + 0.045 * k
        r = 0.2 - 0.016 * k
        part('bauble', sphere(0.022, seg=8, rings=6, loc=(r * math.cos(a), r * math.sin(a) - 0.02, z)), (P['sail_red'], P['gold'], P['blue'])[k % 3], root, outline=False)
    for k in range(14):  # the string of lights
        a = 1.7 * k + 0.6
        z = 0.18 + 0.034 * k
        r = 0.21 - 0.012 * k
        part('light', sphere(0.012, seg=6, rings=4, loc=(r * math.cos(a), r * math.sin(a) - 0.02, z)), P['window'], root, outline=False, emission=True)
    part('star', sphere(0.04, seg=8, rings=6, scale=(1, 0.5, 1), loc=(0, 0, 0.82)), P['gold'], root, emission=True)
    for k in range(3):  # parcels under the tree
        part('parcel', box(scale=(0.07, 0.07, 0.05), rot=(0, 0, 0.4 * k), loc=(-0.12 + 0.12 * k, -0.17, 0.025)), (P['sail_red'], P['blue'], P['gold'])[k], root, smooth=False, bevel=0.005)
    return root


def build_snowman():
    root = empty('root')
    for r, z in ((0.1, 0.09), (0.075, 0.24), (0.056, 0.355)):
        part('snow', sphere(r, seg=14, rings=10, loc=(0, 0, z)), P['snow'], root)
    for sx in (-1, 1):
        part('coal', sphere(0.01, seg=6, rings=4, loc=(sx * 0.02, -0.05, 0.37)), P['black'], root, outline=False)
        part('arm', cyl(0.007, 0.005, 0.14, seg=5, rot=(0, sx * 1.1, 0), loc=(sx * 0.12, 0, 0.27)), P['wood_dark'], root, outline=False)
    part('nose', cyl(0.012, 0.0, 0.05, seg=6, rot=(math.pi / 2, 0, 0), loc=(0, -0.075, 0.355)), '#F08A2E', root, smooth=False, outline=False)
    part('helmet', sphere(0.058, seg=12, rings=8, cut=('above', 0.0), loc=(0, 0, 0.385)), P['steel'], root)
    for sx in (-1, 1):
        part('horn', cyl(0.014, 0.0, 0.06, seg=6, rot=(0, sx * 0.9, 0), loc=(sx * 0.06, 0, 0.42)), P['horn'], root, smooth=False)
    part('scarf', torus(0.055, 0.014, seg=16, ring=6, loc=(0, 0, 0.3)), P['sail_red'], root, outline=False)
    return root


def build_flowerbed(cols):
    def b():
        root = empty('root')
        for k in range(11):
            a = 2.3 * k
            r = 0.04 + 0.012 * k
            x, y = r * math.cos(a), r * math.sin(a) * 0.7
            part('stem', cyl(0.004, 0.004, 0.05, seg=4, loc=(x, y, 0.025)), '#3C8A3A', root, outline=False)
            part('bloom', sphere(0.018, seg=8, rings=5, loc=(x, y, 0.055)), cols[k % len(cols)], root, outline=False)
            part('heart', sphere(0.007, seg=6, rings=4, loc=(x, y - 0.012, 0.06)), P['gold'], root, outline=False)
        return root
    return b


def build_haystack():
    root = empty('root')
    part('hay', sphere(0.14, seg=14, rings=10, cut=('above', 0.0), scale=(1, 1, 1.25)), '#E2C054', root)
    part('hay2', sphere(0.09, seg=12, rings=8, cut=('above', 0.0), scale=(1, 1, 1.2), loc=(0.15, -0.06, 0)), '#D6B248', root)
    part('fork', cyl(0.007, 0.007, 0.3, seg=5, rot=(0.3, 0.2, 0), loc=(-0.06, -0.08, 0.16)), P['wood'], root, outline=False)
    return root


def build_leafpile():
    root = empty('root')
    for k, (x, y, r, col) in enumerate(((0, 0, 0.09, '#E08A2E'), (0.08, 0.02, 0.07, '#C9582B'), (-0.07, 0.03, 0.07, '#F2B53A'), (0.02, -0.05, 0.06, '#D9752A'))):
        part('leafs', sphere(r, seg=10, rings=6, cut=('above', 0.0), scale=(1.3, 1, 0.7), loc=(x, y, 0)), col, root, smooth=False)
    part('rake', cyl(0.006, 0.006, 0.3, seg=5, rot=(0.35, -0.3, 0), loc=(0.12, 0.04, 0.14)), P['wood'], root, outline=False)
    return root


def build_applebasket():
    root = empty('root')
    part('basket', cyl(0.07, 0.085, 0.07, seg=14, loc=(0, 0, 0.035)), P['wood_light'], root)
    for k in range(6):
        a = 2 * math.pi * k / 6
        part('apple', sphere(0.025, seg=8, rings=6, loc=(0.04 * math.cos(a), 0.04 * math.sin(a), 0.075)), '#D33A2C' if k % 2 else '#E85A3A', root, outline=False)
    part('apple', sphere(0.025, seg=8, rings=6, loc=(0.0, 0.0, 0.09)), '#9BC34A', root, outline=False)
    part('fallen', sphere(0.024, seg=8, rings=6, loc=(0.12, -0.05, 0.024)), '#D33A2C', root, outline=False)
    return root


SEASON_SPOTS = {'square': (0.62, -0.18), 'left': (-1.62, 1.75), 'right': (1.72, 1.94), 'front': (0.42, -1.72)}
VIL_SEASONS = {  # 0.9: seasonal extras (the village shows those of the season the phone's date is in)
    'season-julgran': (build_julgran, SEASON_SPOTS['square'], 0),
    'season-snowman': (build_snowman, SEASON_SPOTS['front'], 10),
    'season-spring-left': (build_flowerbed((P['white'], '#8FB6F0', P['white'])), SEASON_SPOTS['left'], 0),
    'season-spring-right': (build_flowerbed((P['white'], '#8FB6F0', '#F5E26B')), SEASON_SPOTS['right'], 0),
    'season-summer-left': (build_flowerbed(('#E5484D', P['white'], '#F5C542')), SEASON_SPOTS['left'], 0),
    'season-summer-right': (build_flowerbed(('#B86BD9', P['white'], '#E5484D')), SEASON_SPOTS['right'], 0),
    'season-haystack': (build_haystack, SEASON_SPOTS['front'], -15),
    'season-leaves-left': (build_leafpile, SEASON_SPOTS['left'], 0),
    'season-leaves-right': (build_leafpile, SEASON_SPOTS['right'], 40),
    'season-apples': (build_applebasket, SEASON_SPOTS['front'], 0),
}


VIL_EXTRAS = {  # name: (builder, ground position, turn)
    **{f'shield-{e}': (lambda e=e: build_keep_shield(e), (0.3 + 0.15 * i, 0.58 * VS), 0) for i, e in enumerate(SHIELD_LOOKS)},
    'bauta': (build_bauta, (-1.9, 0.2 * VS), 15),
    'anvil': (build_anvil, (1.95, 0.45 * VS), -20),
    'dragonbanner': (build_dragonbanner, (-0.5, 2.15 * VS), 0),
    **{f'torch-{i}': (build_torch, xy, 0) for i, xy in enumerate(((-1.22, -0.38 * VS), (1.22, -0.38 * VS), (-0.45, 0.28 * VS), (0.45, 0.28 * VS)))},
    'bonfire': (build_bonfire, (0.55, -0.66 * VS), 0),
    'bunting': (build_bunting, (0.0, -0.38 * VS), 0),
    **VIL_SEASONS,
}
# The event decorations (DECOR) stand on the square, left of the statue, scaled down.
VIL_DECOR_AT = (-0.55, -0.66 * VS)


def vil_shot(name, rel):
    """Render the current scene twice: by day (without `night` parts) and the night lights (glowing parts only)."""
    objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objs:
        o.hide_render = bool(o.get('night'))
    tmp = os.path.join(TMP, 'village', f'{name}.png')
    render_to(tmp)
    day = crop_save(tmp, f'{rel}.webp')
    if not any(o.get('glow') for o in objs):
        return day, None
    for o in objs:
        o.hide_render = not o.get('glow')
    tmp = os.path.join(TMP, 'village', f'{name}-night.png')
    render_to(tmp)
    return day, crop_save(tmp, f'{rel}-night.webp')


VIL_BUILDERS = {
    'longhouse': build_longhouse, 'harbour': build_harbour, 'smithy': build_smithy, 'meadhall': build_meadhall,
    'runestone': build_runestone, 'temple': build_temple, 'shipwright': build_shipwright, 'jarl': build_jarl, 'statue': build_statue,
    'dwarfgate': build_dwarfgate,
}
VIL_PATH = [(0.98 * math.cos(2 * math.pi * k / 24), (-0.38 + 0.62 * math.sin(2 * math.pi * k / 24)) * VS) for k in range(24)]


# 0.9: the season the village ground is rendered for (None = spring/summer, 'winter' = snow, 'autumn').
VIL_SEASON = [None]
SEASON_GROUND = {
    None: {'meadow': '#6CBB48', 'patch': '#86CC5B', 'water': '#3F93C7', 'wave': '#7CC0E6', 'beach': '#E6CF98', 'path': '#D3CBB8', 'path2': '#CFC2A6', 'plot': '#B48A5A'},
    'winter': {'meadow': '#E9F1F6', 'patch': '#FFFFFF', 'water': '#4E8FB8', 'wave': '#A9D3EA', 'beach': '#DCE6EC', 'path': '#B9C3CC', 'path2': '#AEB8C2', 'plot': '#C9B79C'},
    'autumn': {'meadow': '#93AE45', 'patch': '#C7A63E', 'water': '#3A86B6', 'wave': '#78B6DC', 'beach': '#E0C68E', 'path': '#CDBFA3', 'path2': '#C6B596', 'plot': '#A97E50'},
}


def vil_tree(x, y, s, root):
    t = empty('tree', (x, y, 0))
    t.parent = root
    part('trunk', cyl(0.04 * s, 0.035 * s, 0.24 * s, seg=10, loc=(0, 0, 0.12 * s)), P['wood_dark'], t)
    season = VIL_SEASON[0]
    if season == 'autumn' and int(abs(x * 7 + y * 3)) % 2:  # every other tree is a birch in autumn colours
        part('trunk', cyl(0.035 * s, 0.03 * s, 0.3 * s, seg=10, loc=(0, 0, 0.3 * s)), P['birch'], t)
        for k, (dx, dz, r, col) in enumerate(((0, 0.55, 0.2, '#E08A2E'), (-0.1, 0.45, 0.14, '#F2B53A'), (0.11, 0.47, 0.15, '#C9582B'), (0.02, 0.7, 0.13, '#F2B53A'))):
            part('leaves', sphere(r * s, seg=12, rings=8, loc=(dx * s, 0, dz * s)), col, t)
        return
    cols = ('#2E6E42', '#3B8250', '#F1F6FA') if season == 'winter' else ('#2F7D3A', '#3C9445', '#4FAE52')
    for i, col in enumerate(cols):
        part('crown', cyl((0.21 - i * 0.05) * s, 0.0, 0.42 * s, seg=14, loc=(0, 0, (0.36 + i * 0.22) * s)), col, t, smooth=False)


def build_village_ground():
    root = empty('ground')
    G = SEASON_GROUND[VIL_SEASON[0]]
    part('meadow', box(scale=(9, 9, 0.1), loc=(0, VIL_SHORE + 4.5, -0.05)), G['meadow'], root, smooth=False, outline=False)
    part('water', box(scale=(9, 3, 0.1), loc=(0, VIL_SHORE - 1.6, -0.09)), G['water'], root, smooth=False, outline=False)
    part('beach', box(scale=(9, 0.28, 0.1), loc=(0, VIL_SHORE + 0.02, -0.06)), G['beach'], root, smooth=False, outline=False)
    for k in range(7):  # light wave lines
        x, y = -1.8 + k * 0.62, VIL_SHORE - 0.5 - (k % 3) * 0.38
        part('wave', box(scale=(0.3, 0.025, 0.01), loc=(x, y, -0.035)), G['wave'], root, smooth=False, outline=False)
    for x, y, rx, ry in ((-1.6, 1.4, 0.4, 0.22), (1.7, 1.55, 0.35, 0.2), (0.9, -0.7, 0.3, 0.16), (-1.0, -1.2, 0.35, 0.18), (0.5, 3.4, 0.5, 0.2)):
        flat(rx, ry, 0.0, G['patch'], root, loc=(x, y * VS))
    for x, y in VIL_PATH:  # the cobbled path round the square
        flat(0.09, 0.06, 0.0, G['path'], root, loc=(x, y), seg=12)
    for (x0, y0), (x1, y1) in (((0, 0.24), (0, 0.75)), ((0.9, -0.1), (1.35, 0.45)), ((-0.9, -0.1), (-1.35, 0.3)), ((0.7, -0.85), (1.1, -1.2)),
                               ((-0.6, -0.9), (-0.9, -1.75)), ((0, 1.35), (0, 2.4)), ((0.4, 1.4), (1.25, 2.0)), ((-0.4, 1.4), (-1.2, 1.85)),
                               ((-0.98, -0.42), (-1.3, -0.62))):  # 0.9: to Dvärgporten
        n = max(2, int(math.dist((x0, y0 * VS), (x1, y1 * VS)) / 0.16))
        for k in range(n + 1):
            u = k / n
            flat(0.07, 0.05, 0.0, G['path2'], root, loc=(x0 + (x1 - x0) * u, (y0 + (y1 - y0) * u) * VS), seg=10)
    for key, (x, y) in VIL_SLOTS.items():  # empty plots, dug and staked out
        if key == 'harbour':
            continue
        if key == 'dwarfgate':  # 0.9: a low rocky hill, where the gate will be cut into the rock
            gx, gy = x, y
            for dx, dy, r, sz in ((0, 0.32, 0.36, 0.32), (-0.34, 0.24, 0.26, 0.24), (0.3, 0.26, 0.24, 0.22), (0.05, 0.5, 0.3, 0.3)):
                part('hillrock', sphere(r, seg=10, rings=7, cut=('above', -0.02), scale=(1.2, 0.9, sz / r)), P['mine_rock'], root, smooth=False).location = (gx + dx, gy + dy, 0)
            continue
        flat(0.42 if key in ('longhouse', 'jarl', 'meadhall') else 0.32, 0.26, 0.002, G['plot'], root, loc=(x, y + 0.05))
        for sx in (-1, 1):
            part('stake', cyl(0.015, 0.01, 0.12, seg=6, loc=(x + sx * 0.3, y - 0.12, 0.06)), P['wood'], root, outline=False)
    for x, y, s in ((-1.95, 2.9, 1.1), (-1.7, 3.3, 1.3), (1.95, 3.0, 1.2), (2.0, 1.4, 1.0), (-2.0, 0.9, 1.1), (1.95, -0.3, 0.9),
                    (0.75, 3.35, 1.0), (-0.7, 3.4, 1.15), (2.0, 2.2, 0.9), (-2.0, 1.8, 0.9),
                    (-1.25, 3.75, 1.2), (0.15, 3.8, 1.3), (1.4, 3.7, 1.1), (2.05, 3.85, 1.2), (-2.05, 3.85, 1.3), (-0.55, 4.05, 1.2), (0.9, 4.1, 1.3)):
        vil_tree(x, y * VS, s, root)
    for x, y, s in ((-0.3, -1.6, 0.8), (1.9, -1.6, 0.9), (-1.85, -1.55, 0.8)):
        r = empty('rock', (x, y * VS, 0))
        r.parent = root
        part('rock', sphere(0.2 * s, seg=9, rings=6, cut=('above', -0.02), scale=(1.15, 0.9, 0.62)), '#8E9196', r, smooth=False)
    return root


def crop_save(tmp, rel):
    """Crop a full-frame render to its visible pixels; returns the box in logical px (half size)."""
    img = bpy.data.images.load(tmp)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    px = px.reshape(h, w, 4)
    rows = np.where(px[..., 3].max(axis=1) > 0.02)[0]
    cols = np.where(px[..., 3].max(axis=0) > 0.02)[0]
    r0, r1 = max(0, rows.min() - 2), min(h - 1, rows.max() + 2)
    c0, c1 = max(0, cols.min() - 2), min(w - 1, cols.max() + 2)
    r0 -= r0 % 2; c0 -= c0 % 2  # even edges keep the half-size box exact
    r1 += (r1 - r0 + 1) % 2; c1 += (c1 - c0 + 1) % 2
    r1, c1 = min(h - 1, r1), min(w - 1, c1)
    sub = px[r0:r1 + 1, c0:c1 + 1]
    out = bpy.data.images.new('crop', sub.shape[1], sub.shape[0], alpha=True)
    out.pixels.foreach_set(sub.ravel())
    save_image(out, os.path.join(PUBLIC, rel))
    bpy.data.images.remove(out)
    top = h - 1 - r1  # Blender rows run bottom-up
    return {'image': rel, 'x': c0 / 2, 'y': top / 2, 'width': sub.shape[1] / 2, 'height': sub.shape[0] / 2}


def render_village(manifest):
    out = {'width': VIL_W // 2, 'height': VIL_H // 2, 'buildings': {}, 'slots': {}, 'lights': {}, 'extras': {}}
    out['grounds'] = {}
    for season in ('winter', 'autumn', None):  # 0.9: the ground in winter (snow) and autumn; the default last
        VIL_SEASON[0] = season
        reset_scene()
        OUTLINE_W[0] = 0.012
        build_village_ground()
        cam = vil_camera()
        name = f'ground-{season}' if season else 'ground'
        tmp = os.path.join(TMP, 'village', f'{name}.png')
        render_to(tmp)
        rel = f'assets/village/{name}.webp'
        pack([tmp], VIL_W, VIL_H, 1, os.path.join(PUBLIC, rel))
        if season:
            out['grounds'][season] = rel
    out['ground'] = rel
    out['path'] = [list(anchor(cam, (x, y, 0))) for x, y in VIL_PATH]
    for key, (x, y) in VIL_SLOTS.items():
        gy = VIL_SHORE - 0.4 if key == 'harbour' else y
        out['slots'][key] = list(anchor(cam, (x, gy, 0)))
    # a villager is as tall as the longhouse wall and a bit: the character frame (1.7 units) at 0.3
    out['villager'] = round(1.7 * 0.3 / (VIL_ORTHO * VIL_W / VIL_H), 4)
    for key, build in VIL_BUILDERS.items():
        frames, lights = [], []
        for lv in (1, 2, 3):
            reset_scene()
            OUTLINE_W[0] = 0.012
            root = build(lv)
            root.location = (*VIL_SLOTS[key], 0)
            root.rotation_euler.z = math.radians(VIL_TURN[key])
            vil_camera()
            day, night = vil_shot(f'{key}-{lv}', f'assets/village/{key}-{lv}')
            frames.append(day)
            lights.append(night)
        out['buildings'][key] = frames
        out['lights'][key] = lights
        print(f'[viking-loot] rendered village {key}')
    # 0.9: keepsakes, torches, the feast and the event decorations, each with its ground point for the stacking order
    jobs = [(k, b, xy, turn, 1.0) for k, (b, xy, turn) in VIL_EXTRAS.items()] + \
           [(f'decor-{k}', b, VIL_DECOR_AT, -22, 0.36) for k, b in DECOR.items()]
    for key, build, (x, y), turn, scale in jobs:
        reset_scene()
        OUTLINE_W[0] = 0.012
        root = build()
        root.location = (x, y, 0)
        root.rotation_euler.z = math.radians(turn)
        root.scale = (scale, scale, scale)
        cam = vil_camera()
        day, night = vil_shot(key, f'assets/village/{key}')
        out['extras'][key] = {**day, 'slot': list(anchor(cam, (x, y, 0))), 'night': night}
        print(f'[viking-loot] rendered village {key}')
    manifest['village'] = out


ICON_BG = '#193a4b'  # same sea blue as the game background / manifest


def render_icons():
    """App icons for the PWA: Ragnar's head on a sea-blue square (PNG, opaque)."""
    reset_scene()
    OUTLINE_W[0] = 0.013
    rig = build_viking('ragnar', 'red')
    pose_viking(rig, 'idle', 0)
    rig['root'].rotation_euler.z = math.radians(12)
    def srgb(h):
        h = h.lstrip('#')
        return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)
    edge, centre = srgb(ICON_BG), srgb('#2f6a82')
    # (file, size, ortho scale): maskable icons keep the head inside the central 80 % safe zone
    jobs = [('icon-192.png', 192, 1.15), ('icon-512.png', 512, 1.15), ('icon-maskable-512.png', 512, 1.6),
            ('apple-touch-icon.png', 180, 1.25)]
    for name, size, ortho in jobs:
        for o in [o for o in bpy.data.objects if o.type == 'CAMERA']:
            bpy.data.objects.remove(o)
        camera((0, 0, 0.9), ortho, (size, size), elev=8)
        tmp = os.path.join(TMP, 'icons', name)
        render_to(tmp)
        img = bpy.data.images.load(tmp)
        px = np.empty(size * size * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(size, size, 4)
        a = px[..., 3:4]
        yy, xx = np.mgrid[0:size, 0:size] / (size - 1) - 0.5  # radial glow behind the head
        t = np.clip(np.sqrt(xx ** 2 + yy ** 2) / 0.7, 0, 1)[..., None]
        bg = centre * (1 - t) + edge * t
        out_px = np.ones_like(px)
        out_px[..., :3] = px[..., :3] * a + bg * (1 - a)
        bpy.data.images.remove(img)
        out = bpy.data.images.new('icon', size, size, alpha=True)
        out.pixels.foreach_set(out_px.ravel())
        save_image(out, os.path.join(PUBLIC, 'icons', name))
        bpy.data.images.remove(out)


def write_manifest(manifest):
    os.makedirs(os.path.dirname(MANIFEST_JSON), exist_ok=True)
    with open(MANIFEST_JSON, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, indent=2)
    body = json.dumps(manifest, indent=2)
    ts = ('// Generated by art-source/blender/render_assets.py – do not edit by hand.\n'
          'import type { AssetManifest } from \'./assets\'\n\n'
          f'export const MANIFEST: AssetManifest = {body}\n')
    with open(MANIFEST_TS, 'w', encoding='utf-8') as f:
        f.write(ts)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    want = set(argv) or {*CHARACTERS, 'loot', 'ship', 'cosmetics', 'decor', 'boats', 'island', 'island-snow', 'island-lava', 'island-gold', 'island-mist', 'island-mountain', 'island-mine', 'raven', 'bosses', 'village'}
    if 'harald' in want:
        want |= {'harald-red', 'harald-blue', 'harald-yellow'}
    if 'dwarf' in want:
        want |= {'dwarf-red', 'dwarf-blue', 'dwarf-yellow'}
    manifest = {'vikings': {}, 'loot': None, 'ship': None, 'island': None}
    if os.path.exists(MANIFEST_JSON):  # keep entries for subjects not re-rendered this run
        with open(MANIFEST_JSON, encoding='utf-8') as f:
            manifest.update(json.load(f))
    for key in CHARACTERS:
        if key in want:
            render_viking(key, manifest)
            print(f'[viking-loot] rendered {key}')
    if 'loot' in want:
        render_loot(manifest)
        print('[viking-loot] rendered loot')
    if 'ship' in want:
        render_ship(manifest)
        print('[viking-loot] rendered ship')
    if 'decor' in want:
        render_decor(manifest)
    cos_keys = {k for k in want if k in SAILS or k in SHIELDS}
    if 'cosmetics' in want or cos_keys:
        render_cosmetics(manifest, None if 'cosmetics' in want else cos_keys)
        print('[viking-loot] rendered cosmetics')
    if 'boats' in want:
        render_boats(manifest)
        print('[viking-loot] rendered boats')
    if 'island' in want:
        render_island(manifest)
        print('[viking-loot] rendered island')
    if 'island-snow' in want:
        render_island(manifest, snow=True)
        print('[viking-loot] rendered snowy island')
    if 'island-lava' in want:
        render_island(manifest, lava=True)
        print('[viking-loot] rendered lava island')
    if 'island-gold' in want:
        render_island(manifest, gold=True)
        print('[viking-loot] rendered Asgård island')
    if 'island-mist' in want:
        render_island(manifest, mist=True)
        print('[viking-loot] rendered Niflheim island')
    if 'island-mountain' in want:
        render_island(manifest, mountain=True)
        print('[viking-loot] rendered Jotunheim island')
    if 'island-mine' in want:
        render_island(manifest, mine=True)
        print('[viking-loot] rendered Svartalfheim island')
    if 'village' in want:
        render_village(manifest)
        print('[viking-loot] rendered village')
    if 'raven' in want:
        render_raven(manifest)
        print('[viking-loot] rendered raven')
    for key in BOSS_BUILDERS:
        if key in want or 'bosses' in want:
            render_boss(key, manifest)
            print(f'[viking-loot] rendered boss {key}')
    if 'icons' in want and argv:  # only on request: icons are not part of the game manifest
        render_icons()
        print('[viking-loot] rendered icons')
    write_manifest(manifest)
    print('[viking-loot] done')


main()

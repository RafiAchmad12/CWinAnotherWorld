"""Data-driven 2D Game Studio Skeletal Rig, Analytic 2-Bone IK, and Action Solver."""

from __future__ import annotations

import json
import math
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from studio.character import AccessoryChainSpec, CharacterPack, load_character

ROOT = Path(__file__).resolve().parent.parent
Vec2 = Tuple[float, float]


@dataclass
class ActionSpec:
    id: str
    description: str
    sheet_layout: Tuple[int, int]
    loop: bool
    handoff_loop_to: str
    loop_handoff_frame: int
    loop_wave_cycles: int
    segments: Dict[str, Dict]
    keyframes: List[Dict]


@dataclass
class RigFrame:
    frame_index: int
    phase: str
    duration_ms: int
    speed_t: float
    lean_deg: float
    torso_pose: str
    head_pose: str
    boot_pose_l: str
    boot_pose_r: str
    footstep_event: Optional[str]
    joints: Dict[str, Vec2]
    scarf_chain: List[Vec2]
    hurtbox: Tuple[int, int, int, int]


STANDARD_BONES: List[List[str]] = [
    ["root", "pelvis"],
    ["pelvis", "spine"],
    ["spine", "chest"],
    ["chest", "neck"],
    ["neck", "head"],
    ["chest", "shoulder_l"],
    ["shoulder_l", "elbow_l"],
    ["elbow_l", "wrist_l"],
    ["chest", "shoulder_r"],
    ["shoulder_r", "elbow_r"],
    ["elbow_r", "wrist_r"],
    ["pelvis", "hip_l"],
    ["hip_l", "knee_l"],
    ["knee_l", "ankle_l"],
    ["pelvis", "hip_r"],
    ["hip_r", "knee_r"],
    ["knee_r", "ankle_r"],
]


def list_actions(root: Path = ROOT) -> List[str]:
    """Return sorted action IDs available under actions/."""
    actions_dir = root / "actions"
    if not actions_dir.exists():
        return []
    return sorted(p.stem for p in actions_dir.glob("*.json"))


def load_action(action_id: str, root: Path = ROOT) -> ActionSpec:
    """Load an action keyframe specification from actions/<action_id>.json."""
    action_path = root / "actions" / f"{action_id}.json"
    if not action_path.exists():
        raise FileNotFoundError(f"Action definition not found: {action_path}")
    data = json.loads(action_path.read_text(encoding="utf-8"))
    layout = data.get("sheet_layout", {"cols": 4, "rows": 4})
    return ActionSpec(
        id=str(data.get("id", action_id)),
        description=str(data.get("description", "")),
        sheet_layout=(int(layout["cols"]), int(layout["rows"])),
        loop=bool(data.get("loop", False)),
        handoff_loop_to=str(data.get("handoff_loop_to", action_id)),
        loop_handoff_frame=int(data.get("loop_handoff_frame", 0)),
        loop_wave_cycles=int(data.get("loop_wave_cycles", 3)),
        segments=dict(data.get("segments", {})),
        keyframes=list(data["keyframes"]),
    )


def solve_two_bone_ik(
    origin: Vec2,
    target: Vec2,
    len1: float,
    len2: float,
    bend_sign: float = 1.0,
) -> Tuple[Vec2, Vec2]:
    """Analytic 2-bone IK solver returning (mid_joint, clamped_end_effector)."""
    ox, oy = origin
    tx, ty = target
    dx = tx - ox
    dy = ty - oy
    dist = math.hypot(dx, dy)
    min_d = abs(len1 - len2) + 0.5
    max_d = (len1 + len2) - 0.12
    clamped = max(min_d, min(max_d, dist))

    if dist < 1e-5:
        ux, uy = 0.0, 1.0
    else:
        ux, uy = dx / dist, dy / dist

    end_x = ox + ux * clamped
    end_y = oy + uy * clamped

    cos_a = (len1 * len1 + clamped * clamped - len2 * len2) / (2.0 * len1 * clamped)
    cos_a = max(-1.0, min(1.0, cos_a))
    sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

    px = uy * bend_sign
    py = -ux * bend_sign

    mid_x = ox + (ux * cos_a + px * sin_a) * len1
    mid_y = oy + (uy * cos_a + py * sin_a) * len1
    return (mid_x, mid_y), (end_x, end_y)


def _arm_fk(
    shoulder: Vec2,
    upper_angle_deg: float,
    elbow_bend_deg: float,
    upper_len: float,
    fore_len: float,
) -> Tuple[Vec2, Vec2]:
    """Forward kinematics for arm: 0 deg = down, +angle = forward (+x), +bend = flexes elbow forward."""
    a1 = math.radians(upper_angle_deg)
    elbow = (
        shoulder[0] + math.sin(a1) * upper_len,
        shoulder[1] + math.cos(a1) * upper_len,
    )
    a2 = math.radians(upper_angle_deg + elbow_bend_deg)
    wrist = (
        elbow[0] + math.sin(a2) * fore_len,
        elbow[1] + math.cos(a2) * fore_len,
    )
    return elbow, wrist


def _build_accessory_chain(
    neck: Vec2,
    speed_t: float,
    phase_rad: float,
    spec: Optional[AccessoryChainSpec],
) -> List[Vec2]:
    """Generate trailing secondary-motion cloth/scarf chain from neck collar."""
    if spec is None or not spec.enabled:
        return []
    nx, ny = neck
    node_count = len(spec.radii)
    seg_len = 2.3 + 1.5 * speed_t
    drape_factor = max(0.0, 1.0 - speed_t) ** 1.25
    base_angle_deg = spec.base_drape_deg * drape_factor
    wave_amp_deg = 5.0 + 19.0 * (speed_t ** 1.1)

    chain: List[Vec2] = [(nx + spec.anchor_offset[0], ny + spec.anchor_offset[1])]
    cx, cy = chain[0]
    for i in range(1, node_count):
        wave = math.sin(phase_rad - i * 1.1) * wave_amp_deg
        ang_deg = base_angle_deg * (0.95 if i <= 2 else 0.72) + wave
        if speed_t < 0.45:
            ang_deg = max(spec.min_walk_angle_deg, ang_deg)
        rad = math.radians(ang_deg)
        cx -= math.cos(rad) * seg_len
        cy += math.sin(rad) * seg_len
        chain.append((cx, cy))
    return chain


def _resolve_stamp_pose(requested: Optional[str], available: Dict[str, object], fallback_order: List[str]) -> str:
    if requested and requested in available:
        return requested
    for cand in fallback_order:
        if cand in available:
            return cand
    return next(iter(available.keys()))


def build_rig_frames(character: CharacterPack, action: ActionSpec) -> List[RigFrame]:
    """Solve skeletal joints, IK limbs, and secondary cloth for any CharacterPack + ActionSpec."""
    props = character.proportions
    thigh_len = float(props["thigh_len"])
    shin_len = float(props["shin_len"])
    upper_arm_len = float(props["upper_arm_len"])
    forearm_len = float(props["forearm_len"])
    spine_len = float(props["spine_len"])
    chest_len = float(props["chest_len"])
    neck_len = float(props["neck_len"])
    head_offset_y = float(props["head_offset_y"])

    hip_l_off = props["hip_l_offset"]
    hip_r_off = props["hip_r_offset"]
    sh_l_off = props["shoulder_l_offset"]
    sh_r_off = props["shoulder_r_offset"]
    pivot_x, pivot_y = float(character.pivot_px[0]), float(character.pivot_px[1])

    frames: List[RigFrame] = []
    for idx, kf in enumerate(action.keyframes):
        lean_deg = float(kf["lean_deg"])
        speed_t = float(kf["speed_t"])
        px, py = float(kf["pelvis"][0]), float(kf["pelvis"][1])
        ankle_l_tgt = (float(kf["ankle_l"][0]), float(kf["ankle_l"][1]))
        ankle_r_tgt = (float(kf["ankle_r"][0]), float(kf["ankle_r"][1]))

        lean_rad = math.radians(lean_deg)
        spine = (px + math.sin(lean_rad) * spine_len, py - math.cos(lean_rad) * spine_len)
        chest = (px + math.sin(lean_rad) * chest_len, py - math.cos(lean_rad) * chest_len)
        neck = (px + math.sin(lean_rad) * neck_len, py - math.cos(lean_rad) * neck_len)
        head_center = (neck[0] + math.sin(lean_rad * 0.4) * 2.5, neck[1] + head_offset_y)

        hip_l = (px + float(hip_l_off[0]), py + float(hip_l_off[1]))
        hip_r = (px + float(hip_r_off[0]), py + float(hip_r_off[1]))
        shoulder_l = (chest[0] + float(sh_l_off[0]), chest[1] + float(sh_l_off[1]))
        shoulder_r = (chest[0] + float(sh_r_off[0]), chest[1] + float(sh_r_off[1]))

        knee_l, ankle_l = solve_two_bone_ik(hip_l, ankle_l_tgt, thigh_len, shin_len, bend_sign=1.0)
        knee_r, ankle_r = solve_two_bone_ik(hip_r, ankle_r_tgt, thigh_len, shin_len, bend_sign=1.0)

        elbow_l, wrist_l = _arm_fk(
            shoulder_l, float(kf["arm_l_ang"]), float(kf["arm_l_bend"]), upper_arm_len, forearm_len
        )
        elbow_r, wrist_r = _arm_fk(
            shoulder_r, float(kf["arm_r_ang"]), float(kf["arm_r_bend"]), upper_arm_len, forearm_len
        )

        auto_torso = "upright" if lean_deg < 11.5 else ("jog" if lean_deg < 20.5 else "sprint")
        auto_head = "sprint" if lean_deg >= 15.0 else "upright"
        torso_pose = _resolve_stamp_pose(kf.get("torso_pose"), character.stamps.torsos, [auto_torso, "upright"])
        head_pose = _resolve_stamp_pose(kf.get("head_pose"), character.stamps.heads, [auto_head, "upright"])
        boot_l = _resolve_stamp_pose(kf.get("boot_l"), character.stamps.boots, ["flat"])
        boot_r = _resolve_stamp_pose(kf.get("boot_r"), character.stamps.boots, ["flat"])

        total_frames = max(1, len(action.keyframes))
        if action.loop and action.loop_handoff_frame == 0:
            # Periodic cloth phase ensures zero discontinuity between last frame and frame 0
            phase_rad = (2.0 * math.pi * action.loop_wave_cycles * idx) / total_frames
        else:
            phase_rad = idx * 0.95

        scarf_chain = _build_accessory_chain(
            neck, speed_t, phase_rad=phase_rad, spec=character.accessory_chain
        )

        joints: Dict[str, Vec2] = {
            "root": (pivot_x, pivot_y),
            "pelvis": (round(px, 2), round(py, 2)),
            "spine": (round(spine[0], 2), round(spine[1], 2)),
            "chest": (round(chest[0], 2), round(chest[1], 2)),
            "neck": (round(neck[0], 2), round(neck[1], 2)),
            "head": (round(head_center[0], 2), round(head_center[1], 2)),
            "shoulder_l": (round(shoulder_l[0], 2), round(shoulder_l[1], 2)),
            "elbow_l": (round(elbow_l[0], 2), round(elbow_l[1], 2)),
            "wrist_l": (round(wrist_l[0], 2), round(wrist_l[1], 2)),
            "shoulder_r": (round(shoulder_r[0], 2), round(shoulder_r[1], 2)),
            "elbow_r": (round(elbow_r[0], 2), round(elbow_r[1], 2)),
            "wrist_r": (round(wrist_r[0], 2), round(wrist_r[1], 2)),
            "hip_l": (round(hip_l[0], 2), round(hip_l[1], 2)),
            "knee_l": (round(knee_l[0], 2), round(knee_l[1], 2)),
            "ankle_l": (round(ankle_l[0], 2), round(ankle_l[1], 2)),
            "hip_r": (round(hip_r[0], 2), round(hip_r[1], 2)),
            "knee_r": (round(knee_r[0], 2), round(knee_r[1], 2)),
            "ankle_r": (round(ankle_r[0], 2), round(ankle_r[1], 2)),
        }

        hx = int(round(px - 7))
        hy = int(round(head_center[1] - 6))
        hurtbox = (hx, hy, 16, int(round(pivot_y - 1 - hy)))

        frames.append(
            RigFrame(
                frame_index=idx,
                phase=str(kf["phase"]),
                duration_ms=int(kf["duration_ms"]),
                speed_t=speed_t,
                lean_deg=lean_deg,
                torso_pose=torso_pose,
                head_pose=head_pose,
                boot_pose_l=boot_l,
                boot_pose_r=boot_r,
                footstep_event=kf.get("footstep_event"),
                joints=joints,
                scarf_chain=[(round(x, 2), round(y, 2)) for x, y in scarf_chain],
                hurtbox=hurtbox,
            )
        )
    return frames


def generate_walk_to_run_rig() -> List[RigFrame]:
    """Backward-compatible helper returning bald_mascot walk_to_run rig frames."""
    return build_rig_frames(load_character("bald_mascot"), load_action("walk_to_run"))


def rig_frames_to_dict(frames: List[RigFrame]) -> List[Dict]:
    return [asdict(f) for f in frames]

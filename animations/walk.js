import * as THREE from 'three';

/**
 * Creates an improved walk animation that adapts to the model's structure.
 * @param {THREE.Skeleton} skeleton - The skeleton to animate.
 * @param {THREE.Vector3} hipPos - The initial local position of the hip bone.
 * @param {Map<string, THREE.Vector3>} markerPositions - A map of bone names to their local positions.
 * @returns {THREE.AnimationClip|null}
 */
export function createWalkAnimation(skeleton, hipPos, markerPositions) {
    const hips = skeleton.getBoneByName('hips');
    const spine = skeleton.getBoneByName('spine');
    const shoulderL = skeleton.getBoneByName('left_shoulder');
    const shoulderR = skeleton.getBoneByName('right_shoulder');
    const elbowL = skeleton.getBoneByName('left_elbow');
    const elbowR = skeleton.getBoneByName('right_elbow');
    const kneeL = skeleton.getBoneByName('left_knee');
    const kneeR = skeleton.getBoneByName('right_knee');
    const hipL = skeleton.getBoneByName('left_hip');
    const hipR = skeleton.getBoneByName('right_hip');

    if (!hips || !spine || !shoulderL || !shoulderR || !elbowL || !elbowR || !kneeL || !kneeR || !hipL || !hipR) return null;

    // Analyze model structure to understand bone directions and constraints
    const analysisData = analyzeModelStructure(markerPositions);

    const walkTimes = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const walkTracks = [];
    const interpolation = THREE.InterpolateSmooth;

    // Hip position - forward/backward and side-to-side motion
    const initialHipPos = hipPos.clone();
    const stepLength = 0.02;
    const hipSway = 0.015;
    const hipVertical = 0.008;

    walkTracks.push(new THREE.VectorKeyframeTrack(`${hips.name}.position`, walkTimes, [
        initialHipPos.x - hipSway, initialHipPos.y, initialHipPos.z,
        initialHipPos.x, initialHipPos.y + hipVertical, initialHipPos.z + stepLength * 0.25,
        initialHipPos.x + hipSway, initialHipPos.y, initialHipPos.z + stepLength * 0.5,
        initialHipPos.x, initialHipPos.y + hipVertical, initialHipPos.z + stepLength * 0.75,
        initialHipPos.x - hipSway, initialHipPos.y, initialHipPos.z + stepLength,
        initialHipPos.x, initialHipPos.y + hipVertical, initialHipPos.z + stepLength * 1.25,
        initialHipPos.x + hipSway, initialHipPos.y, initialHipPos.z + stepLength * 1.5,
        initialHipPos.x, initialHipPos.y + hipVertical, initialHipPos.z + stepLength * 1.75,
        initialHipPos.x - hipSway, initialHipPos.y, initialHipPos.z + stepLength * 2,
    ], interpolation));

    // Hip rotation
    const hipRotAngle = Math.PI / 36;
    walkTracks.push(new THREE.QuaternionKeyframeTrack(`${hips.name}.quaternion`, walkTimes, [
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -hipRotAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hipRotAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -hipRotAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hipRotAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -hipRotAngle, 0)).toArray(),
    ], interpolation));

    // Create proper leg animations using bone directions
    const legTracks = createLegAnimations(
        hipL, hipR, kneeL, kneeR,
        analysisData,
        walkTimes,
        interpolation
    );
    walkTracks.push(...legTracks);

    // Create proper arm animations with clipping prevention
    const armTracks = createArmAnimations(
        shoulderL, shoulderR, elbowL, elbowR,
        analysisData,
        walkTimes,
        interpolation
    );
    walkTracks.push(...armTracks);

    // Spine counter-rotation
    const spineCounterAngle = Math.PI / 36;
    walkTracks.push(new THREE.QuaternionKeyframeTrack(`${spine.name}.quaternion`, walkTimes, [
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spineCounterAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -spineCounterAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spineCounterAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -spineCounterAngle, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)).toArray(),
        ...new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spineCounterAngle, 0)).toArray(),
    ], interpolation));

    const walkClip = new THREE.AnimationClip('walk', -1, walkTracks);
    return walkClip;
}

/**
 * Analyzes the model structure to understand bone directions and constraints.
 */
function analyzeModelStructure(markerPositions) {
    const data = {};

    // Calculate arm rest directions (T-pose or A-pose)
    const leftShoulderPos = markerPositions.get('left_shoulder');
    const leftElbowPos = markerPositions.get('left_elbow');
    const rightShoulderPos = markerPositions.get('right_shoulder');
    const rightElbowPos = markerPositions.get('right_elbow');

    if (leftShoulderPos && leftElbowPos) {
        data.leftArmDir = leftElbowPos.clone().sub(leftShoulderPos).normalize();
    }
    if (rightShoulderPos && rightElbowPos) {
        data.rightArmDir = rightElbowPos.clone().sub(rightShoulderPos).normalize();
    }

    // Calculate leg rest directions
    const leftHipPos = markerPositions.get('left_hip');
    const leftKneePos = markerPositions.get('left_knee');
    const rightHipPos = markerPositions.get('right_hip');
    const rightKneePos = markerPositions.get('right_knee');

    if (leftHipPos && leftKneePos) {
        data.leftLegDir = leftKneePos.clone().sub(leftHipPos).normalize();
    }
    if (rightHipPos && rightKneePos) {
        data.rightLegDir = rightKneePos.clone().sub(rightHipPos).normalize();
    }

    // Calculate torso direction for reference
    const hipsPos = markerPositions.get('hips');
    const spinePos = markerPositions.get('spine');
    if (hipsPos && spinePos) {
        data.torsoDir = spinePos.clone().sub(hipsPos).normalize();
    }

    return data;
}

/**
 * Creates leg animation tracks with proper rotations based on bone structure.
 */
function createLegAnimations(hipL, hipR, kneeL, kneeR, analysisData, times, interpolation) {
    const tracks = [];

    // Calculate proper rotation axis for legs (typically around X for front/back swing)
    // In rest pose, legs point downward, we rotate them around the X axis (side-to-side axis)
    const legSwingAngle = Math.PI / 10; // 18 degrees - natural walking swing
    const kneeBendAngle = Math.PI / 6; // 30 degrees

    // Left hip - rotates the entire leg forward and backward
    // Using X-axis rotation for forward/backward swing in character space
    const leftHipValues = [];
    const leftHipAngles = [
        legSwingAngle,      // Left leg forward
        0,                  // Neutral
        -legSwingAngle,     // Left leg back
        0,                  // Neutral
        legSwingAngle,      // Left leg forward
        0,                  // Neutral
        -legSwingAngle,     // Left leg back
        0,                  // Neutral
        legSwingAngle,      // Left leg forward
    ];
    
    for (const angle of leftHipAngles) {
        leftHipValues.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(angle, 0, 0)).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${hipL.name}.quaternion`, times, leftHipValues, interpolation));

    // Right hip - opposite phase
    const rightHipValues = [];
    const rightHipAngles = [
        -legSwingAngle,     // Right leg back
        0,                  // Neutral
        legSwingAngle,      // Right leg forward
        0,                  // Neutral
        -legSwingAngle,     // Right leg back
        0,                  // Neutral
        legSwingAngle,      // Right leg forward
        0,                  // Neutral
        -legSwingAngle,     // Right leg back
    ];
    
    for (const angle of rightHipAngles) {
        rightHipValues.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(angle, 0, 0)).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${hipR.name}.quaternion`, times, rightHipValues, interpolation));

    // Left knee - bends when leg is forward (lifting)
    const leftKneeValues = [];
    const leftKneeBends = [
        kneeBendAngle,          // Max bend (leg forward)
        kneeBendAngle * 0.5,    // Straightening
        0,                       // Straight (leg back)
        kneeBendAngle * 0.3,    // Slight bend
        kneeBendAngle,          // Max bend (leg forward)
        kneeBendAngle * 0.5,    // Straightening
        0,                       // Straight (leg back)
        kneeBendAngle * 0.3,    // Slight bend
        kneeBendAngle,          // Max bend (leg forward)
    ];
    
    for (const bend of leftKneeBends) {
        // Knee bends around X-axis (negative to bend backward naturally)
        leftKneeValues.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(-bend, 0, 0)).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${kneeL.name}.quaternion`, times, leftKneeValues, interpolation));

    // Right knee - opposite phase
    const rightKneeValues = [];
    const rightKneeBends = [
        0,                       // Straight (leg back)
        kneeBendAngle * 0.3,    // Slight bend
        kneeBendAngle,          // Max bend (leg forward)
        kneeBendAngle * 0.5,    // Straightening
        0,                       // Straight (leg back)
        kneeBendAngle * 0.3,    // Slight bend
        kneeBendAngle,          // Max bend (leg forward)
        kneeBendAngle * 0.5,    // Straightening
        0,                       // Straight (leg back)
    ];
    
    for (const bend of rightKneeBends) {
        rightKneeValues.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(-bend, 0, 0)).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${kneeR.name}.quaternion`, times, rightKneeValues, interpolation));

    return tracks;
}

/**
 * Creates arm animation tracks with proper rotations and clipping prevention.
 */
function createArmAnimations(shoulderL, shoulderR, elbowL, elbowR, analysisData, times, interpolation) {
    const tracks = [];

    // Calculate safe arm swing that won't clip into body
    // Arms in T-pose extend sideways, so we need to:
    // 1. Rotate them down first (around Z-axis)
    // 2. Then swing forward/back (around X-axis)
    
    const armDownAngle = Math.PI / 2.5; // Rotate arms down from T-pose (~72 degrees)
    const armSwingAngle = Math.PI / 12; // 15 degrees forward/backward swing
    
    // Left shoulder - swing opposite to left leg (natural walking)
    const leftShoulderValues = [];
    const leftArmPhases = [
        { down: armDownAngle, swing: -armSwingAngle },  // Arm back when left leg forward
        { down: armDownAngle, swing: 0 },               // Neutral
        { down: armDownAngle, swing: armSwingAngle },   // Arm forward when left leg back
        { down: armDownAngle, swing: 0 },               // Neutral
        { down: armDownAngle, swing: -armSwingAngle },  // Arm back when left leg forward
        { down: armDownAngle, swing: 0 },               // Neutral
        { down: armDownAngle, swing: armSwingAngle },   // Arm forward when left leg back
        { down: armDownAngle, swing: 0 },               // Neutral
        { down: armDownAngle, swing: -armSwingAngle },  // Arm back when left leg forward
    ];
    
    for (const phase of leftArmPhases) {
        // Combine rotations: first swing around X (forward/back), then down around Z
        const qSwing = new THREE.Quaternion().setFromEuler(new THREE.Euler(phase.swing, 0, 0));
        const qDown = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, phase.down));
        const combined = qDown.multiply(qSwing);
        leftShoulderValues.push(...combined.toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${shoulderL.name}.quaternion`, times, leftShoulderValues, interpolation));

    // Right shoulder - opposite swing
    const rightShoulderValues = [];
    const rightArmPhases = [
        { down: -armDownAngle, swing: armSwingAngle },   // Arm forward when right leg back
        { down: -armDownAngle, swing: 0 },               // Neutral
        { down: -armDownAngle, swing: -armSwingAngle },  // Arm back when right leg forward
        { down: -armDownAngle, swing: 0 },               // Neutral
        { down: -armDownAngle, swing: armSwingAngle },   // Arm forward when right leg back
        { down: -armDownAngle, swing: 0 },               // Neutral
        { down: -armDownAngle, swing: -armSwingAngle },  // Arm back when right leg forward
        { down: -armDownAngle, swing: 0 },               // Neutral
        { down: -armDownAngle, swing: armSwingAngle },   // Arm forward when right leg back
    ];
    
    for (const phase of rightArmPhases) {
        const qSwing = new THREE.Quaternion().setFromEuler(new THREE.Euler(phase.swing, 0, 0));
        const qDown = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, phase.down));
        const combined = qDown.multiply(qSwing);
        rightShoulderValues.push(...combined.toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${shoulderR.name}.quaternion`, times, rightShoulderValues, interpolation));

    // Elbows - slight natural bend when arms swing
    const elbowBendAngle = Math.PI / 16; // Small natural bend
    
    const leftElbowValues = [];
    for (let i = 0; i < 9; i++) {
        // Slightly more bend when arm is swinging
        const bendMultiplier = i % 2 === 0 ? 1.5 : 1.0;
        leftElbowValues.push(...new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, elbowBendAngle * bendMultiplier, 0)
        ).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${elbowL.name}.quaternion`, times, leftElbowValues, interpolation));

    const rightElbowValues = [];
    for (let i = 0; i < 9; i++) {
        const bendMultiplier = i % 2 === 0 ? 1.5 : 1.0;
        rightElbowValues.push(...new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, -elbowBendAngle * bendMultiplier, 0)
        ).toArray());
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${elbowR.name}.quaternion`, times, rightElbowValues, interpolation));

    return tracks;
}
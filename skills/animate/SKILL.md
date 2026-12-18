---
name: animate
description: Author or refine procedural character motion with @drawcall/animate on Three.js rigs, including human and creature movement, hair and clothing, acting, facial expressions, lip sync and contact.
---

### Make the action readable

For power from rest, try moving the whole body opposite the intended motion to make room to accelerate. A deeper, slower windup suggests more weight. Let the supporting legs finish pushing before they tuck. If already moving, use that momentum. Power often travels outward from the support. In a throw, the hips turn first, then the chest, then the arm accelerates as the chest slows. What follows through? What absorbs the momentum? Before refining details, play it at normal speed. Can you see the effort in the torso alone?

Build speed during the push. Compare speed and direction just before and after release. Both should carry through. Start flight from that position and velocity, then apply gravity and any other forces. Each `curve` channel stops at both ends and wherever it reverses. For a fast release, let the motion continue past it into recovery.

When weight or speed matters, compare preparation, contact and recovery timing with footage or motion capture at similar effort from the same angle. For invented creatures, borrow from an animal with similar anatomy.

Use the root for travel. Even at constant speed, each push changes the body. In a sprint the pelvis sinks over the supporting leg and rebounds into flight. The chest dips then rises, turning against the pelvis. Shoulders lead the arms while the gaze stays steadier. If a planted foot pulls the hips back, try rolling onto the toe or lifting off sooner.

Intent can change faster than momentum. A character can look back while still moving forward, braking before pushing back. Test turns off either foot and check that the swinging foot clears the supporting leg.

For fixed timing, sample `curve` at scene time. It reuses its output array, so copy a sample before taking another. When input interrupts a movement, carry both pose and velocity forward. Restarting a curve from the current pose introduces a pause. In a handoff, let contact decide when control transfers, even if dialogue ends early. Let the hands follow an incoming object while slowing it down.

### Keep contact as the body moves

Store a planted foot in world space and a grip or touch relative to the object or body part it follows.

`limb` solves two connected bones at unit scale. Supply the bend direction in each bone’s local frame. For firm contact, omit softness and check the returned distance through the movement. Shift the body to keep some bend. For free swings, a fourth argument in world units softens extension by leaving a gap near full reach.

A limb can reach its target yet flip at the middle joint. The pole steers the bend. For live turns, keep one `const bend = swivel()` per limb across interruptions. Use `bend(reach, preferredPole, rate * dt)` with both directions in body space. `reach` points from the limb’s base to the target. Rotate the result to world space. For seekable motion, animate a continuous pole path instead.

Check another angle. A steady ankle can hide a dragging toe. Use `clearance` to select contact vertices in a known pose. Update world matrices after posing and measure gaps against the current surface. Check slip separately.

### Hair and clothing

Pose the body first. For a scripted turn, let the hem trail the hips, swing past them as they stop, then settle. For seekable motion, sample a `curve` at scene time minus the delay.

For unpredictable movement, try simulating points in world space at a fixed timestep. Sample or interpolate the moving attachments and collision shapes at each step. Reset the points and their velocities on teleport. Preserve segment lengths and link neighboring chains where fabric joins them.

Aim bones from root to tip. Swing each segment from its rest direction in its parent’s frame to carry the parent’s roll. Near the opposite of the rest direction, a small target change can flip the bone. Use `orient` with a world rotation that also controls roll. Check the deformed surface through a sharp turn, a high step and a sudden stop. A boot can pierce the hem even when the ankle clears it.

### Human arms and hands

Flat palms on a heavy load's sides rely on squeezing alone. Try hooking an edge or shifting support underneath as it lifts. Before curling fingers, check that the palm faces the surface and the fingers extend away from the elbow.

```js
// Bind with fingers open. On a normalized +Z rig, elbows bend back.
const arm = limb(wrist, back)
const fingers = hand(wrist)

// Pose the torso and prop first, then offset the wrist to land the palm.
prop.localToWorld(target.copy(contactOnProp))
target.sub(offset.copy(wristToContact).applyQuaternion(palmWorld))
const miss = arm(target, poleWorld, { roll, world: palmWorld })
fingers({ curl: hold, index: { curl: touch }, thumb: { opposition: pinch } })
```

Use `roll` to share palm rotation with the forearm. On release, open before withdrawing to clear the prop. If blending world rotations folds the wrist backward, `{ roll, local: wristBend }` follows the forearm.

### Faces and dialogue

Give the listener a reaction before the first word and let it evolve through pauses. A glance can lead a turn. Let a smile reach the cheeks and eyes.

For recorded English, put `cache()` from `@drawcall/cache/vite` before plugins that transform source. Keep the load literal so the plugin finds it. Match what was actually said, spelling out numbers.

```js
import { face } from "@drawcall/animate"
import { CachedLipSyncLoader } from "@drawcall/animate/lip-sync"

const voice = new Audio("/welcome.mp3")
const act = face(model)
const say = await new CachedLipSyncLoader().loadAsync({
  audio: "/welcome.mp3", text: "Welcome back!"
})

function update(smile) {
  act({ mouthSmileLeft: smile, mouthSmileRight: smile, cheekSquintLeft: smile * .4, cheekSquintRight: smile * .4 }, say(voice.currentTime))
}
```

Use the audible position for speech so pauses and seeks stay in sync. Time gestures around `say.words`. Pass the expression and speech together so an open jaw yields to M, B and P. Check these closures on the actual face, including the teeth.

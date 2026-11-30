import { ArkitFace, createSpeech, EMOTIONS, FacePlanner, Humanoid, isEmotion, LocomotionPlanner, solve } from "@drawcall/animate"
import { wrinkles } from "@drawcall/rig"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, SkinnedMesh, Timer, Vector3, WebGPURenderer } from "three/webgpu"
import { jeanPhil } from "./jean-phil"
import { LINES } from "./lines"

// Jean Phil, his face rigged by @drawcall/rig, stands as a humanoid of @drawcall/animate and looks at the camera in the emotion
// picked, and says the line picked when Play is pressed (lines.ts), its words and phones timed by forced alignment, which
// the cache plugin runs in Node.

type LineName = keyof typeof LINES
const isLine = (name: string): name is LineName => Object.hasOwn(LINES, name)

const element = <T extends HTMLElement>(id: string, type: new () => T): T => {
  const found = document.getElementById(id)
  if (!(found instanceof type)) throw new Error(`the page has no ${type.name} #${id}`)
  return found
}
const play = element("play", HTMLButtonElement),
  linePicker = element("line", HTMLSelectElement),
  emotionPicker = element("emotion", HTMLSelectElement)
for (const name of Object.keys(LINES)) linePicker.add(new Option(`line: ${name}`, name))
for (const name of EMOTIONS) emotionPicker.add(new Option(`feeling: ${name}`, name))
// what fails to load says so on the page, not only in the console
const failed = (error: unknown) => (play.textContent = error instanceof Error ? error.message : String(error))
addEventListener("error", (event) => failed(event.error))
addEventListener("unhandledrejection", (event) => failed(event.reason))
element("hint", HTMLDivElement).textContent =
  "Jean Phil looks at you in the feeling picked, blinking and glancing about; Play has him say the line picked, his mouth from its phones, the line's phrases directing his emotion, brows, head and glances. Drag to look around him."

const renderer = new WebGPURenderer({ antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.append(renderer.domElement)
const scene = new Scene()
scene.background = new Color(0x14171c)
const key = new DirectionalLight(0xffffff, 1.8)
key.position.set(1, 2.5, 2)
scene.add(new HemisphereLight(0xffffff, 0x334455, 1.8), key)
const camera = new PerspectiveCamera(24, 1, 0.05, 50)
camera.position.set(0.25, 1.65, 1.3)
const orbit = new OrbitControls(camera, renderer.domElement)
orbit.target.set(0, 1.6, 0)
orbit.enableDamping = true
const resize = () => {
  renderer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener("resize", resize)
resize()

const fetched = async (url: string) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response
}
const context = new AudioContext()
/** a line ready to say: its sound, its speech and its direction */
const lineOf = async (name: LineName) => {
  const [buffer, transcript] = await Promise.all([
    fetched(`/speech/${name}.mp3`).then(async (response) => context.decodeAudioData(await response.arrayBuffer())),
    LINES[name].aligned(),
  ])
  return { buffer, phrases: LINES[name].phrases, speech: await createSpeech(transcript, buffer) }
}

const [rig] = await Promise.all([jeanPhil(), renderer.init()])
await wrinkles(rig.object)
// a body takes the bones anywhere, while a skinned mesh's bounds stay where it was bound: never cull it on those
rig.object.traverse((o) => {
  if (o instanceof SkinnedMesh) o.frustumCulled = false
})
const body = new Humanoid({ rig: rig.object })
scene.add(body.root, rig.object)
const locomotion = new LocomotionPlanner(body)
const acting = new FacePlanner(new ArkitFace(rig.object), body)
const lines = new Map(
  await Promise.all(
    Object.keys(LINES)
      .filter(isLine)
      .map(async (name) => [name, await lineOf(name)] as const),
  ),
)

let dt = 0
/** the line's sound playing, if any, stopped as the next starts */
let playing: AudioBufferSourceNode | undefined
play.addEventListener("click", async () => {
  await context.resume()
  const line = isLine(linePicker.value) && lines.get(linePicker.value)
  if (!line) throw new Error(`no line "${linePicker.value}" was loaded`)
  playing?.stop()
  const source = (playing = context.createBufferSource())
  source.buffer = line.buffer
  source.connect(context.destination)
  const startedAt = context.currentTime
  source.start(startedAt)
  // what is heard as the frame being drawn reaches the screen: the time since the sound started, less the output latency, two
  // refreshes on
  acting.speak(line.speech, {
    phrases: line.phrases,
    heardTime: () => context.currentTime - startedAt - (context.outputLatency || 0) - context.baseLatency + 2 * dt,
  })
})
play.textContent = "Play"
play.disabled = false

const here = new Vector3(),
  still = new Vector3()
const timer = new Timer()
renderer.setAnimationLoop((ms) => {
  timer.update(ms)
  dt = Math.min(0.05, timer.getDelta())
  const emotion = isEmotion(emotionPicker.value) ? emotionPicker.value : "neutral"
  // he stands where he is: the locomotion planner keeps him on his feet, the face planner has his head
  const goals = [...locomotion.update(dt, { position: here, velocity: still, taken: ["head"] }), ...acting.update(dt, { emotion, lookAt: camera.position })]
  solve(body, goals, dt)
  orbit.update()
  renderer.render(scene, camera)
})

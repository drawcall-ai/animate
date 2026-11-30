import { CachedSpeechAlignmentLoader, type Phrase } from "@drawcall/animate"

// Each line Jean Phil says: its recording in public/speech, timed by one literal load so that the cache plugin aligns it, and the
// phrases that direct it, their word indices counting into the words the alignment gives.

const alignments = new CachedSpeechAlignmentLoader()

export const LINES = {
  happy: {
    aligned: () =>
      alignments.loadAsync({
        audio: "/speech/happy.mp3",
        text: "Oh, this is wonderful news! You actually did it! I knew you could. I always, always knew it!",
      }),
    phrases: [
      { words: [0, 4], emotion: "happy", intensity: 0.9, head: { pitch: -0.06, roll: 0.05 }, brows: 0.5, emphasis: [0, 3, 4] },
      {
        words: [5, 8],
        emotion: "happy",
        intensity: 1,
        head: { yaw: 0.08 },
        smile: 0.2,
        brows: 0.3,
        emphasis: [6, 7],
        glance: [8],
        react: [{ word: 6, reaction: "browFlash", intensity: 0.7 }],
      },
      { words: [9, 12], emotion: "happy", intensity: 0.8, head: { yaw: -0.05, roll: -0.07 }, emphasis: [10] },
      { words: [13, 17], emotion: "happy", intensity: 1, head: { pitch: -0.08 }, smile: 0.2, squint: 0.3, emphasis: [14, 15, 16] },
    ],
  },
  sad: {
    aligned: () =>
      alignments.loadAsync({
        audio: "/speech/sad.mp3",
        text: "I waited for her at the station all evening. She never came. I suppose I always knew she wouldn't.",
      }),
    phrases: [
      { words: [0, 6], emotion: "sad", intensity: 0.75, head: { roll: 0.04 }, emphasis: [1, 6], glance: [6] },
      { words: [7, 8], emotion: "sad", intensity: 0.85, emphasis: [7] },
      { words: [9, 11], emotion: "sad", intensity: 1, head: { pitch: 0.04 }, emphasis: [10] },
      { words: [12, 18], emotion: "sad", intensity: 0.9, head: { yaw: -0.05, roll: 0.08 }, smile: 0.12, emphasis: [13, 15], glance: [12] },
    ],
  },
  angry: {
    aligned: () =>
      alignments.loadAsync({ audio: "/speech/angry.mp3", text: "No. Absolutely not! Who told you that you could touch my moustache? Get out. Get out, now!" }),
    phrases: [
      { words: [0, 2], emotion: "angry", intensity: 0.85, head: { pitch: 0.02 }, emphasis: [0, 1, 2] },
      {
        words: [3, 11],
        emotion: "angry",
        intensity: 1,
        head: { yaw: 0.05, roll: 0.04 },
        emphasis: [3, 9, 11],
        question: false,
        react: [{ word: 11, reaction: "sneer" }],
      },
      { words: [12, 16], emotion: "angry", intensity: 1, head: { yaw: -0.08 }, emphasis: [12, 13, 14, 16], glance: [13] },
    ],
  },
  scared: {
    aligned: () =>
      alignments.loadAsync({
        audio: "/speech/scared.mp3",
        text: "Wait. Did you hear that? Something is moving upstairs. Please, please tell me you locked the door.",
      }),
    phrases: [
      { words: [0, 0], emotion: "scared", intensity: 0.8, glance: [0], emphasis: [0] },
      {
        words: [1, 4],
        emotion: "scared",
        intensity: 0.9,
        head: { yaw: 0.12, roll: -0.05 },
        brows: 0.3,
        question: true,
        emphasis: [3],
        glance: [3],
        react: [{ word: 3, reaction: "gasp", intensity: 0.7 }],
      },
      { words: [5, 8], emotion: "scared", intensity: 1, head: { pitch: -0.05 }, emphasis: [5, 7, 8], glance: [8] },
      { words: [9, 16], emotion: "scared", intensity: 1, head: { yaw: -0.04 }, brows: 0.4, emphasis: [9, 10, 14, 16] },
    ],
  },
  disgusted: {
    aligned: () =>
      alignments.loadAsync({
        audio: "/speech/disgusted.mp3",
        text: "Ugh. What is that smell? Oh no, no, no. Is that... cheese? Take it away. That is revolting.",
      }),
    phrases: [
      { words: [0, 0], emotion: "disgusted", intensity: 1, head: { yaw: -0.1, pitch: 0.04 }, react: [{ word: 0, reaction: "sneer" }] },
      { words: [1, 4], emotion: "disgusted", intensity: 0.8, question: true, emphasis: [4], react: [{ word: 4, reaction: "wince", intensity: 0.8 }] },
      { words: [5, 8], emotion: "disgusted", intensity: 1, head: { yaw: -0.12, roll: -0.04 }, emphasis: [6, 7, 8] },
      {
        words: [9, 11],
        emotion: "disgusted",
        intensity: 0.85,
        question: true,
        emphasis: [11],
        react: [
          { word: 9, reaction: "browFlash", intensity: 0.5 },
          { word: 11, reaction: "sneer" },
        ],
        glance: [10],
      },
      { words: [12, 14], emotion: "disgusted", intensity: 1, head: { yaw: -0.08 }, emphasis: [12, 14], glance: [14] },
      { words: [15, 17], emotion: "disgusted", intensity: 1, head: { pitch: 0.05 }, emphasis: [17], react: [{ word: 17, reaction: "wince" }] },
    ],
  },
  surprised: {
    aligned: () =>
      alignments.loadAsync({
        audio: "/speech/surprised.mp3",
        text: "What?! You are kidding me! He actually said yes? After all these years? I cannot believe it!",
      }),
    phrases: [
      { words: [0, 0], emotion: "surprised", intensity: 1, head: { pitch: -0.05 }, react: [{ word: 0, reaction: "gasp" }] },
      { words: [1, 4], emotion: "surprised", intensity: 0.9, head: { yaw: 0.06 }, smile: 0.3, emphasis: [3] },
      { words: [5, 8], emotion: "surprised", intensity: 1, question: true, emphasis: [6, 8], react: [{ word: 8, reaction: "browFlash" }] },
      { words: [9, 12], emotion: "surprised", intensity: 0.7, head: { roll: 0.06 }, smile: 0.2, emphasis: [10, 12], glance: [12] },
      { words: [13, 16], emotion: "happy", intensity: 1, brows: 0.3, emphasis: [14, 15], react: [{ word: 15, reaction: "browFlash", intensity: 0.7 }] },
    ],
  },
} satisfies Record<string, { aligned: () => Promise<unknown>; phrases: readonly Phrase[] }>

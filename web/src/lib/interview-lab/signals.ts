// The integrity aspects every lab interview is scored on (0 to 5, for a person to check, never a finding).
// Shared by the grader (server) and the meters (browser).
export const SIGNALS = [
  { key: "eyes", label: "Eye movements", hint: "From the video: eyes moving side to side as if reading, or repeatedly looking at one spot off-screen while answering, as if at notes or another screen. Brief glances away while thinking are normal." },
  { key: "timing", label: "Response timing", hint: "Long or unusual pauses before answering (over about 8 seconds), especially followed by a fluent, complete answer, or delays that line up with leaving the page or typing." },
  { key: "speech", label: "Speech pattern", hint: "A flat, read-aloud rhythm, answers that sound recited or written, or wording that suddenly changes style. Natural hesitations, restarts and fillers are normal." },
  { key: "others", label: "Other people or voices", hint: "From the video and audio: someone else's voice, whispering, prompting, another person in view, or the student listening to someone before answering." },
  { key: "screen", label: "Screen and keyboard", hint: "From the activity log, by exact time: typing, copy or paste shortcuts (Cmd/Ctrl+C, V, X) and paste events, leaving the page or switching tabs, leaving full screen, and clicks. Line each up with the transcript: activity just before or during an answer, a paste followed by a fluent answer, or leaving the page and returning with an answer weighs most. The student is shown a gentle reminder when they copy or paste or type or click a lot (logged as \"reminder shown\"): a reminder alone is not evidence, but the same activity carrying on after it weighs more. A single stray key or click, or pressing Escape, is normal." },
] as const;
export type SignalKey = (typeof SIGNALS)[number]["key"];

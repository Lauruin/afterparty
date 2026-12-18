#!/usr/bin/env node
// PreToolUse hook: keep every agent wait <= 270 s so the 5-minute Anthropic
// prompt cache stays warm. Reads the hook JSON on stdin; denies over-long waits.
// Fails open: any parse error or unknown shape allows the call (exit 0).

const MAX_SECONDS = 270
const MAX_MS = MAX_SECONDS * 1000
const UNIT = { '': 1, s: 1, m: 60, h: 3600, d: 86400 }

function deny(why) {
  const reason = `${why} Keep waits <= ${MAX_SECONDS} s so the 5-minute prompt cache stays warm: use ${MAX_SECONDS} s or less, then poll again (or run it in the background and check back).`
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: reason,
      },
    }),
  )
}

// Longest `sleep` in a shell command, in seconds (sleep accepts several args and units).
function longestSleepSeconds(command) {
  let longest = 0
  for (const m of command.matchAll(/(?:^|[\s;&|(`])sleep((?:\s+\d+(?:\.\d+)?[smhd]?)+)/g)) {
    let total = 0
    for (const a of m[1].trim().split(/\s+/)) {
      const parts = /^(\d+(?:\.\d+)?)([smhd]?)$/.exec(a)
      if (parts) total += Number(parts[1]) * UNIT[parts[2]]
    }
    longest = Math.max(longest, total)
  }
  return longest
}

function check(tool, input) {
  if (tool === 'ScheduleWakeup') {
    const d = Number(input.delaySeconds)
    if (d > MAX_SECONDS) return `ScheduleWakeup delaySeconds=${d} is too long.`
  } else if (tool === 'Bash') {
    const t = Number(input.timeout)
    if (t > MAX_MS && input.run_in_background !== true)
      return `Foreground Bash timeout=${t} ms is too long.`
    const s = longestSleepSeconds(String(input.command ?? ''))
    if (s > MAX_SECONDS) return `Bash command sleeps ${s} s.`
  } else if (tool === 'Monitor') {
    const t = Number(input.timeout_ms)
    if (t > MAX_MS) return `Monitor timeout_ms=${t} is too long.`
  }
  return null
}

let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (c) => {
  raw += c
})
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(raw)
    const why = check(payload.tool_name, payload.tool_input ?? {})
    if (why) deny(why)
  } catch {
    // fail open
  }
  process.exit(0)
})

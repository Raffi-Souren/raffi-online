import { test } from "node:test"
import assert from "node:assert/strict"

import { replayCheck, type AskAnswer } from "./raf-os-ask"
import { MENU_COMMANDS, SHELL_COMMANDS, completeCommand, parseLine, replayNotes, stepHistory } from "./raf-os-shell"

test("commands answer to their name, menu number and aliases", () => {
  assert.deepEqual(parseLine("review"), { kind: "command", command: "review", args: "" })
  assert.deepEqual(parseLine("  1 "), { kind: "command", command: "review", args: "" })
  assert.deepEqual(parseLine("PROJECTS"), { kind: "command", command: "work", args: "" })
  assert.deepEqual(parseLine("work?"), { kind: "command", command: "work", args: "" })
  assert.deepEqual(parseLine("?"), { kind: "command", command: "help", args: "" })
  assert.deepEqual(parseLine("cls"), { kind: "command", command: "clear", args: "" })
  assert.deepEqual(parseLine("ask what is DFAH-Bench?"), { kind: "command", command: "ask", args: "what is DFAH-Bench?" })
  assert.deepEqual(parseLine("2 who is Raf"), { kind: "command", command: "ask", args: "who is Raf" })
})

test("a typed question is asked, a slash command goes to review, the rest is unknown", () => {
  assert.deepEqual(parseLine("what is ghost deck?"), { kind: "question", text: "what is ghost deck?" })
  assert.deepEqual(parseLine("Tell me about BADCOMPANY"), { kind: "question", text: "Tell me about BADCOMPANY" })
  assert.deepEqual(parseLine("history of the radio?"), { kind: "question", text: "history of the radio?" })
  assert.deepEqual(parseLine("/analyze"), { kind: "review", text: "/analyze" })
  assert.deepEqual(parseLine("sudo rm -rf /"), { kind: "unknown", word: "sudo" })
  assert.deepEqual(parseLine("   "), { kind: "empty" })
})

test("the menu numbers its six programs in order, and every name is unique", () => {
  assert.deepEqual(MENU_COMMANDS.map((command) => command.option), ["1", "2", "3", "4", "5", "6"])
  const words = SHELL_COMMANDS.flatMap((command) => [command.name, ...command.aliases, ...(command.option ? [command.option] : [])])
  assert.equal(new Set(words).size, words.length)
})

test("Tab completes a command, Up and Down walk the history", () => {
  assert.deepEqual(completeCommand("re"), ["review", "replay"])
  assert.deepEqual(completeCommand("ra"), ["radio"])
  assert.deepEqual(completeCommand("ask what"), [])
  const history = ["help", "work", "ask who is Raf?"]
  assert.deepEqual(stepHistory(history, -1, "older"), { index: 0, text: "ask who is Raf?" })
  assert.deepEqual(stepHistory(history, 0, "older"), { index: 1, text: "work" })
  assert.deepEqual(stepHistory(history, 2, "older"), { index: 2, text: "help" })
  assert.deepEqual(stepHistory(history, 1, "newer"), { index: 0, text: "ask who is Raf?" })
  assert.deepEqual(stepHistory(history, 0, "newer"), { index: -1, text: "" })
  assert.deepEqual(stepHistory([], -1, "older"), { index: -1, text: "" })
})

test("the replay check names what the other runs did differently", () => {
  const answer = (facts: string[]): AskAnswer => ({ answerable: true, facts, answer: "An answer." })
  const cited = { about: "About", music: "About · Music", "project-ghost-deck": "Projects · GHOST DECK" }
  const replay = replayCheck([
    answer(["about", "music"]),
    answer(["about", "music"]),
    answer(["about"]),
    answer(["about", "music", "project-ghost-deck"]),
    null,
  ])
  assert.deepEqual(replayNotes({ replay, cited }), [
    "Run 3 left out About · Music.",
    "Run 4 also cited Projects · GHOST DECK.",
    "Run 5 failed and didn't vote.",
  ])
  const swapped = replayCheck([answer(["about"]), answer(["about"]), answer(["music"]), { answerable: false, facts: [], answer: "No." }, null])
  assert.deepEqual(replayNotes({ replay: swapped, cited }), [
    "Run 3 cited About · Music instead of About.",
    "Run 4 found it unanswerable.",
    "Run 5 failed and didn't vote.",
  ])
  const unanimous = replayCheck(Array.from({ length: 5 }, () => answer(["about"])))
  assert.deepEqual(replayNotes({ replay: unanimous, cited }), [])
  const doesNotSay = replayCheck([{ answerable: false, facts: [], answer: "No." }, { answerable: false, facts: [], answer: "No." }, answer(["about"]), null, null])
  assert.deepEqual(replayNotes({ replay: doesNotSay, cited: {} }), ["Run 3 answered from about.", "Runs 4 and 5 failed and didn't vote."])
})

import test from "node:test"
import assert from "node:assert/strict"
import { executeVfGraph, validateVfWorkflow } from "../vfEngine"
import type { VfEdge, VfNode, VfRunMessage, VfExecutionLog } from "../../../types/voiceflow"

test("executeVfGraph runs connected nodes in order and interpolates variables", async () => {
  const nodes: VfNode[] = [
    { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "set_1",
      type: "set",
      label: "Set Name",
      position: { x: 200, y: 0 },
      data: {
        assignments: [{ id: "a1", variable: "customer_name", mode: "value", value: "Imran" }],
      },
    },
    {
      id: "msg_1",
      type: "message",
      label: "Greeting",
      position: { x: 400, y: 0 },
      data: { messageMode: "scripted", text: "Hello {{customer_name}}!" },
    },
    { id: "end_1", type: "end", label: "End", position: { x: 600, y: 0 }, data: {} },
  ]
  const edges: VfEdge[] = [
    { id: "e1", source: "start", sourcePortId: "default", target: "set_1" },
    { id: "e2", source: "set_1", sourcePortId: "default", target: "msg_1" },
    { id: "e3", source: "msg_1", sourcePortId: "default", target: "end_1" },
  ]

  const messages: VfRunMessage[] = []
  const res = await executeVfGraph({
    nodes,
    edges,
    variables: {},
    callbacks: { onMessage: (m) => messages.push(m) },
  })

  assert.equal(res.status, "completed")
  assert.equal(messages.length, 1)
  assert.equal(messages[0].text, "Hello Imran!")
  assert.equal(res.variables.customer_name, "Imran")
})

test("executeVfGraph routes Condition paths deterministically and falls back to Else", async () => {
  const nodes: VfNode[] = [
    { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "cond_1",
      type: "condition",
      label: "Check Tier",
      position: { x: 200, y: 0 },
      data: {
        paths: [
          {
            id: "vip",
            label: "VIP",
            logic: "AND",
            rules: [{ id: "r1", variable: "tier", operator: "equals", value: "vip" }],
          },
        ],
      },
    },
    {
      id: "msg_vip",
      type: "message",
      label: "VIP Msg",
      position: { x: 400, y: -60 },
      data: { messageMode: "scripted", text: "Welcome VIP" },
    },
    {
      id: "msg_else",
      type: "message",
      label: "Else Msg",
      position: { x: 400, y: 60 },
      data: { messageMode: "scripted", text: "Welcome Guest" },
    },
  ]
  const edges: VfEdge[] = [
    { id: "e1", source: "start", sourcePortId: "default", target: "cond_1" },
    { id: "e2", source: "cond_1", sourcePortId: "path:vip", target: "msg_vip" },
    { id: "e3", source: "cond_1", sourcePortId: "else", target: "msg_else" },
  ]

  const vipMsgs: VfRunMessage[] = []
  await executeVfGraph({
    nodes,
    edges,
    variables: { tier: "vip" },
    callbacks: { onMessage: (m) => vipMsgs.push(m) },
  })
  assert.equal(vipMsgs[0]?.text, "Welcome VIP")

  const guestMsgs: VfRunMessage[] = []
  await executeVfGraph({
    nodes,
    edges,
    variables: { tier: "free" },
    callbacks: { onMessage: (m) => guestMsgs.push(m) },
  })
  assert.equal(guestMsgs[0]?.text, "Welcome Guest")
})

test("executeVfGraph stops infinite cycles safely via GraphGuardTracker", async () => {
  const nodes: VfNode[] = [
    { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "set_loop",
      type: "set",
      label: "Loop Step",
      position: { x: 200, y: 0 },
      data: { assignments: [{ id: "a", variable: "x", mode: "value", value: "1" }] },
    },
  ]
  const edges: VfEdge[] = [
    { id: "e1", source: "start", sourcePortId: "default", target: "set_loop" },
    { id: "e2", source: "set_loop", sourcePortId: "default", target: "set_loop" },
  ]

  const logs: VfExecutionLog[] = []
  const res = await executeVfGraph({
    nodes,
    edges,
    variables: {},
    callbacks: { onLog: (l) => logs.push(l) },
  })

  assert.equal(res.status, "stopped")
  assert.ok(res.errorMessage?.includes("cycle guard limit"))
  assert.ok(logs.some((l) => l.level === "error"))
})

test("executeVfGraph pauses at Buttons node and resumes on chosen port", async () => {
  const nodes: VfNode[] = [
    { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "btns",
      type: "buttons",
      label: "Options",
      position: { x: 200, y: 0 },
      data: { buttons: [{ id: "b1", label: "Sales" }] },
    },
    {
      id: "msg_sales",
      type: "message",
      label: "Sales",
      position: { x: 400, y: 0 },
      data: { messageMode: "scripted", text: "Connecting to Sales" },
    },
  ]
  const edges: VfEdge[] = [
    { id: "e1", source: "start", sourcePortId: "default", target: "btns" },
    { id: "e2", source: "btns", sourcePortId: "btn:b1", target: "msg_sales" },
  ]

  const step1 = await executeVfGraph({ nodes, edges, variables: {} })
  assert.equal(step1.status, "waiting")
  assert.equal(step1.awaiting?.mode, "buttons")

  const msgs: VfRunMessage[] = []
  const step2 = await executeVfGraph({
    nodes,
    edges,
    variables: step1.variables,
    startNodeId: "btns",
    initialPortId: "btn:b1",
    callbacks: { onMessage: (m) => msgs.push(m) },
  })
  assert.equal(step2.status, "completed")
  assert.equal(msgs[0]?.text, "Connecting to Sales")
})

test("validateVfWorkflow detects missing start node and unconfigured nodes", () => {
  const res = validateVfWorkflow(
    [{ id: "api_1", type: "api", label: "Fetch Order", position: { x: 0, y: 0 }, data: {} }],
    []
  )
  assert.equal(res.valid, false)
  assert.ok(res.errors.length > 0)
  assert.ok(res.warnings.some((w) => w.includes("Fetch Order")))
})

test("executeVfGraph executes merged Message + Listen block and saves reply to variable", async () => {
  const nodes: VfNode[] = [
    { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, data: {} },
    {
      id: "msg_listen",
      type: "message",
      label: "Ask Name",
      position: { x: 200, y: 0 },
      data: {
        messageMode: "scripted",
        text: "What is your name?",
        attachedListen: { saveVariable: "customer_name" },
      },
    },
    {
      id: "msg_reply",
      type: "message",
      label: "Greet",
      position: { x: 450, y: 0 },
      data: { messageMode: "scripted", text: "Nice to meet you, {{customer_name}}!" },
    },
  ]
  const edges: VfEdge[] = [
    { id: "e1", source: "start", sourcePortId: "default", target: "msg_listen" },
    { id: "e2", source: "msg_listen", sourcePortId: "default", target: "msg_reply" },
  ]

  const msgs1: VfRunMessage[] = []
  const step1 = await executeVfGraph({
    nodes,
    edges,
    variables: {},
    callbacks: { onMessage: (m) => msgs1.push(m) },
  })
  assert.equal(step1.status, "waiting")
  assert.equal(step1.awaiting?.saveVariable, "customer_name")
  assert.equal(msgs1[0]?.text, "What is your name?")

  const msgs2: VfRunMessage[] = []
  const step2 = await executeVfGraph({
    nodes,
    edges,
    variables: { ...step1.variables, customer_name: "Sara" },
    startNodeId: "msg_listen",
    initialPortId: "default",
    userInput: "Sara",
    callbacks: { onMessage: (m) => msgs2.push(m) },
  })
  assert.equal(step2.status, "completed")
  assert.equal(msgs2[0]?.text, "Nice to meet you, Sara!")
})

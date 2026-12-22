// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import type {
  AIToolEarlierCall,
  AnyAITool,
  BuiltInToolsConfig,
  ContentBlock,
  MessageParam,
  SDKToolRunContext,
  Usage,
} from "./deps.ts";
import {
  buildToolResultContent,
  EMPTY_REPLY_PLACEHOLDER,
  fillEmptyReplies,
  getHeadlessCapability,
  limitToolDisplayStructured,
  renderOutgoingMessages,
  repairStrandedToolUse,
  resolveAIToolCallContext,
  resolveBetas,
  resolveBuiltInTools,
  resolveMaxTurnContinuations,
  resolveModelConfig,
  resolveOutputConfig,
  resolveThinkingConfig,
  runAIToolWithView,
  ToolError,
  toolThrowToResultParts,
  trimUnansweredServerToolUse,
} from "./deps.ts";
import type {
  CallAIOptions,
  CallAIResult,
  CallAIStructuredConfig,
} from "./one_shot_structured.ts";

////////////////////////////////////////////////////////////////////////////////
// TYPES
////////////////////////////////////////////////////////////////////////////////

export type CallAIConfig = CallAIStructuredConfig & {
  tools?: AnyAITool[];
  builtInTools?: BuiltInToolsConfig;
  // The most continuations one call may run, as AIChatConfig's caps a chat
  // turn: client tool rounds and pause_turn resumes share the one count. A
  // positive integer; omit it for MAX_TURN_CONTINUATIONS. callAI throws on
  // anything else.
  maxTurnContinuations?: number;
};

////////////////////////////////////////////////////////////////////////////////
// ONE-SHOT FUNCTION
////////////////////////////////////////////////////////////////////////////////

export async function callAI(
  config: CallAIConfig,
  messages: MessageParam[],
  options?: CallAIOptions,
): Promise<CallAIResult> {
  // Structural eligibility via the shared headless helper (one concept with
  // the MCP surface, so the rules can never drift). callAI's mapping: every
  // view-bound tool is rejected (no viewController — the availableIn gate
  // would be silently skipped, and a view-typed handler would read undefined
  // from the SDK runner's run(input)); ALL approval tools are rejected (no
  // user to ask — the tool's run() would throw mid-call, so fail loud at
  // entry). This is where callAI diverges from createMCPServer, which accepts
  // plain-shape approval tools under an approval mode. "nav" passes, as it
  // always has here. Whether callAI should also require the `headless: true`
  // declaration is deferred — until consumer repos are grepped, the
  // declaration gates MCP only and callAI stays structural.
  for (const tool of config.tools ?? []) {
    const capability = getHeadlessCapability(tool.metadata);
    switch (capability.kind) {
      case "view-bound":
        throw new Error(
          capability.via === "availableIn"
            ? `callAI: tool "${tool.sdkTool.name}" declares availableIn — view-gated tools are chat-only (callAI has no viewController to gate against). Use a plain createAITool tool here.`
            : `callAI: tool "${tool.sdkTool.name}" declares a views registry — its handler expects the live view state the chat engine injects, which callAI has no controller to supply. Use a plain createAITool tool here.`,
        );
      case "approval-plain":
        throw new Error(
          `callAI: tool "${tool.sdkTool.name}" declares approval — confirm-before-apply tools are chat-only (callAI has no user to ask). Use a plain handler tool here.`,
        );
      case "nav":
      case "ok":
        break;
      default: {
        // Exhaustiveness backstop: a future capability variant must be
        // explicitly mapped here, never silently accepted.
        const unhandled: never = capability;
        throw new Error(
          `callAI: unhandled tool capability ${JSON.stringify(unhandled)}`,
        );
      }
    }
  }
  const maxTurnContinuations = resolveMaxTurnContinuations(
    config.maxTurnContinuations,
  );
  const modelConfig = resolveModelConfig(config.modelConfig);
  const { model, max_tokens } = modelConfig;
  const resolvedBuiltInTools = resolveBuiltInTools(config.builtInTools, model);
  const hasTools = config.tools?.length || resolvedBuiltInTools.length;

  const betas = resolveBetas(config.builtInTools, model);

  // Thinking config is resolved per model: manual budgets are dropped on
  // adaptive-only models, but an explicit {type: "disabled"} is kept wherever
  // the model accepts it (on Opus 5 and Sonnet 5, omitting the field would
  // silently enable adaptive thinking).
  const thinking = resolveThinkingConfig(model, modelConfig.thinking);
  const output_config = resolveOutputConfig(
    model,
    modelConfig.output_config,
    thinking,
  );

  const earlierCalls: AIToolEarlierCall[] = [];
  const allTools = hasTools
    ? [
      ...(config.tools?.map((t) =>
        withChatErrorWording(withEarlierCalls(t, earlierCalls))
      ) ?? []),
      ...resolvedBuiltInTools,
    ]
    : undefined;
  const wire = renderOutgoingMessages(messages);
  const requestOptions = { signal: options?.signal };

  if (!allTools) {
    // Without server tools a reply cannot stop on pause_turn, so one request
    // is the whole call. It streams because the SDK refuses a non-streaming
    // request with panther's default max_tokens before it is sent (its
    // ten-minute rule).
    const res = await config.sdkClient.beta.messages.stream({
      model,
      max_tokens,
      thinking,
      output_config,
      messages: wire,
      system: config.system?.(),
      betas,
    }, requestOptions).finalMessage();
    const content = res.content as ContentBlock[];
    return {
      content,
      stopReason: res.stop_reason,
      usage: res.usage as Usage,
      messages: fillEmptyReplies([...wire, { role: "assistant", content }]),
      model: res.model,
    };
  }

  const runner = config.sdkClient.beta.messages.toolRunner({
    model,
    max_tokens,
    thinking,
    output_config,
    messages: wire,
    tools: allTools,
    system: config.system?.(),
    betas,
    // max_iterations counts requests, and every request after the first is a
    // continuation.
    max_iterations: maxTurnContinuations + 1,
    // The whole history rides every request, as on every other panther
    // request, instead of a conversation the server holds.
    thread: false,
    // Each request streams for the same reason the tool-less request does:
    // the SDK refuses a non-streaming request at panther's default
    // max_tokens.
    stream: true,
  }, requestOptions);

  // Each yielded stream is one request's reply, and every reply is billed.
  // The runner resumes a pause_turn itself, so a paused reply is part of the
  // answer; a reply that stopped on tool_use is an intermediate tool round.
  const usages: Usage[] = [];
  const content: ContentBlock[] = [];
  let stopReason: string | null = null;
  let responseModel = model;
  for await (const stream of runner) {
    const reply = await stream.finalMessage();
    usages.push(reply.usage as Usage);
    if (reply.stop_reason !== "tool_use") {
      content.push(...(reply.content as ContentBlock[]));
    }
    stopReason = reply.stop_reason;
    responseModel = reply.model;
  }

  // The runner holds the full conversation: the tool_use turns, the tool
  // results and the final reply. It runs a reply's calls only when the reply
  // stops on tool_use, so a reply that stops on max_tokens, a refusal or the
  // context window leaves any call it holds unanswered, which the API refuses
  // in a later request; each such call is answered so the returned messages
  // stay sendable. A server call the last reply left unanswered is refused
  // the same way and is dropped.
  const messagesOut = fillEmptyReplies(repairStrandedToolUse(
    trimUnansweredServerToolUse(
      [...runner.params.messages] as MessageParam[],
      EMPTY_REPLY_PLACEHOLDER,
    ),
    "Tool execution stopped: the reply ended before this call ran",
  ));

  return {
    content,
    stopReason,
    usage: aggregateUsage(usages),
    messages: messagesOut,
    model: responseModel,
  };
}

function aggregateUsage(usages: Usage[]): Usage {
  return usages.reduce(
    (acc, usage) => ({
      input_tokens: acc.input_tokens + usage.input_tokens,
      output_tokens: acc.output_tokens + usage.output_tokens,
      cache_creation_input_tokens: (acc.cache_creation_input_tokens ?? 0) +
        (usage.cache_creation_input_tokens ?? 0),
      cache_read_input_tokens: (acc.cache_read_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0),
    }),
    {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
  );
}

// callAI keeps no cards, and a trial's tools have none, so each call gets, as
// its earlier calls, the structured output of every call this callAI ran
// before it that a card would keep, within TOOL_DISPLAY_LIMITS, with the
// input the model sent, where the chat hands only those its cards keep. The
// runner starts the calls of one reply at once, so none of them sees
// another, where the chat runs them in order; a call never needs one of its
// own reply, since the model wrote both before either ran.
function withEarlierCalls(
  tool: AnyAITool,
  earlierCalls: AIToolEarlierCall[],
): AnyAITool["sdkTool"] {
  const { runWithView: _runWithView, ...sdkTool } = tool.sdkTool;
  return {
    ...sdkTool,
    run: async (input: unknown, context?: SDKToolRunContext) => {
      const run = await runAIToolWithView(tool.sdkTool, input, undefined, {
        ...resolveAIToolCallContext(context),
        earlierCalls: [...earlierCalls],
      });
      if (
        run.structured !== undefined &&
        "structured" in limitToolDisplayStructured(run.structured)
      ) {
        earlierCalls.push({
          toolName: sdkTool.name,
          input: context?.toolUse.input ?? input,
          structured: run.structured,
        });
      }
      return buildToolResultContent(run.output);
    },
  };
}

// The runner answers a throw from a tool's parse or run with "Error:
// <message>", and a ToolError with its content as it is, so each throw is
// rethrown as a ToolError worded as the chat words a failed call.
function withChatErrorWording(
  sdkTool: AnyAITool["sdkTool"],
): AnyAITool["sdkTool"] {
  const { parse, run } = sdkTool;
  return {
    ...sdkTool,
    ...(parse
      ? {
        parse: (content: unknown) => {
          try {
            return parse(content);
          } catch (e) {
            throw toChatToolError(e);
          }
        },
      }
      : {}),
    run: async (input: unknown, context?: SDKToolRunContext) => {
      try {
        return await run(input, context);
      } catch (e) {
        throw toChatToolError(e);
      }
    },
  };
}

function toChatToolError(e: unknown): ToolError {
  return new ToolError(toolThrowToResultParts(e).content);
}

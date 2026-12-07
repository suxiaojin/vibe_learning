import assert from "node:assert/strict";
import { askQwenDetailed, streamQwen, type ChatMessage } from "../src/lib/qwen";
import type { ActiveAiServerConfig } from "../src/lib/ai-server-settings";

const servers: ActiveAiServerConfig[] = ["primary", "backup"].map((id) => ({
  id, name: id, mode: "custom", model: id, baseUrl: `https://${id}.example.test/v1`, apiKey: ""
}));
const messages: ChatMessage[] = [{ role: "user", content: "test" }];
const response = (content: string) => Response.json({ choices: [{ message: { content } }] });
const event = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

async function main() {
  const originalFetch = globalThis.fetch;
  try {
    for (const badResponse of [() => response(""), () => response("invalid"), () => new Response(null, { status: 503 })]) {
      const tried: string[] = [];
      globalThis.fetch = async (input) => {
        tried.push(new URL(String(input)).hostname);
        return tried.length === 1 ? badResponse() : response("valid");
      };
      const result = await askQwenDetailed(messages, {
        serverConfigs: servers,
        validateResponse: ({ content }) => assert.equal(content, "valid")
      });
      assert.equal(result.serverConfig.id, "backup");
      assert.deepEqual(tried, ["primary.example.test", "backup.example.test"]);
    }

    let attempts = 0;
    globalThis.fetch = async () => new Response(++attempts === 1 ? "" : event("backup") + "data: [DONE]\n\n");
    const chunks: string[] = [];
    assert.equal(await streamQwen(messages, (text) => { chunks.push(text); }, {
      serverConfigs: servers, requireStreamCompletion: true
    }), "backup");
    assert.deepEqual(chunks, ["backup"]);
    assert.equal(attempts, 2);

    attempts = 0;
    globalThis.fetch = async () => { attempts++; return new Response(event("partial")); };
    await assert.rejects(streamQwen(messages, () => {}, { serverConfigs: servers, requireStreamCompletion: true }), /ended before completion/);
    assert.equal(attempts, 1);

    const cancelled = new AbortController();
    globalThis.fetch = async () => { throw new Error("must not send a cancelled request"); };
    cancelled.abort(new Error("user cancelled"));
    await assert.rejects(askQwenDetailed(messages, { serverConfigs: servers, signal: cancelled.signal }), /user cancelled/);
    console.log("ai-study model failover tests passed");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

void main().catch((error) => { console.error(error); process.exitCode = 1; });

import type { PluginContext } from "@plantao365/plugin-sdk";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import plugin from "./index.js";

const manifest = JSON.parse(
  readFileSync(new URL("../plantao365.plugin.json", import.meta.url), "utf8"),
) as {
  id: string;
  mcpTools: {
    path: string;
    permission: { resource: string; action: string };
  }[];
};

describe("ferramentas MCP", () => {
  it("cada uma aponta para uma rota GET protegida pela mesma permissão", async () => {
    const get = vi.fn();
    await plugin.setup({
      settings: {},
      router: { get, post: vi.fn(), put: vi.fn(), delete: vi.fn() },
      auth: {
        requireAuth: vi.fn(),
        requirePermission: (...keys: string[]) => keys,
      },
      events: { subscribe: vi.fn() },
      jobs: { register: vi.fn() },
      withSchema: () => Promise.resolve([]),
      logger: { info: vi.fn() },
    } as unknown as PluginContext);
    for (const { path, permission } of manifest.mcpTools) {
      const route = get.mock.calls.find(([p]) => p === path);
      expect(route?.[1], path).toEqual([
        `${manifest.id}.${permission.resource}:${permission.action}`,
      ]);
    }
  });
});

import type { PluginContext } from "@plantao365/plugin-sdk";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import plugin from "./index.js";

interface Tool {
  path: string;
  permission: { resource: string; action: string };
}

const manifest = JSON.parse(
  readFileSync(new URL("../plantao365.plugin.json", import.meta.url), "utf8"),
) as {
  id: string;
  mcpTools: Tool[];
  mcpWriteTools: (Tool & {
    method: string;
    input?: { name: string; required?: boolean }[];
  })[];
};

describe("ferramentas MCP", () => {
  it("cada uma aponta para uma rota do mesmo método protegida pela mesma permissão", async () => {
    const router = { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() };
    await plugin.setup({
      settings: {},
      router,
      auth: {
        requireAuth: vi.fn(),
        requirePermission: (...keys: string[]) => keys,
      },
      events: { subscribe: vi.fn() },
      jobs: { register: vi.fn() },
      withSchema: () => Promise.resolve([]),
      logger: { info: vi.fn() },
    } as unknown as PluginContext);
    const tools = [
      ...manifest.mcpTools.map((tool) => ({ ...tool, method: "GET" })),
      ...manifest.mcpWriteTools,
    ];
    for (const { method, path, permission } of tools) {
      const routes = router[method.toLowerCase() as keyof typeof router];
      const route = routes.mock.calls.find(([p]) => p === path);
      expect(route?.[1], `${method} ${path}`).toEqual([
        `${manifest.id}.${permission.resource}:${permission.action}`,
      ]);
    }
  });

  it("o PUT substitui o contato inteiro: nenhum campo pode ficar opcional", () => {
    const update = manifest.mcpWriteTools.find((t) => t.method === "PUT");
    expect(update?.input?.map((i) => [i.name, i.required])).toEqual([
      ["name", true],
      ["phone", true],
      ["role", true],
      ["notes", true],
    ]);
  });
});

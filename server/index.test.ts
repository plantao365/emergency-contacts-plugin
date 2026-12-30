import type { PluginContext, PluginJob } from "@plantao365/plugin-sdk";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import plugin from "./index.js";

const ROW = {
  id: "c1",
  team_id: "t1",
  name: "Plantão NOC",
  phone: "+55 11 4000-1234",
  role: "Infra",
  notes: "Senha do cofre com o líder",
  needs_review: false,
  reviewed_at: new Date("2026-11-01T10:00:00Z"),
  updated_at: new Date("2026-11-01T10:00:00Z"),
};

/** Contexto falso: só o que o `setup` usa; o SQL sempre devolve `ROW`. */
async function activate(settings: Record<string, unknown>, core?: unknown) {
  const queries: unknown[][] = [];
  const jobs: PluginJob[] = [];
  const tx = (_: TemplateStringsArray, ...params: unknown[]) => {
    queries.push(params);
    return Promise.resolve([ROW]);
  };
  const info = vi.fn();
  const get = vi.fn();
  const post = vi.fn();
  const put = vi.fn();
  const audit = vi.fn();
  const subscribe = vi.fn();
  const enqueueEmail = vi.fn();
  const requirePermission = vi.fn((...keys: string[]) => ({ guard: keys }));
  await plugin.setup({
    settings,
    router: { get, post, put, delete: vi.fn() },
    auth: { requireAuth: vi.fn(), requirePermission },
    events: { subscribe },
    enqueueEmail,
    audit,
    core,
    jobs: { register: (job: PluginJob) => jobs.push(job) },
    withSchema: (fn: (t: unknown) => unknown) => Promise.resolve(fn(tx)),
    logger: { info },
  } as unknown as PluginContext);
  return {
    queries,
    jobs,
    info,
    get,
    post,
    put,
    audit,
    requirePermission,
    subscribe,
    enqueueEmail,
  };
}

describe("revisão de contatos", () => {
  it("marca os vencidos já na ativação, com o prazo configurado, e de novo no job", async () => {
    const { queries, jobs, info } = await activate({ reviewDays: 30 });
    expect(queries).toEqual([[30]]);
    expect(info).toHaveBeenCalledWith(
      { marked: 1 },
      "Contatos marcados para revisão",
    );

    expect(jobs.map((j) => j.name)).toEqual(["review"]);
    await jobs[0]!.run();
    expect(queries).toEqual([[30], [30]]);
  });
});

describe("GET /contacts", () => {
  it.each([
    ["com contact:view-notes", ["emergency-contacts.contact:view-notes"], true],
    ["só com contact:view", ["emergency-contacts.contact:view"], false],
  ])("%s: recebe as observações: %s", async (_, permissions, sees) => {
    const { get } = await activate({});
    const handler = get.mock.calls
      .find(([path]) => path === "/contacts")!
      .at(-1);
    const vars: Record<string, unknown> = {
      teamId: "t1",
      user: { permissions },
    };
    const { contacts } = await handler({
      get: (key: string) => vars[key],
      json: (body: unknown) => body,
    });
    expect(contacts[0].name).toBe(ROW.name);
    expect("notes" in contacts[0]).toBe(sees);
  });
});

describe("permissões das rotas", () => {
  it("cada rota exige a permissão declarada no manifesto, com o prefixo do plugin", async () => {
    const { get, requirePermission } = await activate({});
    const manifest = JSON.parse(
      readFileSync(
        new URL("../plantao365.plugin.json", import.meta.url),
        "utf8",
      ),
    ) as {
      id: string;
      permissions: { resource: string; action: string }[];
    };
    const declared = manifest.permissions.map(
      (p) => `${manifest.id}.${p.resource}:${p.action}`,
    );
    const used = requirePermission.mock.calls.map(([key]) => key);
    // list, view-notes (dentro do handler), create, edit (get/put), delete
    expect(used.sort()).toEqual(
      [
        "emergency-contacts.contact:view",
        "emergency-contacts.contact:create",
        "emergency-contacts.contact:edit",
        "emergency-contacts.contact:edit",
        "emergency-contacts.contact:delete",
      ].sort(),
    );
    for (const key of used) expect(declared).toContain(key);
    expect(declared).toContain("emergency-contacts.contact:view-notes");
    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe("POST /contacts: audit", () => {
  it("não grava as observações (PII protegida por view-notes) no audit", async () => {
    const { post, audit } = await activate({});
    const handler = post.mock.calls
      .find(([path]) => path === "/contacts")!
      .at(-1);
    const vars: Record<string, unknown> = {
      teamId: "t1",
      user: { id: "u9", permissions: [] },
    };
    await handler({
      get: (key: string) => vars[key],
      req: {
        json: () =>
          Promise.resolve({
            name: "Plantão NOC",
            phone: "+55 11 4000-1234",
            role: "Infra",
            notes: "Senha do cofre com o líder",
          }),
      },
      json: (body: unknown) => body,
    });
    expect(audit).toHaveBeenCalledTimes(1);
    const [, entry] = audit.mock.calls[0]!;
    expect(entry.action).toBe("contact.create");
    expect(entry.after).toEqual({
      name: "Plantão NOC",
      phone: "+55 11 4000-1234",
      role: "Infra",
    });
    expect("notes" in entry.after).toBe(false);
  });
});

describe("GET /contacts/:id: observações", () => {
  const ID = "11111111-1111-1111-1111-111111111111";
  it.each([
    ["com view-notes", ["emergency-contacts.contact:view-notes"], true],
    ["sem view-notes (só edit)", ["emergency-contacts.contact:edit"], false],
  ])("%s: o detalhe traz observações: %s", async (_, permissions, sees) => {
    const { get } = await activate({});
    const handler = get.mock.calls
      .find(([path]) => path === "/contacts/:id")!
      .at(-1);
    const vars: Record<string, unknown> = {
      teamId: "t1",
      user: { permissions },
    };
    const { contact } = await handler({
      get: (key: string) => vars[key],
      req: { param: () => ID },
      json: (body: unknown) => body,
    });
    expect(contact.name).toBe(ROW.name);
    expect("notes" in contact).toBe(sees);
  });
});

describe("PUT /contacts/:id: observações", () => {
  const ID = "11111111-1111-1111-1111-111111111111";
  const savedNotes = async (permissions: string[]) => {
    const { put, queries } = await activate({});
    const handler = put.mock.calls
      .find(([path]) => path === "/contacts/:id")!
      .at(-1);
    const vars: Record<string, unknown> = {
      teamId: "t1",
      user: { id: "u9", permissions },
    };
    await handler({
      get: (key: string) => vars[key],
      req: {
        param: () => ID,
        json: () =>
          Promise.resolve({
            name: "Plantão NOC",
            phone: "+55 11 4000-1234",
            role: "Infra",
            notes: "valor enviado pelo cliente",
          }),
      },
      json: (body: unknown) => body,
    });
    // update contacts set name,phone,role,notes ... where id, team_id → 6 params; notes é o 4º.
    const update = queries.find((p) => p.length === 6)!;
    return update[3];
  };

  it("sem view-notes preserva as observações atuais (não sobrescreve)", async () => {
    expect(await savedNotes(["emergency-contacts.contact:edit"])).toBe(ROW.notes);
  });

  it("com view-notes salva o valor enviado", async () => {
    expect(
      await savedNotes([
        "emergency-contacts.contact:edit",
        "emergency-contacts.contact:view-notes",
      ]),
    ).toBe("valor enviado pelo cliente");
  });
});

describe("e-mail de boas-vindas", () => {
  const event = { payload: { teamId: "t1", userId: "u1" } };
  const run = async (core: unknown) => {
    const { subscribe, enqueueEmail } = await activate({}, core);
    const [type, handler] = subscribe.mock.calls[0]!;
    expect(type).toBe("team.member_added");
    const tx = () => Promise.resolve([ROW]);
    await handler(tx, event);
    return enqueueEmail;
  };

  it("pega membro e equipe pelo contrato público do core", async () => {
    const list = vi.fn().mockResolvedValue([
      { id: "u0", name: "Outra", email: "outra@x.com" },
      { id: "u1", name: "Ana", email: "ana@x.com" },
    ]);
    const get = vi.fn().mockResolvedValue({ id: "t1", name: "SRE" });
    const enqueueEmail = await run({ members: { list }, teams: { get } });
    expect(list).toHaveBeenCalledWith("t1");
    expect(get).toHaveBeenCalledWith("t1");
    expect(enqueueEmail).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        to: "ana@x.com",
        subject: "Contatos de emergência da equipe SRE",
        dedupeKey: "welcome:t1:u1",
      }),
    );
  });

  it("não envia se o acesso ao core não foi concedido ou o membro não existe", async () => {
    expect(await run({})).not.toHaveBeenCalled();
    const members = { list: vi.fn().mockResolvedValue([]) };
    const teams = { get: vi.fn().mockResolvedValue({ id: "t1", name: "SRE" }) };
    expect(await run({ members, teams })).not.toHaveBeenCalled();
  });
});

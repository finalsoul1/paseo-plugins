import { randomBytes } from "node:crypto";
import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { connect, type Socket } from "node:net";

// Paseo 앱(Origin paseo://app)에서 serve-sim 에 바로 붙지 못하는 두 경로를 이어 준다.
// - /ws: serve-sim 이 Origin 이 자기 주소가 아닌 WebSocket 을 403 으로 막는다(CSRF 방지). Origin 을 빼고 넘긴다.
// - /stream.avcc: fetch 로 읽어야 하는데 serve-sim 이 CORS 헤더를 보내지 않는다. 헤더를 붙여 넘긴다.
// 경로의 임의 토큰을 아는 쪽(이 플러그인의 패널)만 쓸 수 있다.

interface Target {
  port: number;
  basePath: string;
  sockets: Set<Socket>;
}

const DROPPED_HEADERS = new Set(["host", "origin"]);
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  // 보안 출처(paseo://)에서 loopback 으로 가는 요청에 Chromium 이 Private Network Access 확인을 할 수 있다.
  "Access-Control-Allow-Private-Network": "true",
};

export class HelperProxy {
  private server: Server | null = null;
  private listening: Promise<number> | null = null;
  private readonly targets = new Map<string, Target>();

  async register(port: number, basePath: string): Promise<{ baseUrl: string; release: () => void }> {
    const proxyPort = await this.listen();
    const token = randomBytes(16).toString("hex");
    const target: Target = { port, basePath, sockets: new Set() };
    this.targets.set(token, target);
    return {
      baseUrl: `127.0.0.1:${proxyPort}/${token}`,
      release: () => {
        this.targets.delete(token);
        for (const socket of target.sockets) socket.destroy();
      },
    };
  }

  async close(): Promise<void> {
    for (const target of this.targets.values()) for (const socket of target.sockets) socket.destroy();
    this.targets.clear();
    const server = this.server;
    this.server = null;
    this.listening = null;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private resolve(url: string | undefined, endpoint: string): Target | null {
    const [, token, rest] = (url ?? "").match(/^\/([0-9a-f]+)(\/.*)$/) ?? [];
    return token && rest === endpoint ? (this.targets.get(token) ?? null) : null;
  }

  private track(target: Target, ...sockets: Socket[]) {
    for (const socket of sockets) {
      target.sockets.add(socket);
      socket.once("close", () => target.sockets.delete(socket));
    }
  }

  private serveStream(request: IncomingMessage, response: ServerResponse) {
    if (request.method === "OPTIONS") {
      response.writeHead(204, { ...CORS_HEADERS, "Access-Control-Allow-Methods": "GET" }).end();
      return;
    }
    const target = request.method === "GET" ? this.resolve(request.url, "/stream.avcc") : null;
    if (!target) {
      response.writeHead(404).end();
      return;
    }
    const upstream = httpRequest(
      { host: "127.0.0.1", port: target.port, path: `${target.basePath}/stream.avcc`, method: "GET" },
      (reply) => {
        response.writeHead(reply.statusCode ?? 502, { ...CORS_HEADERS, "Content-Type": "application/octet-stream", "Cache-Control": "no-store" });
        reply.pipe(response);
        // pipe 는 upstream 이 끊겨도 response 를 끝내지 않아서, 패널이 끝나지 않는 스트림을 계속 기다린다.
        reply.on("close", () => response.destroy());
      },
    );
    upstream.on("socket", (socket) => this.track(target, socket, request.socket));
    upstream.on("error", () => response.destroy());
    response.on("close", () => upstream.destroy());
    upstream.end();
  }

  private relaySocket(request: IncomingMessage, socket: Socket, head: Buffer) {
    // upgrade 된 소켓에는 http 서버의 error 처리가 떨어져 있다. 없으면 끊긴 소켓 하나로 플러그인 서버가 죽는다.
    socket.on("error", () => socket.destroy());
    const target = this.resolve(request.url, "/ws");
    if (!target) {
      socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
      return;
    }
    const lines = [`GET ${target.basePath}/ws HTTP/1.1`, `Host: 127.0.0.1:${target.port}`];
    for (let index = 0; index < request.rawHeaders.length; index += 2) {
      const name = request.rawHeaders[index];
      if (!DROPPED_HEADERS.has(name.toLowerCase())) lines.push(`${name}: ${request.rawHeaders[index + 1]}`);
    }
    const upstream = connect(target.port, "127.0.0.1", () => {
      upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
      if (head.length > 0) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    this.track(target, socket, upstream);
    const teardown = () => {
      socket.destroy();
      upstream.destroy();
    };
    socket.on("close", teardown);
    upstream.on("error", teardown).on("close", teardown);
  }

  private listen(): Promise<number> {
    this.listening ??= new Promise((resolve, reject) => {
      const server = createServer((request, response) => this.serveStream(request, response));
      server.on("upgrade", (request, socket: Socket, head: Buffer) => this.relaySocket(request, socket, head));
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (typeof address === "object" && address) resolve(address.port);
        else reject(new Error("중계 포트를 못 받았다"));
      });
      this.server = server;
    });
    return this.listening;
  }
}

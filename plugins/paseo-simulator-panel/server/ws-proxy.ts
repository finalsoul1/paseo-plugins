import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import { connect, type Socket } from "node:net";

// serve-sim 은 Origin 이 자기 주소가 아닌 WebSocket 을 403 으로 막는다(CSRF 방지). Paseo 앱의 Origin 은
// paseo://app 이라 직접 붙을 수 없으므로, Origin 을 빼고 그대로 이어 주는 중계를 둔다.
// 경로의 임의 토큰을 아는 쪽(이 플러그인의 패널)만 붙을 수 있다.

interface Target {
  port: number;
  path: string;
  sockets: Set<Socket>;
}

const DROPPED_HEADERS = new Set(["host", "origin"]);

export class WsProxy {
  private server: Server | null = null;
  private listening: Promise<number> | null = null;
  private readonly targets = new Map<string, Target>();

  async register(port: number, path: string): Promise<{ url: string; release: () => void }> {
    const proxyPort = await this.listen();
    const token = randomBytes(16).toString("hex");
    const target: Target = { port, path, sockets: new Set() };
    this.targets.set(token, target);
    return {
      url: `ws://127.0.0.1:${proxyPort}/${token}`,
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

  private listen(): Promise<number> {
    this.listening ??= new Promise((resolve, reject) => {
      const server = createServer((_request, response) => response.writeHead(404).end());
      server.on("upgrade", (request, socket: Socket, head: Buffer) => {
        // upgrade 된 소켓에는 http 서버의 error 처리가 떨어져 있다. 없으면 끊긴 소켓 하나로 플러그인 서버가 죽는다.
        socket.on("error", () => socket.destroy());
        const target = this.targets.get((request.url ?? "").slice(1));
        if (!target) {
          socket.end("HTTP/1.1 404 Not Found\r\n\r\n");
          return;
        }
        const lines = [`GET ${target.path} HTTP/1.1`, `Host: 127.0.0.1:${target.port}`];
        for (let index = 0; index < request.rawHeaders.length; index += 2) {
          const name = request.rawHeaders[index];
          if (!DROPPED_HEADERS.has(name.toLowerCase())) lines.push(`${name}: ${request.rawHeaders[index + 1]}`);
        }
        const upstream = connect(target.port, "127.0.0.1", () => {
          upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
          if (head.length > 0) upstream.write(head);
          socket.pipe(upstream).pipe(socket);
        });
        target.sockets.add(socket).add(upstream);
        const teardown = () => {
          target.sockets.delete(socket);
          target.sockets.delete(upstream);
          socket.destroy();
          upstream.destroy();
        };
        socket.on("error", teardown).on("close", teardown);
        upstream.on("error", teardown).on("close", teardown);
      });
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

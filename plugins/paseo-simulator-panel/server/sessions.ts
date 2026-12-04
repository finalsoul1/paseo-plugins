import { startServeSim, STOP_GRACE_MS, type ServeSimProcess } from "./serve-sim";
import { HelperProxy } from "./helper-proxy";

export interface Lease {
  streamUrl: string;
  avccUrl: string;
  wsUrl: string;
  // serve-sim 이 끝나면(시뮬레이터 종료 등) resolve 된다.
  ended: Promise<void>;
  release: () => void;
}

interface Session {
  udid: string;
  holders: number;
  ready: Promise<ServeSimProcess>;
  ended: Promise<void>;
}

// 같은 시뮬레이터를 여러 창의 패널이 같이 보면 serve-sim 하나를 같이 쓰고, 보는 패널이 없어지면 끈다.
export class SessionManager {
  private readonly sessions = new Map<string, Session>();
  // 끄는 중인 serve-sim 이 끝나기 전에 같은 시뮬레이터로 새로 띄우면 둘이 동시에 캡처한다. 끝날 때까지 기다리려고 둔다.
  private readonly stopping = new Map<string, Promise<void>>();
  private readonly proxy = new HelperProxy();

  async acquire(udid: string): Promise<Lease> {
    const session = this.sessions.get(udid) ?? this.start(udid);
    session.holders += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      session.holders -= 1;
      if (session.holders === 0) this.stop(session);
    };
    try {
      const { port } = await session.ready;
      const path = `/helper/${udid}`;
      const relay = await this.proxy.register(port, path);
      void session.ended.then(relay.release);
      return {
        streamUrl: `http://127.0.0.1:${port}${path}/stream.mjpeg`,
        avccUrl: `http://${relay.baseUrl}/stream.avcc`,
        wsUrl: `ws://${relay.baseUrl}/ws`,
        ended: session.ended,
        release: () => {
          relay.release();
          release();
        },
      };
    } catch (error) {
      release();
      throw error;
    }
  }

  async stopAll(): Promise<void> {
    for (const session of [...this.sessions.values()]) this.stop(session);
    await Promise.all([this.proxy.close(), ...this.stopping.values()]);
  }

  private start(udid: string): Session {
    const ready = (this.stopping.get(udid) ?? Promise.resolve()).then(() => startServeSim(udid));
    const ended = ready.then(
      ({ child }) => new Promise<void>((resolve) => (child.exitCode !== null ? resolve() : child.once("exit", () => resolve()))),
      () => undefined,
    );
    void ready.then(
      ({ child, port }) => {
        console.log(`[simulator-panel] serve-sim 시작: ${udid} pid ${child.pid} port ${port}`);
        child.once("exit", (code, signal) => console.log(`[simulator-panel] serve-sim 종료: ${udid} (${signal ?? code})`));
      },
      (error) => console.error(`[simulator-panel] serve-sim 시작 실패: ${udid}: ${String(error)}`),
    );
    const session: Session = { udid, holders: 0, ready, ended };
    this.sessions.set(udid, session);
    void ended.then(() => {
      if (this.sessions.get(udid) === session) this.sessions.delete(udid);
    });
    return session;
  }

  private stop(session: Session): void {
    if (this.sessions.get(session.udid) === session) this.sessions.delete(session.udid);
    this.stopping.set(session.udid, session.ended);
    void session.ended.then(() => {
      if (this.stopping.get(session.udid) === session.ended) this.stopping.delete(session.udid);
    });
    void session.ready.then(
      ({ child }) => {
        child.kill("SIGTERM");
        const timer = setTimeout(() => child.kill("SIGKILL"), STOP_GRACE_MS);
        child.once("exit", () => clearTimeout(timer));
      },
      () => undefined,
    );
  }
}

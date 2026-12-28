// 화면 테스트용 공용 도구: Vite 개발 서버와 헤드리스 Chromium을 띄우고, 크롬 개발자 프로토콜로 페이지를 다룬다.
// 페이지에서 난 예외와 console.error는 모아 두었다가 takePageErrors()로 꺼낸다.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function freePort() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const value = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return value;
}

export async function until(check, timeoutMs = 30000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { const value = await check(); if (value) return value; } catch { /* 준비 중 */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('개발 서버 또는 Chromium 준비 시간 초과');
}

/**
 * 떠나는 페이지가 그림 메모리를 놓게 하는 식. 크롬이 지난 페이지를 한동안 붙들고 있어서, 맵을 이어 열면 몇 GB가 쌓여
 * 브라우저가 강제로 꺼진다.
 */
export const RELEASE_GRAPHICS = "window.__game?.renderer?.gl?.getExtension('WEBGL_lose_context')?.loseContext(); true";

export class BrowserHarness {
  vite;
  chrome;
  profile;
  socket;
  appUrl;
  requestId = 0;
  navigation = 0;
  requests = new Map();
  pageErrors = [];

  async start() {
    const appPort = await freePort();
    const debugPort = await freePort();
    this.appUrl = `http://127.0.0.1:${appPort}/`;
    this.profile = await mkdtemp(join(tmpdir(), 'untitled-browser-'));
    this.vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'], { stdio: 'ignore' });
    await until(async () => (await fetch(this.appUrl)).ok);
    this.chrome = spawn(process.env.CHROMIUM_PATH || 'chromium', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      `--remote-debugging-port=${debugPort}`, `--user-data-dir=${this.profile}`, 'about:blank'], { stdio: 'ignore' });
    this.chrome.on('error', () => {});
    const tabs = await until(async () => {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
      return list.length ? list : undefined;
    });
    this.socket = new WebSocket(tabs[0].webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { this.socket.onopen = resolve; this.socket.onerror = reject; });
    this.socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.id) { this.requests.get(message.id)?.(message); this.requests.delete(message.id); return; }
      if (message.method === 'Runtime.exceptionThrown') {
        const d = message.params.exceptionDetails;
        this.pageErrors.push(`예외: ${d.exception?.description?.split('\n')[0] ?? d.text}`);
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.pageErrors.push(`console.error: ${message.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`);
      }
    };
    await this.send('Runtime.enable');
  }

  /** 앞으로 여는 모든 페이지에서 게임 코드보다 먼저 돌 스크립트를 넣는다(예: 난수 고정) */
  async addInitScript(source) {
    await this.send('Page.enable');
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source });
  }

  async stop() {
    this.socket?.close();
    const stop = async (child) => {
      if (!child || child.exitCode !== null || !child.pid) return;
      await new Promise((resolve) => { child.once('exit', resolve); child.kill(); });
    };
    await Promise.all([stop(this.chrome), stop(this.vite)]);
    if (this.profile) await rm(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }

  send(method, params = {}, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      const timeout = setTimeout(() => { this.requests.delete(id); reject(new Error(method + ' 시간 초과')); }, timeoutMs);
      this.requests.set(id, (message) => {
        clearTimeout(timeout);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression, timeoutMs = 30000) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }

  /** 모아 둔 페이지 오류를 꺼내고 비운다 */
  takePageErrors() {
    const errors = this.pageErrors;
    this.pageErrors = [];
    return errors;
  }

  /**
   * 저장을 비우고 storage(키 → 문자열)를 넣은 뒤 ?map=…으로 연다. 장면이 준비되면 게임 루프를 멈춘다
   * (테스트가 headlessStep으로 직접 시계를 돌린다).
   */
  async open(map, storage = {}, query = '') {
    // 먼저 같은 출처의 빈 페이지에서 저장을 바꾼다(게임이 열리기 전에 들어가 있어야 한다).
    if (!this.navigation) await this.navigate('?blank=1', () => this.evaluate('document.readyState === "complete"'));
    await this.evaluate(`(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith('untitled-rpg.')) localStorage.removeItem(key);
      const data = ${JSON.stringify(storage)};
      for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value);
      return true;
    })()`);
    const search = `?test=${this.navigation + 1}&map=${map}${query}`;
    for (let attempt = 0; ; attempt++) {
      try {
        await this.navigate(search, () => this.evaluate(`location.search === ${JSON.stringify(search)} && !!window.__game?.scene.getScene('game')?.damageNumbers`));
        break;
      } catch (error) {
        if (attempt >= 1) throw error;
      }
    }
    await this.evaluate('window.__game.loop.sleep(); true');
  }

  async navigate(search, ready) {
    this.navigation++;
    await this.evaluate(RELEASE_GRAPHICS);
    await this.send('Page.navigate', { url: this.appUrl + search });
    await until(ready);
  }
}

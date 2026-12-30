/**
 * BGM과 전투 효과음이 하나의 AudioContext를 공유한다.
 * 브라우저당 AudioContext 1개만 유지해 오디오 스레드·하드웨어 믹서 경합과 메모리 낭비를 막는다.
 * 테스트가 globalThis.AudioContext를 교체하거나 제거하면 새 생성자에 맞춰 다시 만든다.
 */
type AudioContextCtor = typeof AudioContext;

let cachedCtx: AudioContext | undefined;
let cachedCtor: AudioContextCtor | undefined;

export function getSharedAudioContext(): AudioContext | undefined {
  const g = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return undefined;
  if (cachedCtx && cachedCtor === Ctor && cachedCtx.state !== 'closed') {
    return cachedCtx;
  }
  try {
    cachedCtx = new Ctor();
    cachedCtor = Ctor;
    return cachedCtx;
  } catch {
    return undefined;
  }
}

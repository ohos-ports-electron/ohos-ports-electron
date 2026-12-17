// Shared livekit-client assertions used by the standalone OpenHarmony Node demo
// and the Electron-OH renderer demo. UMD so the browser page and Node can both
// consume the exact same code.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LivekitCommonCases = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function bounded(promise, ms, label) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + ': timeout after ' + ms + 'ms')), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  async function until(predicate, label, ms) {
    const end = Date.now() + (ms || 5000);
    while (Date.now() < end) {
      if (await predicate()) return true;
      await sleep(80);
    }
    throw new Error(label + ': condition not observed within ' + (ms || 5000) + 'ms');
  }

  function waitEvent(emitter, name, ms, filter) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        emitter.off(name, handler);
        reject(new Error('等待事件超时: ' + name));
      }, ms);
      function handler(...args) {
        if (filter && !filter(...args)) return;
        clearTimeout(timer);
        emitter.off(name, handler);
        resolve(args);
      }
      emitter.on(name, handler);
    });
  }

  async function fetchJson(url, init) {
    try {
      const response = await fetch(url, init);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } catch (error) {
      const cause = error && error.cause;
      const detail = cause ? `${cause.name || 'cause'}: ${cause.message || cause}${cause.code ? ' [' + cause.code + ']' : ''}` : '';
      throw new Error(`fetch ${url} failed: ${String((error && error.message) || error)}${detail ? ' | ' + detail : ''}`);
    }
  }

  function captureError(fn) {
    try {
      const value = fn();
      return { threw: false, value };
    } catch (error) {
      return { threw: true, name: error && error.name, message: String((error && error.message) || error) };
    }
  }

  // The 6 cases below run on every target. Browser-only probes are asserted per
  // runtime: the library documents `isBrowserSupported()` as the guard, so in the
  // standalone Node runtime the DOM/WebRTC probes must fail loudly instead of
  // silently reporting a capability.
  function commonCases() {
    return [
      {
        name: 'package loads and export surface',
        scope: 'all',
        async run(LK, env, ctx) {
          const required = [
            'Room', 'RoomEvent', 'LocalParticipant', 'RemoteParticipant', 'LocalVideoTrack',
            'LocalAudioTrack', 'RemoteVideoTrack', 'RemoteAudioTrack', 'createLocalTracks',
            'createLocalVideoTrack', 'createLocalAudioTrack', 'Track', 'TrackEvent', 'VideoPresets',
            'VideoQuality', 'ConnectionQuality', 'ConnectionError', 'ConnectionErrorReason',
            'RoomEvent', 'TokenSource', 'decodeTokenPayload', 'getLogger', 'setLogLevel',
            'setLogExtension', 'LoggerNames', 'LogLevel', 'isBrowserSupported', 'supportsAV1',
            'supportsVP9', 'supportsH265', 'supportsAdaptiveStream', 'supportsDynacast',
            'supportsAudioOutputSelection', 'isE2EESupported', 'ExternalE2EEKeyProvider',
            'getBrowser', 'isVideoCodec', 'isAudioCodec',
          ];
          const missing = required.filter((key) => LK[key] === undefined);
          ctx.check('导出的公开 API 均存在', missing.length === 0, required.length + ' exports', { exports: Object.keys(LK).length, missing });
          const room = new LK.Room();
          ctx.check('Room 可构造且初始为 disconnected', room.state === 'disconnected', 'disconnected', room.state);
          await room.disconnect().catch(() => {});
          room.dispose?.();
          ctx.check('RoomEvent 事件名稳定', LK.RoomEvent.Connected === 'connected' && LK.RoomEvent.TrackSubscribed === 'trackSubscribed', ['connected', 'trackSubscribed'], [LK.RoomEvent.Connected, LK.RoomEvent.TrackSubscribed]);
          ctx.check('Track.Source 枚举稳定', LK.Track.Source.Camera === 'camera' && LK.Track.Source.Microphone === 'microphone' && LK.Track.Source.ScreenShare === 'screen_share', ['camera', 'microphone', 'screen_share'], [LK.Track.Source.Camera, LK.Track.Source.Microphone, LK.Track.Source.ScreenShare]);
          return { exports: Object.keys(LK).length, missing };
        },
      },
      {
        name: 'package identity matches frozen input',
        scope: 'all',
        async run(LK, env, ctx) {
          const meta = env.packageMeta;
          ctx.check('运行时加载的是预期包名', !!meta && meta.name === env.packageName, env.packageName, meta && meta.name);
          ctx.check('包版本与锁定输入一致', !!meta && meta.version === env.packageVersion, env.packageVersion, meta && meta.version);
          ctx.check('UMD 与 ESM 入口声明存在', !!meta && !!meta.main && !!meta.module, 'main + module', meta && { main: meta.main, module: meta.module });
          ctx.check('运行时从真实分发包入口加载', LK.LivekitClient !== undefined ? true : typeof LK.Room === 'function', 'UMD/ESM module object', typeof LK.Room);
          const dist = meta && meta.distFiles;
          ctx.check('发布包包含 UMD/ESM 与两个 Worker 产物', Array.isArray(dist && dist.umdWorkers) && dist.umdWorkers.length === 2 && dist.umd === true && dist.esm === true, ['livekit-client.umd.js', 'livekit-client.esm.mjs', '2 workers'], dist);
          if (!env.isNode) {
            ctx.check('渲染进程加载的 UMD 与分发包内文件同哈希', env.assetSha256 === env.packageMeta.distFiles.umdSha256, env.packageMeta.distFiles.umdSha256, env.assetSha256);
          }
          return { name: meta && meta.name, version: meta && meta.version };
        },
      },
      {
        name: 'capability detection guards and parity',
        scope: 'all',
        async run(LK, env, ctx) {
          const supported = LK.isBrowserSupported();
          if (env.isNode) {
            ctx.check('无 WebRTC 的独立 Node 运行时明确报告不支持', supported === false, false, supported);
            ctx.check('自适应流检测在无 DOM 观察器时为 false', LK.supportsAdaptiveStream() === false, false, LK.supportsAdaptiveStream());
            const dynacast = captureError(() => LK.supportsDynacast());
            ctx.check('依赖 WebRTC 全局的能力探测以 ReferenceError 失败而非假阳性', dynacast.threw && dynacast.name === 'ReferenceError', 'ReferenceError', dynacast);
            const av1 = captureError(() => LK.supportsAV1());
            ctx.check('编解码能力探测以 ReferenceError 失败而非假阳性', av1.threw && av1.name === 'ReferenceError', 'ReferenceError', av1);
            const sink = captureError(() => LK.supportsAudioOutputSelection());
            ctx.check('音频输出选择探测以 ReferenceError 失败而非假阳性', sink.threw && sink.name === 'ReferenceError', 'ReferenceError', sink);
          } else {
            const independent = typeof RTCPeerConnection !== 'undefined' && (('addTransceiver' in RTCPeerConnection.prototype) || ('addTrack' in RTCPeerConnection.prototype)) && typeof WeakRef !== 'undefined' && 'hasOwn' in Object;
            ctx.check('浏览器支持判断与独立探测一致', supported === independent, independent, supported);
            ctx.check('自适应流检测与 ResizeObserver/IntersectionObserver 一致', LK.supportsAdaptiveStream() === (typeof ResizeObserver !== 'undefined' && typeof IntersectionObserver !== 'undefined'), 'observers present', LK.supportsAdaptiveStream());
            ctx.check('Dynacast 检测与 addTransceiver 一致', LK.supportsDynacast() === ('addTransceiver' in RTCPeerConnection.prototype), 'addTransceiver', LK.supportsDynacast());
            const caps = RTCRtpSender.getCapabilities ? RTCRtpSender.getCapabilities('video') : null;
            const codecs = caps ? caps.codecs.map((c) => c.mimeType.toLowerCase()) : [];
            ctx.check('AV1/VP9/H265 检测与真实编解码能力一致', LK.supportsAV1() === codecs.includes('video/av1') && LK.supportsVP9() === codecs.includes('video/vp9') && LK.supportsH265() === codecs.includes('video/h265'), codecs.filter((c) => /av1|vp9|h265/.test(c)), { av1: LK.supportsAV1(), vp9: LK.supportsVP9(), h265: LK.supportsH265() });
            const audio = document.createElement('audio');
            ctx.check('音频输出选择检测与 setSinkId 一致', LK.supportsAudioOutputSelection() === ('setSinkId' in audio), 'setSinkId', LK.supportsAudioOutputSelection());
            const browser = LK.getBrowser();
            ctx.check('浏览器识别给出 Chrome 与真实 UA 版本', browser.name === 'Chrome' && !!browser.version, 'Chrome + version', browser);
            ctx.check('安全上下文与 WebCrypto 可用', globalThis.isSecureContext === true && !!(globalThis.crypto && globalThis.crypto.subtle), 'secure + subtle', { secureContext: globalThis.isSecureContext, subtle: !!(globalThis.crypto && globalThis.crypto.subtle) });
          }
          const e2ee = LK.isE2EESupported();
          if (env.isNode) {
            ctx.check('独立 Node 运行时 E2EE 明确不可用', e2ee === false, false, e2ee);
          } else {
            const transform = typeof globalThis.RTCRtpScriptTransform !== 'undefined';
            const encoded = typeof globalThis.RTCRtpSender !== 'undefined' && typeof RTCRtpSender.prototype.createEncodedStreams === 'function';
            ctx.check('E2EE 支持判断与 insertable streams/script transform 一致', e2ee === (transform || encoded), transform || encoded, { e2ee, transform, encoded });
          }
          return { isBrowserSupported: supported };
        },
      },
      {
        name: 'logger level filtering and extension',
        scope: 'all',
        async run(LK, env, ctx) {
          const captured = [];
          const logger = LK.getLogger(LK.LoggerNames.Room);
          try {
            LK.setLogLevel(LK.LogLevel.warn, LK.LoggerNames.Room);
            LK.setLogExtension((level, message, context) => captured.push({ level, message, context }), logger);
            logger.info('info-should-drop');
            logger.debug('debug-should-drop');
            logger.warn('warn-should-pass', { k: 'v' });
            ctx.check('低于阈值的日志被过滤，warn 被扩展捕获', captured.length === 1 && captured[0].message === 'warn-should-pass', '1 warn', captured.map((c) => c.message));
            ctx.check('扩展收到级别与上下文', captured[0] && captured[0].level === 3 && captured[0].context && captured[0].context.k === 'v', { level: 3, k: 'v' }, captured[0] && { level: captured[0].level, context: captured[0].context });
            const contextual = LK.getLogger(LK.LoggerNames.Room, () => ({ participant: 'alice' }));
            contextual.error('ctx-should-merge', { k2: 'v2' });
            const last = captured[captured.length - 1];
            ctx.check('上下文 logger 合并静态与调用时上下文', last && last.message === 'ctx-should-merge' && last.context.participant === 'alice' && last.context.k2 === 'v2', { participant: 'alice', k2: 'v2' }, last && last.context);
            LK.setLogLevel(LK.LogLevel.info, LK.LoggerNames.Room);
            logger.info('info-after-restore');
            ctx.check('恢复级别后 info 重新输出', captured[captured.length - 1].message === 'info-after-restore', 'info-after-restore', captured[captured.length - 1].message);
          } finally {
            // setLogExtension installs a methodFactory that always calls the
            // extension; restoring level alone would leave a dangling hook.
            LK.setLogExtension(() => {}, logger);
            LK.setLogLevel(LK.LogLevel.info);
          }
          return { captured: captured.length };
        },
      },
      {
        name: 'JWT decoding and literal token source',
        scope: 'all',
        async run(LK, env, ctx) {
          const encode = (value) => btoa(unescape(encodeURIComponent(JSON.stringify(value)))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
          const payload = { exp: Math.floor(Date.now() / 1000) + 600, iss: 'devkey', sub: 'alice-id', name: 'alice', video: { room: 'room-livekit-token', roomJoin: true } };
          const jwt = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.fixture-signature`;
          const decoded = LK.decodeTokenPayload(jwt);
          ctx.check('JWT 载荷解码出参与者与房间信息', decoded.sub === 'alice-id' && decoded.name === 'alice' && decoded.video && decoded.video.room === 'room-livekit-token', { sub: 'alice-id', name: 'alice', room: 'room-livekit-token' }, { sub: decoded.sub, name: decoded.name, room: decoded.video && decoded.video.room });
          const malformed = captureError(() => LK.decodeTokenPayload('not-a-jwt'));
          ctx.check('非法令牌显式报错而不是返回空载荷', malformed.threw, 'throws', malformed);
          const literal = LK.TokenSource.literal({ serverUrl: 'wss://literal.example.test', participantToken: jwt });
          const literalResponse = await literal.fetch();
          ctx.check('字面令牌源原样返回配置', literalResponse.serverUrl === 'wss://literal.example.test' && literalResponse.participantToken === jwt, { serverUrl: 'wss://literal.example.test', participantToken: 'jwt' }, { serverUrl: literalResponse.serverUrl, tokenLength: String(literalResponse.participantToken).length });
          return { sub: decoded.sub };
        },
      },
      {
        name: 'unreachable connect fails with classified error',
        scope: 'all',
        async run(LK, env, ctx) {
          const room = new LK.Room({ rtcConfig: { iceTransportPolicy: 'all' } });
          let failure = null;
          const started = Date.now();
          const url = env.isNode ? 'ws://127.0.0.1:1' : env.serverUrl;
          console.log('[case] invalid connect: ' + url);
          try {
            await bounded(room.connect(url, 'invalid-token', { websocketTimeout: 4000, peerConnectionTimeout: 4000, maxRetries: 0 }), 15000, 'connect');
          } catch (error) {
            failure = { name: error && error.name, reason: error && error.reason, message: String((error && error.message) || error), stack: String((error && error.stack) || '') };
          } finally {
            console.log('[case] invalid connect failure ' + JSON.stringify(failure));
            await bounded(room.disconnect().catch(() => {}), 5000, 'disconnect').catch((error) => console.log('[case] disconnect bound: ' + error.message));
            room.dispose?.();
            console.log('[case] unreachable: cleanup done state=' + room.state);
          }
          ctx.check('无效凭据不会建立连接', !!failure, 'throws', failure && failure.message);
          if (env.isNode) {
            ctx.check('独立 Node 运行时在连接前由支持性守卫拒绝', !!failure && /doesn't seem to be supported/.test(failure.message), "LiveKit doesn't seem to be supported on this browser", failure && failure.message);
          } else {
            ctx.check('无效令牌归类为 ConnectionError 且带可区分原因', !!failure && failure.name === 'ConnectionError' && Number.isFinite(failure.reason), 'ConnectionError + numeric reason', failure && { name: failure.name, reason: failure.reason });
          }
          ctx.check('失败后 Room 回到可用的断开状态', room.state === 'disconnected', 'disconnected', room.state);
          return { failure, ms: Date.now() - started };
        },
      },
      {
        name: 'E2EE key provider derivation',
        scope: 'all',
        async run(LK, env, ctx) {
          const provider = new LK.ExternalE2EEKeyProvider();
          ctx.check('共享口令 KeyProvider 构造成功且标记 sharedKey', provider.getOptions().sharedKey === true, true, provider.getOptions().sharedKey);
          await bounded(provider.setKey('ohpt-livekit-e2ee-passphrase'), 8000, 'setKey');
          ctx.check('PBKDF2 口令派生完成（setKey 不抛错）', true, 'resolved', 'resolved');
          if (env.isNode) {
            const refused = captureError(() => new LK.Room({ e2ee: { keyProvider: provider } }));
            ctx.check('不支持的运行时显式拒绝 E2EE 房间而不是静默降级', refused.threw && refused.name === 'DeviceUnsupportedError', 'DeviceUnsupportedError', refused);
          } else {
            const room = new LK.Room({ e2ee: { keyProvider: provider } });
            ctx.check('Room 接受 E2EE 配置且保持初始状态', room.state === 'disconnected', 'disconnected', room.state);
            await room.disconnect().catch(() => {});
            room.dispose?.();
          }
          return { sharedKey: true, supported: LK.isE2EESupported() };
        },
      },
    ];
  }

  // Electron/Chromium only: real WebRTC media and signalling against the local
  // LiveKit fixture. Every observation comes from the packaged SDK plus real
  // camera/microphone/Chromium resources.
  function electronCases() {
    function roomOptions(env, extra) {
      return { rtcConfig: { iceTransportPolicy: 'all' }, ...(extra || {}) };
    }

    async function connect(room, env, token) {
      console.log('[trace] peers connect start');
      try {
        await bounded(room.connect(env.serverUrl, token, { websocketTimeout: 10000, peerConnectionTimeout: 30000 }), 45000, 'Room.connect');
        console.log('[trace] peers connect resolved state=' + room.state);
      } catch (error) {
        console.log('[trace] peers connect rejected ' + (error && error.name) + ' ' + (error && error.message) + ' stack=' + String((error && error.stack) || '').replace(/\n/g, ' <- '));
        throw error;
      }
    }

    async function peers(LK, env, action, optionsA, optionsB) {
      const a = new LK.Room(roomOptions(env, optionsA));
      const b = new LK.Room(roomOptions(env, optionsB));
      try {
        await Promise.all([connect(a, env, env.tokenA), connect(b, env, env.tokenB)]);
        await until(() => a.remoteParticipants.has('bob') && b.remoteParticipants.has('alice'), 'participants visible', 10000);
        return await action(a, b);
      } finally {
        await Promise.allSettled([bounded(a.disconnect(), 5000, 'teardown A').catch(() => {}), bounded(b.disconnect(), 5000, 'teardown B').catch(() => {})]);
        a.dispose?.();
        b.dispose?.();
      }
    }

    async function requireCapture(ctx, kinds) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('采集 API 不可用');
      ctx.check('媒体采集 API 可用', true, 'getUserMedia', 'getUserMedia');
      return kinds;
    }

    async function cameraTrack(LK) {
      return bounded(LK.createLocalVideoTrack(), 10000, 'createLocalVideoTrack');
    }

    async function microphoneTrack(LK) {
      return bounded(LK.createLocalAudioTrack(), 10000, 'createLocalAudioTrack');
    }

    return [
      {
        name: 'room connect and participant lifecycle',
        scope: 'electron',
        async run(LK, env, ctx) {
          const options = { rtcConfig: { iceTransportPolicy: 'all' } };
          const alice = new LK.Room(options);
          const bob = new LK.Room(options);
          try {
            await connect(alice, env, env.tokenA);
            ctx.check('入会后状态与身份正确', alice.state === 'connected' && alice.localParticipant.identity === 'alice', { state: 'connected', identity: 'alice' }, { state: alice.state, identity: alice.localParticipant.identity });
            const seen = waitEvent(alice, LK.RoomEvent.ParticipantConnected, 15000, (p) => p.identity === 'bob');
            await connect(bob, env, env.tokenB);
            const [bobParticipant] = await seen;
            await until(() => alice.getParticipantByIdentity('bob') !== undefined, 'bob in participant map', 8000);
            ctx.check('第二参与者入会触发 ParticipantConnected 并进入参与者表', !!bobParticipant && alice.getParticipantByIdentity('bob') === bobParticipant && alice.remoteParticipants.size === 1, true, { remoteParticipants: alice.remoteParticipants.size, identity: bobParticipant && bobParticipant.identity });
            const renamed = waitEvent(alice, LK.RoomEvent.ParticipantNameChanged, 15000, (_n, p) => p.identity === 'bob');
            const meta = waitEvent(alice, LK.RoomEvent.ParticipantMetadataChanged, 15000, (_m, p) => p.identity === 'bob');
            const attrs = waitEvent(alice, LK.RoomEvent.ParticipantAttributesChanged, 15000, (_a, p) => p.identity === 'bob');
            await bob.localParticipant.setName('Bob');
            await bob.localParticipant.setMetadata('{"role":"tester"}');
            await bob.localParticipant.setAttributes({ team: 'qa' });
            await Promise.all([renamed, meta, attrs]);
            await until(() => {
              const r = alice.getParticipantByIdentity('bob');
              return r && r.name === 'Bob' && r.metadata === '{"role":"tester"}' && r.attributes && r.attributes.team === 'qa';
            }, 'bob metadata sync', 8000);
            const remote = alice.getParticipantByIdentity('bob');
            ctx.check('远端参与者名称/元数据/属性同步', remote.name === 'Bob' && remote.metadata === '{"role":"tester"}' && remote.attributes.team === 'qa', { name: 'Bob', metadata: '{"role":"tester"}', team: 'qa' }, { name: remote.name, metadata: remote.metadata, attributes: remote.attributes });
            const left = waitEvent(alice, LK.RoomEvent.ParticipantDisconnected, 10000, (p) => p.identity === 'bob');
            await bob.disconnect();
            await left;
            ctx.check('参与者离开触发事件并从参与者表移除', !alice.remoteParticipants.has('bob') && alice.remoteParticipants.size === 0, true, alice.remoteParticipants.size);
            return { participants: 2, identity: alice.localParticipant.identity };
          } finally {
            await alice.disconnect().catch(() => {});
            await bob.disconnect().catch(() => {});
            alice.dispose?.();
            bob.dispose?.();
          }
        },
      },
      {
        name: 'camera publish and remote subscribe with RTC stats',
        scope: 'electron',
        async run(LK, env, ctx) {
          await requireCapture(ctx, ['camera']);
          return peers(LK, env, async (a, b) => {
            const local = await cameraTrack(LK);
            const quality = [];
            const onQuality = (value, participant) => quality.push({ value, stored: participant.connectionQuality });
            a.on(LK.RoomEvent.ConnectionQualityChanged, onQuality);
            try {
              const subscribed = waitEvent(b, LK.RoomEvent.TrackSubscribed, 20000, (_t, p) => p.source === LK.Track.Source.Camera);
              const publication = await bounded(a.localParticipant.publishTrack(local, { source: LK.Track.Source.Camera, simulcast: false }), 15000, 'publishTrack');
              const [remote, remotePublication] = await subscribed;
              ctx.check('本地相机发布且对端订阅同一轨道', !!publication.trackSid && remotePublication.trackSid === publication.trackSid && remote.kind === 'video', 'camera track subscribed', { localSid: publication.trackSid, remoteSid: remotePublication.trackSid });
              const el = remote.attach();
              el.autoplay = true;
              el.muted = true;
              document.body.appendChild(el);
              await el.play().catch(() => {});
              await until(() => el.videoWidth > 0 && el.readyState >= 2, 'remote decoded video', 15000);
              ctx.check('远端视频真实解码出画面', el.videoWidth > 0 && el.videoHeight > 0, 'decoded frame > 0', { width: el.videoWidth, height: el.videoHeight });
              await until(() => quality.length > 0, 'ConnectionQualityChanged', 10000);
              const last = quality[quality.length - 1];
              ctx.check('连接质量事件取值合法且写入参与者', Object.values(LK.ConnectionQuality).includes(last.value) && last.stored === last.value, 'quality value stored', last);
              const firstReport = Array.from((await remote.getRTCStatsReport()).values());
              await sleep(1200);
              const senderReport = Array.from((await local.getRTCStatsReport()).values());
              const receiverReport = Array.from((await remote.getRTCStatsReport()).values());
              const outbound = senderReport.find((r) => r.type === 'outbound-rtp' && r.kind === 'video');
              const inbound = receiverReport.find((r) => r.type === 'inbound-rtp' && r.kind === 'video');
              const previous = firstReport.find((r) => r.type === 'inbound-rtp' && r.kind === 'video');
              ctx.check('真实 RTC 报告含发送/接收字节与丢包抖动', !!outbound && !!inbound && Number.isFinite(outbound.bytesSent) && Number.isFinite(inbound.packetsLost) && Number.isFinite(inbound.jitter), 'outbound + inbound rows', { bytesSent: outbound && outbound.bytesSent, packetsLost: inbound && inbound.packetsLost, jitter: inbound && inbound.jitter });
              ctx.check('统计刷新后字节与时间戳递增，可计算码率', !!previous && inbound.timestamp > previous.timestamp && inbound.bytesReceived > previous.bytesReceived, 'increasing counters', { before: previous && previous.bytesReceived, after: inbound && inbound.bytesReceived });
              remote.detach(el);
              el.remove();
              return { localSid: publication.trackSid, width: el.videoWidth, bytesReceived: inbound.bytesReceived };
            } finally {
              a.off(LK.RoomEvent.ConnectionQualityChanged, onQuality);
              await a.localParticipant.unpublishTrack(local).catch(() => {});
              local.stop();
            }
          });
        },
      },
      {
        name: 'microphone publish mute and remote track events',
        scope: 'electron',
        async run(LK, env, ctx) {
          await requireCapture(ctx, ['microphone']);
          return peers(LK, env, async (a, b) => {
            const local = await microphoneTrack(LK);
            try {
              const subscribed = waitEvent(b, LK.RoomEvent.TrackSubscribed, 20000, (_t, p) => p.source === LK.Track.Source.Microphone);
              const publication = await bounded(a.localParticipant.publishTrack(local, { source: LK.Track.Source.Microphone }), 15000, 'publishTrack');
              const [remote] = await subscribed;
              ctx.check('本地麦克风发布且对端订阅', remote.kind === 'audio' && remote.sid === publication.trackSid, 'audio track subscribed', { sid: publication.trackSid });
              const muted = waitEvent(b, LK.RoomEvent.TrackMuted, 10000, (p) => p.trackSid === publication.trackSid);
              await local.mute();
              await muted;
              ctx.check('静音后远端收到 TrackMuted', local.isMuted === true, true, local.isMuted);
              await local.unmute();
              const unpublished = waitEvent(b, LK.RoomEvent.TrackUnpublished, 10000, (p) => p.trackSid === publication.trackSid);
              await a.localParticipant.unpublishTrack(local);
              await unpublished;
              ctx.check('取消发布后远端收到 TrackUnpublished 且本地列表移除', !a.localParticipant.trackPublications.has(publication.trackSid), true, [...a.localParticipant.trackPublications.keys()]);
              const audioReport = Array.from((await remote.getRTCStatsReport().catch(() => new Map())).values());
              const inbound = audioReport.find((r) => r.type === 'inbound-rtp' && r.kind === 'audio');
              ctx.check('音频接收统计可读（真实包计数）', !inbound || Number.isFinite(inbound.packetsReceived), 'inbound audio row or unavailable', inbound && { packetsReceived: inbound.packetsReceived });
              return { sid: publication.trackSid };
            } finally {
              await a.localParticipant.unpublishTrack(local).catch(() => {});
              local.stop();
            }
          });
        },
      },
      {
        name: 'data messages and DTMF delivery',
        scope: 'electron',
        async run(LK, env, ctx) {
          return peers(LK, env, async (a, b) => {
            const packets = [];
            const onData = (payload, participant, kind, topic) => packets.push({ text: new TextDecoder().decode(payload), identity: participant && participant.identity, kind, topic });
            b.on(LK.RoomEvent.DataReceived, onData);
            const dtmf = [];
            const onDtmf = (value) => dtmf.push({ code: value.code, digit: value.digit });
            b.on(LK.RoomEvent.SipDTMFReceived, onDtmf);
            try {
              await a.localParticipant.publishData(new TextEncoder().encode('reliable-hello'), { reliable: true, topic: 'chat' });
              await a.localParticipant.publishData(new TextEncoder().encode('lossy-world'), { reliable: false, topic: 'chat' });
              await until(() => packets.some((p) => p.text === 'reliable-hello'), 'reliable data', 10000);
              await sleep(250);
              ctx.check('可靠消息完整到达且携带参与者与主题', packets.some((p) => p.text === 'reliable-hello' && p.identity === 'alice' && p.topic === 'chat') && packets.every((p) => ['reliable-hello', 'lossy-world'].includes(p.text)), 'reliable-hello from alice on chat', packets);
              for (const digit of '1234') await a.localParticipant.publishDtmf(Number(digit), digit);
              await until(() => dtmf.length >= 4, 'DTMF delivery', 10000);
              ctx.check('DTMF 数字与码按 1234 顺序到达', dtmf.slice(0, 4).every((v, i) => v.digit === String(i + 1) && v.code === i + 1), '1..4 in order', dtmf.slice(0, 4));
              return { packets: packets.length, dtmf: dtmf.length };
            } finally {
              b.off(LK.RoomEvent.DataReceived, onData);
              b.off(LK.RoomEvent.SipDTMFReceived, onDtmf);
            }
          });
        },
      },
      {
        name: 'unpublish and disconnect release media',
        scope: 'electron',
        async run(LK, env, ctx) {
          await requireCapture(ctx, ['camera']);
          const options = { rtcConfig: { iceTransportPolicy: 'all' } };
          const a = new LK.Room(options);
          const b = new LK.Room(options);
          let local;
          try {
            await Promise.all([connect(a, env, env.tokenA), connect(b, env, env.tokenB)]);
            await until(() => a.remoteParticipants.has('bob') && b.remoteParticipants.has('alice'), 'participants visible', 10000);
            local = await cameraTrack(LK);
            const subscribed = waitEvent(b, LK.RoomEvent.TrackSubscribed, 20000, (_t, p) => p.source === LK.Track.Source.Camera);
            const publication = await a.localParticipant.publishTrack(local, { source: LK.Track.Source.Camera, simulcast: false });
            const [remote] = await subscribed;
            const el = remote.attach();
            document.body.appendChild(el);
            await el.play().catch(() => {});
            await until(() => el.videoWidth > 0, 'remote decoded video', 15000);
            const unpublished = waitEvent(b, LK.RoomEvent.TrackUnpublished, 10000, (p) => p.trackSid === publication.trackSid);
            await a.localParticipant.unpublishTrack(local, true);
            await unpublished;
            ctx.check('取消发布后远端收到事件且发布列表移除', !a.localParticipant.trackPublications.has(publication.trackSid), true, [...a.localParticipant.trackPublications.keys()]);
            ctx.check('停止的采集轨已释放', local.mediaStreamTrack.readyState === 'ended', 'ended', local.mediaStreamTrack.readyState);
            const disconnected = waitEvent(b, LK.RoomEvent.ParticipantDisconnected, 10000, (p) => p.identity === 'alice');
            await a.disconnect();
            await disconnected;
            ctx.check('断开后状态为 disconnected 且对端收到 ParticipantDisconnected', a.state === 'disconnected', 'disconnected', a.state);
            remote.detach(el);
            el.remove();
            return { sid: publication.trackSid, mediaState: local.mediaStreamTrack.readyState };
          } finally {
            await a.disconnect().catch(() => {});
            await b.disconnect().catch(() => {});
            if (local) local.stop();
            a.dispose?.();
            b.dispose?.();
          }
        },
      },
      {
        name: 'token endpoint fetch caches and refreshes',
        scope: 'electron',
        async run(LK, env, ctx) {
          const options = { roomName: 'room-livekit-token', participantName: 'alice', participantIdentity: 'alice-id' };
          const source = LK.TokenSource.endpoint(env.tokenEndpoint);
          const before = (await (await fetch(env.tokenStatsUrl)).json()).count;
          const first = await bounded(source.fetch(options), 10000, 'TokenSource.fetch');
          ctx.check('令牌端点返回服务器地址与参与者令牌', first.serverUrl === 'wss://lk.example.test' && typeof first.participantToken === 'string', { serverUrl: 'wss://lk.example.test', participantToken: 'jwt' }, { serverUrl: first.serverUrl, tokenBytes: String(first.participantToken).length });
          const stats1 = await (await fetch(env.tokenStatsUrl)).json();
          const second = await bounded(source.fetch(options), 10000, 'TokenSource.fetch cached');
          const stats2 = await (await fetch(env.tokenStatsUrl)).json();
          ctx.check('未过期令牌命中缓存，重复请求不增加服务端调用', stats1.count === before + 1 && stats2.count === before + 1 && second.participantToken === first.participantToken, 'one call then cache hit', { before, after1: stats1.count, after2: stats2.count });
          const forced = await bounded(source.fetch(options, true), 10000, 'TokenSource.fetch forced');
          const stats3 = await (await fetch(env.tokenStatsUrl)).json();
          ctx.check('强制刷新重新请求服务端', stats3.count === before + 2 && typeof forced.participantToken === 'string', 'two calls', stats3.count);
          const body = stats3.bodies[stats3.bodies.length - 1] || {};
          ctx.check('端点请求体携带房间与参与者身份', body.room_name === 'room-livekit-token' && body.participant_identity === 'alice-id' && body.participant_name === 'alice', { room_name: 'room-livekit-token', participant_identity: 'alice-id' }, body);
          const decoded = LK.decodeTokenPayload(forced.participantToken);
          ctx.check('端点签发的令牌可解码并指向请求的房间', decoded.sub === 'alice-id' && decoded.video && decoded.video.room === 'room-livekit-token', { sub: 'alice-id', room: 'room-livekit-token' }, { sub: decoded.sub, room: decoded.video && decoded.video.room });
          return { calls: stats3.count };
        },
      },
      {
        name: 'own-window screen share ended by source',
        scope: 'electron',
        async run(LK, env, ctx) {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) throw new Error('系统无 getDisplayMedia');
          if (!env.screenFixture) throw new Error('缺少自家窗口采集夹具');
          return peers(LK, env, async (a, b) => {
            const fixture = await env.screenFixture.start();
            ctx.check('采集夹具提供自家 Demo 窗口标识', !!fixture.sourceId, 'media source id', fixture);
            let screen;
            try {
              const incoming = waitEvent(b, LK.RoomEvent.TrackSubscribed, 20000, (_t, p) => p.source === LK.Track.Source.ScreenShare);
              screen = await bounded(a.localParticipant.setScreenShareEnabled(true), 15000, 'setScreenShareEnabled');
              const ended = waitEvent(screen.track, LK.TrackEvent.Ended, 20000);
              const unpublished = waitEvent(b, LK.RoomEvent.TrackUnpublished, 15000, (p) => p.trackSid === screen.trackSid);
              const [remote] = await incoming;
              const settings = screen.track.mediaStreamTrack.getSettings();
              const windowLevel = settings.displaySurface === 'window' || (Math.abs((settings.width || 0) - fixture.width) <= 32 && Math.abs((settings.height || 0) - fixture.height) <= 32);
              ctx.check('捕获源为窗口级（displaySurface=window 或尺寸与夹具窗口一致）', windowLevel, { displaySurface: 'window', width: fixture.width, height: fixture.height }, { displaySurface: settings.displaySurface, width: settings.width, height: settings.height });
              const el = remote.attach();
              el.autoplay = true;
              el.muted = true;
              document.body.appendChild(el);
              await el.play().catch(() => {});
              await until(() => el.videoWidth > 0, 'remote screen decoded', 15000);
              ctx.check('屏幕轨来源正确且对端解码呈现', screen.source === LK.Track.Source.ScreenShare && el.videoWidth > 0, { source: 'screen_share', width: '>0' }, { source: screen.source, width: el.videoWidth });
              await env.screenFixture.end();
              await ended;
              ctx.check('真实源结束触发 TrackEvent.Ended', true, 'TrackEvent.Ended', 'ended');
              await until(() => !a.localParticipant.trackPublications.has(screen.trackSid), 'screen local unpublished', 8000);
              await unpublished;
              ctx.check('结束后屏幕发布清理且远端收到 TrackUnpublished', !a.localParticipant.trackPublications.has(screen.trackSid), true, [...a.localParticipant.trackPublications.keys()]);
              remote.detach(el);
              el.remove();
              return { sid: screen.trackSid, width: el.videoWidth };
            } finally {
              await env.screenFixture.end().catch(() => {});
              await a.localParticipant.setScreenShareEnabled(false).catch(() => {});
            }
          });
        },
      },
    ];
  }

  return { commonCases, electronCases, helpers: { bounded, until, waitEvent, sleep, captureError } };
});

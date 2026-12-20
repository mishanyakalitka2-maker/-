import type {
  ClientToServerMsg,
  PublicServerInfo,
  RemotePlayerState,
  RoomChatMessage,
  ServerToClientMsg,
} from './multiplayerTypes';

export async function fetchPublicServers(): Promise<PublicServerInfo[]> {
  const res = await fetch('/api/servers');
  if (!res.ok) throw new Error('Failed to load servers');
  const data = (await res.json()) as { ok: boolean; servers?: PublicServerInfo[] };
  return data.servers ?? [];
}

export async function createPublicServer(params: {
  name: string;
  pvpEnabled: boolean;
  maxPlayers: number;
}): Promise<PublicServerInfo> {
  const res = await fetch('/api/servers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { ok: boolean; server?: PublicServerInfo; error?: string };
  if (!res.ok || !data.ok || !data.server) {
    throw new Error(data.error ?? 'Не удалось создать сервер');
  }
  return data.server;
}

export interface MultiplayerCallbacks {
  onInit: (payload: {
    selfId: string;
    server: PublicServerInfo;
    players: RemotePlayerState[];
    chat: RoomChatMessage[];
  }) => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerState: (player: RemotePlayerState) => void;
  onPlayerLeft: (playerId: string, name: string) => void;
  onPvpDamaged: (evt: Extract<ServerToClientMsg, { type: 'pvp:damaged' }>) => void;
  onPlayerRespawned: (evt: Extract<ServerToClientMsg, { type: 'player:respawned' }>) => void;
  onGangJoinRequest: (evt: Extract<ServerToClientMsg, { type: 'gang:join_request' }>) => void;
  onGangJoinResult: (evt: Extract<ServerToClientMsg, { type: 'gang:join_result' }>) => void;
  onGangInterrogationStarted: (evt: Extract<ServerToClientMsg, { type: 'gang:interrogation_started' }>) => void;
  onGangInterrogationMsg: (evt: Extract<ServerToClientMsg, { type: 'gang:interrogation_msg' }>) => void;
  onChatMessage: (msg: RoomChatMessage) => void;
  onError: (message: string) => void;
  onDisconnect: (reason: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private closedManually = false;
  private callbacks: MultiplayerCallbacks;

  public selfId: string | null = null;
  public serverInfo: PublicServerInfo | null = null;
  public connected = false;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(joinPayload: Omit<Extract<ClientToServerMsg, { type: 'join' }>, 'type'>) {
    this.disconnect(true);
    this.closedManually = false;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/multiplayer`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.send({ type: 'join', ...joinPayload });
      this.pingTimer = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          this.send({ type: 'ping' });
        }
      }, 15_000);
    };

    ws.onmessage = (ev) => {
      let msg: ServerToClientMsg;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMsg;
      } catch {
        return;
      }
      if (msg.type === 'pong') return;
      if (msg.type === 'init') {
        this.selfId = msg.selfId;
        this.serverInfo = msg.server;
        this.connected = true;
        this.callbacks.onInit({
          selfId: msg.selfId,
          server: msg.server,
          players: msg.players,
          chat: msg.chat,
        });
        return;
      }
      if (msg.type === 'player:joined') {
        this.callbacks.onPlayerJoined(msg.player);
        return;
      }
      if (msg.type === 'player:state') {
        this.callbacks.onPlayerState(msg.player);
        return;
      }
      if (msg.type === 'player:left') {
        this.callbacks.onPlayerLeft(msg.playerId, msg.name);
        return;
      }
      if (msg.type === 'pvp:damaged') {
        this.callbacks.onPvpDamaged(msg);
        return;
      }
      if (msg.type === 'player:respawned') {
        this.callbacks.onPlayerRespawned(msg);
        return;
      }
      if (msg.type === 'gang:join_request') {
        this.callbacks.onGangJoinRequest(msg);
        return;
      }
      if (msg.type === 'gang:join_result') {
        this.callbacks.onGangJoinResult(msg);
        return;
      }
      if (msg.type === 'gang:interrogation_started') {
        this.callbacks.onGangInterrogationStarted(msg);
        return;
      }
      if (msg.type === 'gang:interrogation_msg') {
        this.callbacks.onGangInterrogationMsg(msg);
        return;
      }
      if (msg.type === 'chat:msg') {
        this.callbacks.onChatMessage(msg.msg);
        return;
      }
      if (msg.type === 'error') {
        this.callbacks.onError(msg.message);
      }
    };

    ws.onclose = () => {
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      const wasConnected = this.connected;
      this.connected = false;
      this.selfId = null;
      if (!this.closedManually) {
        this.callbacks.onDisconnect(
          wasConnected ? 'Соединение с сервером потеряно' : 'Не удалось подключиться к серверу',
        );
      }
    };

    ws.onerror = () => {
      // handled cleanly by onclose
    };
  }

  public send(msg: ClientToServerMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect(silent = false) {
    this.closedManually = true;
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    const wasConnected = this.connected;
    this.connected = false;
    this.selfId = null;
    this.serverInfo = null;
    if (!silent && wasConnected) {
      this.callbacks.onDisconnect('Отключён от сервера');
    }
  }
}

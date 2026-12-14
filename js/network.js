// PeerJS WebRTC P2P Multiplayer for static GitHub Pages hosting

const PEER_PREFIX = 'hades-race-';

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class PodNetwork {
  constructor() {
    this.peer = null;
    this.isHost = false;
    this.roomCode = '';
    this.myId = '';
    this.connections = new Map(); // peerId -> DataConnection (Host stores all; Client stores host conn)
    this.hostConn = null;

    this.lobbyPlayers = [];
    this.fillBots = true;

    this.onStatus = () => {};
    this.onLobbyUpdate = () => {};
    this.onRaceStart = () => {};
    this.onStatePacket = () => {};
    this.onGameEvent = () => {};
    this.onError = () => {};
  }

  destroy() {
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {}
      this.peer = null;
    }
    this.connections.clear();
    this.hostConn = null;
    this.lobbyPlayers = [];
    this.isHost = false;
  }

  hostRoom(playerProfile, fillBots = true) {
    this.destroy();
    this.isHost = true;
    this.fillBots = fillBots;
    this.roomCode = generateRoomCode();
    const peerId = PEER_PREFIX + this.roomCode;

    this.onStatus('Đang tạo phòng WebRTC...');
    this.peer = new window.Peer(peerId);

    this.peer.on('open', (id) => {
      this.myId = id;
      this.lobbyPlayers = [
        {
          id,
          name: playerProfile.name,
          hullId: playerProfile.hullId,
          loadout: playerProfile.loadout,
          isHost: true,
          ready: true,
        },
      ];
      this.onStatus(`Phòng đã sẵn sàng! Mã phòng: ${this.roomCode}`);
      this.onLobbyUpdate(this.lobbyPlayers, this.roomCode);
    });

    this.peer.on('connection', (conn) => {
      conn.on('open', () => {
        if (this.lobbyPlayers.length >= 6) {
          conn.send({ type: 'room_full' });
          setTimeout(() => conn.close(), 300);
          return;
        }
        this.connections.set(conn.peer, conn);
        this.onStatus(`${conn.peer.slice(PEER_PREFIX.length)} đã kết nối...`);
      });

      conn.on('data', (msg) => this._handleHostMessage(conn, msg));

      conn.on('close', () => {
        this.connections.delete(conn.peer);
        this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.id !== conn.peer);
        this._broadcastLobby();
      });
    });

    this.peer.on('error', (err) => {
      this.onError(`Lỗi mạng (${err.type}): ${err.message}`);
    });
  }

  joinRoom(roomCodeInput, playerProfile) {
    this.destroy();
    this.isHost = false;
    this.roomCode = roomCodeInput.trim().toUpperCase();
    const hostPeerId = PEER_PREFIX + this.roomCode;

    this.onStatus(`Đang kết nối tới phòng ${this.roomCode}...`);
    this.peer = new window.Peer();

    this.peer.on('open', (id) => {
      this.myId = id;
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.onStatus(`Đã vào phòng ${this.roomCode}!`);
        conn.send({
          type: 'hello',
          profile: {
            id: this.myId,
            name: playerProfile.name,
            hullId: playerProfile.hullId,
            loadout: playerProfile.loadout,
          },
        });
      });

      conn.on('data', (msg) => this._handleClientMessage(msg));

      conn.on('close', () => {
        this.onError('Mất kết nối tới chủ phòng.');
      });
    });

    this.peer.on('error', (err) => {
      this.onError(`Không tìm thấy phòng ${this.roomCode} (${err.type}).`);
    });
  }

  updateMyProfile(playerProfile) {
    if (this.isHost) {
      const me = this.lobbyPlayers.find((p) => p.id === this.myId);
      if (me) {
        me.name = playerProfile.name;
        me.hullId = playerProfile.hullId;
        me.loadout = playerProfile.loadout;
        this._broadcastLobby();
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send({
        type: 'update_profile',
        profile: {
          id: this.myId,
          name: playerProfile.name,
          hullId: playerProfile.hullId,
          loadout: playerProfile.loadout,
        },
      });
    }
  }

  setFillBots(val) {
    this.fillBots = val;
    if (this.isHost) this._broadcastLobby();
  }

  hostStartRace(roster) {
    if (!this.isHost) return;
    const msg = { type: 'start_race', roster };
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(msg);
    }
    this.onRaceStart(roster);
  }

  sendState(packet) {
    const msg = { type: 'state', packet };
    if (this.isHost) {
      for (const conn of this.connections.values()) {
        if (conn.open) conn.send(msg);
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send(msg);
    }
  }

  sendEvent(ev) {
    const msg = { type: 'event', ev };
    if (this.isHost) {
      for (const conn of this.connections.values()) {
        if (conn.open) conn.send(msg);
      }
    } else if (this.hostConn?.open) {
      this.hostConn.send(msg);
    }
  }

  _broadcastLobby() {
    const msg = {
      type: 'lobby_state',
      players: this.lobbyPlayers,
      roomCode: this.roomCode,
      fillBots: this.fillBots,
    };
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(msg);
    }
    this.onLobbyUpdate(this.lobbyPlayers, this.roomCode, this.fillBots);
  }

  _handleHostMessage(conn, msg) {
    if (msg.type === 'hello') {
      const existing = this.lobbyPlayers.find((p) => p.id === conn.peer);
      if (!existing) {
        this.lobbyPlayers.push({
          id: conn.peer,
          name: msg.profile.name,
          hullId: msg.profile.hullId,
          loadout: msg.profile.loadout,
          isHost: false,
          ready: true,
        });
      }
      this._broadcastLobby();
    } else if (msg.type === 'update_profile') {
      const p = this.lobbyPlayers.find((x) => x.id === conn.peer);
      if (p) {
        p.name = msg.profile.name;
        p.hullId = msg.profile.hullId;
        p.loadout = msg.profile.loadout;
        this._broadcastLobby();
      }
    } else if (msg.type === 'state') {
      this.onStatePacket(msg.packet);
      // Relay to other clients
      for (const [pid, c] of this.connections.entries()) {
        if (pid !== conn.peer && c.open) c.send(msg);
      }
    } else if (msg.type === 'event') {
      this.onGameEvent(msg.ev);
      for (const [pid, c] of this.connections.entries()) {
        if (pid !== conn.peer && c.open) c.send(msg);
      }
    }
  }

  _handleClientMessage(msg) {
    if (msg.type === 'room_full') {
      this.onError('Phòng đã đầy (tối đa 6 tay đua).');
    } else if (msg.type === 'lobby_state') {
      this.lobbyPlayers = msg.players;
      this.fillBots = msg.fillBots;
      this.onLobbyUpdate(msg.players, msg.roomCode, msg.fillBots);
    } else if (msg.type === 'start_race') {
      this.onRaceStart(msg.roster);
    } else if (msg.type === 'state') {
      this.onStatePacket(msg.packet);
    } else if (msg.type === 'event') {
      this.onGameEvent(msg.ev);
    }
  }
}

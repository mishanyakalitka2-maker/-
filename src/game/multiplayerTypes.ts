import type { OutfitId, WeaponId } from './gameTypes';
import type { GangId } from './npcSystem';

export type AttackAnimKind = 'none' | 'jabL' | 'jabR' | 'heavy' | 'kick' | 'stomp';

export interface PublicServerInfo {
  id: string;
  name: string;
  districtHint: string;
  pvpEnabled: boolean;
  maxPlayers: number;
  playerCount: number;
  official: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  gangId: GangId | null;
  gangName: string | null;
  rankLabel: string | null;
  isLeader: boolean;
  outfitId: OutfitId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  fistsEquipped: boolean;
  blocking: boolean;
  activeWeapon: WeaponId;
  attackKind: AttackAnimKind;
  attackTimer: number;
  hp: number;
  maxHp: number;
  knockedOut: boolean;
  kills: number;
  deaths: number;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  gangName: string | null;
  text: string;
  ts: number;
  system?: boolean;
}

export interface GangJoinRequest {
  requestId: string;
  requesterId: string;
  requesterName: string;
  gangId: GangId;
  gangName: string;
}

export interface GangInterrogationStart {
  sessionId: string;
  leaderId: string;
  leaderName: string;
  requesterId: string;
  requesterName: string;
  gangId: GangId;
  gangName: string;
}

export type ClientToServerMsg =
  | {
      type: 'join';
      roomId: string;
      name: string;
      gangId: GangId | null;
      gangName: string | null;
      rankLabel: string | null;
      isLeader: boolean;
      outfitId: OutfitId;
      maxHp: number;
    }
  | {
      type: 'state';
      name: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      crouching: boolean;
      fistsEquipped: boolean;
      blocking: boolean;
      activeWeapon: WeaponId;
      attackKind: AttackAnimKind;
      attackTimer: number;
      gangId: GangId | null;
      gangName: string | null;
      rankLabel: string | null;
      isLeader: boolean;
      outfitId: OutfitId;
      maxHp: number;
    }
  | {
      type: 'pvp:hit';
      targetId: string;
      weapon: WeaponId;
      attackKind: AttackAnimKind;
      dirX: number;
      dirZ: number;
    }
  | {
      type: 'pvp:respawn';
      x?: number;
      z?: number;
    }
  | {
      type: 'gang:request_join';
      leaderId: string;
    }
  | {
      type: 'gang:start_interrogation';
      requestId: string;
      requesterId: string;
    }
  | {
      type: 'gang:interrogation_msg';
      toPlayerId: string;
      senderRole: 'leader' | 'candidate';
      text: string;
    }
  | {
      type: 'gang:respond_join';
      requestId: string;
      requesterId: string;
      accept: boolean;
    }
  | {
      type: 'chat';
      text: string;
    }
  | { type: 'ping' };

export type ServerToClientMsg =
  | {
      type: 'init';
      selfId: string;
      server: PublicServerInfo;
      players: RemotePlayerState[];
      chat: RoomChatMessage[];
    }
  | {
      type: 'player:joined';
      player: RemotePlayerState;
    }
  | {
      type: 'player:state';
      player: RemotePlayerState;
    }
  | {
      type: 'player:left';
      playerId: string;
      name: string;
    }
  | {
      type: 'pvp:damaged';
      targetId: string;
      attackerId: string;
      attackerName: string;
      hp: number;
      damage: number;
      blocked: boolean;
      weapon: WeaponId;
      attackKind: AttackAnimKind;
      dirX: number;
      dirZ: number;
      knockedOut: boolean;
      attackerKills: number;
      targetDeaths: number;
    }
  | {
      type: 'player:respawned';
      playerId: string;
      hp: number;
      x: number;
      z: number;
    }
  | {
      type: 'gang:join_request';
      requestId: string;
      requesterId: string;
      requesterName: string;
      gangId: GangId;
      gangName: string;
    }
  | {
      type: 'gang:join_result';
      accepted: boolean;
      gangId: GangId;
      gangName: string;
      leaderName: string;
    }
  | ({
      type: 'gang:interrogation_started';
    } & GangInterrogationStart)
  | {
      type: 'gang:interrogation_msg';
      fromId: string;
      fromName: string;
      senderRole: 'leader' | 'candidate';
      text: string;
      ts: number;
    }
  | {
      type: 'chat:msg';
      msg: RoomChatMessage;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | { type: 'pong' };

import * as THREE from 'three';

import { Celebration, DinoEntity, FacilityKey, FinancialSummary, GameSnapshot } from '../types';
import { VisitorExclaimKind } from '../soundEffects';
import { Visitor } from '../Visitor';

export const _vec3A = new THREE.Vector3();
export const _vec3B = new THREE.Vector3();

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function emptyFinance(): FinancialSummary {
  return {
    gateRevenue: 0,
    ticketRevenue: 0,
    shopRevenue: 0,
    staffWages: 0,
    facilityUpkeep: 0,
    dinoUpkeep: 0,
    feedCost: 0,
    eventCost: 0,
  };
}

export interface EngineCallbacks {
  onSnapshot: (snap: GameSnapshot) => void;
  onToast: (msg: string, tone?: 'info' | 'success' | 'warn' | 'error') => void;
  onSelectDinoForShowcase: (dinoId: number, speciesType: number) => void;
  onOpenGateSettings?: () => void;
  onOpenArena?: () => void;
  onSelectAnimal?: (animalId: number) => void;
  onCelebrate?: (c: Celebration) => void;
  onFloatingText: (screenX: number, screenY: number, text: string, variant: 'ticket' | 'shop' | 'chat') => void;
}

export type VisitorInteractionEvent =
  | {
      type: 'shop_purchase';
      visitor: Visitor;
      facilityKey: FacilityKey;
      facilityName: string;
      revenue: number;
      worldPos: THREE.Vector3;
    }
  | {
      type: 'facility_visit';
      visitor: Visitor;
      facilityKey: FacilityKey;
      facilityName: string;
      worldPos: THREE.Vector3;
    }
  | {
      type: 'dino_observe';
      visitor: Visitor;
      dino: DinoEntity;
      popularity: number;
      performanceScore: number;
      reaction: VisitorExclaimKind;
      isHighPopularity: boolean;
      worldPos: THREE.Vector3;
    };

export interface ActivePopup {
  id: number;
  worldPos: THREE.Vector3;
  text: string;
  variant: 'ticket' | 'shop' | 'chat';
  age: number;
  duration: number;
}


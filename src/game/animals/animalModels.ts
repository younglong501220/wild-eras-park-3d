import * as THREE from 'three';

import { ANIMAL_SPECIES, AnimalKind } from './animalSpecies';
import {
  buildCamelModel,
  buildElephantModel,
  buildGiraffeModel,
  buildKangarooModel,
  buildLionModel,
  buildPandaModel,
  buildPeacockModel,
  buildPenguinModel,
  buildPolarBearModel,
  buildZebraModel,
  createContactShadow,
} from './proceduralAnimals';
import {
  buildCrocodileModel,
  buildFlamingoModel,
  buildKoalaModel,
  buildLemurModel,
  buildSeaLionModel,
  buildTigerModel,
  buildWolfModel,
} from './newAnimals';

export interface AnimalModel {
  /** 放到場景的根節點（位置、朝向由動物系統控制） */
  root: THREE.Group;
  /** 身體（走路時上下彈、表演時翻滾） */
  bodyGroup: THREE.Group;
  legs: THREE.Group[];
  extraPart: THREE.Object3D | null;
  extraType: string;
  /** 已縮放到遊戲尺寸的模型容器 */
  scaled: THREE.Group;
}

type RawModel = {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  legs: THREE.Group[];
  extraPart: THREE.Object3D | null;
  extraType: string;
};

const BUILDERS: Record<AnimalKind, () => RawModel> = {
  lion: buildLionModel,
  penguin: buildPenguinModel,
  panda: buildPandaModel,
  lemur: buildLemurModel,
  elephant: buildElephantModel,
  giraffe: buildGiraffeModel,
  flamingo: buildFlamingoModel,
  koala: buildKoalaModel,
  tiger: buildTigerModel,
  polar_bear: buildPolarBearModel,
  kangaroo: buildKangarooModel,
  crocodile: buildCrocodileModel,
  sea_lion: buildSeaLionModel,
  peacock: buildPeacockModel,
  zebra: buildZebraModel,
  wolf: buildWolfModel,
  camel: buildCamelModel,
};

const scaleCache = new Map<AnimalKind, number>();

export function createAnimalModel(kind: AnimalKind): AnimalModel {
  const raw = BUILDERS[kind]();
  const cfg = ANIMAL_SPECIES[kind];

  let scale = scaleCache.get(kind);
  if (scale === undefined) {
    const box = new THREE.Box3().setFromObject(raw.root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    scale = cfg.size / maxDim;
    scaleCache.set(kind, scale);
  }

  const scaled = new THREE.Group();
  scaled.scale.setScalar(scale);
  scaled.add(raw.root);
  raw.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      (obj as THREE.Mesh).castShadow = true;
    }
  });

  const shadowRadius = kind === 'elephant' || kind === 'crocodile' || kind === 'giraffe' ? 0.8 : 0.56;
  raw.root.add(createContactShadow(shadowRadius));

  const outer = new THREE.Group();
  outer.add(scaled);
  outer.userData.animalKind = kind;

  return {
    root: outer,
    bodyGroup: raw.bodyGroup,
    legs: raw.legs,
    extraPart: raw.extraPart,
    extraType: raw.extraType,
    scaled,
  };
}

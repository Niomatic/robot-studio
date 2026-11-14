import { Html, useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { Component, Suspense, use, useEffect, useMemo, type ReactNode } from 'react';
import { DEG2RAD } from '@core/math';
import { pcbModelAsset } from '@core/pcbModelAssets';
import type { PcbFootprintModel } from '@core/pcbFootprint';
import type { ModuleDef } from '@core/types';
import { modelPreviewUrl } from './modelPreview';
import { pcbEnvelopeColor, preparePcbModel, selectPcbModel } from './pcbModelMaterials';

class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <>{this.props.fallback}<Html center style={{ pointerEvents: 'none', whiteSpace: 'nowrap', color: 'var(--text)', background: 'var(--bg-1)', padding: '4px 7px', font: '11px var(--font)' }}>Model unavailable · unverified fallback</Html></> : this.props.children; }
}

/** The same STEP frame as native KiCad; GLB's metre/Y-up convention is converted once. */
export function PcbModels({ models, selected, fallback, def }: { models: PcbFootprintModel[]; selected: boolean; fallback: ReactNode; def?: ModuleDef }) {
  return <ModelBoundary key={JSON.stringify(models)} fallback={fallback}><Suspense fallback={fallback}>{models.map((model, i) => <group key={model.assetId + ':' + i} position={model.offset} rotation={model.rotation.map((angle) => angle * DEG2RAD) as [number, number, number]}>
    <group scale={1000} rotation={[Math.PI / 2, 0, 0]}><Model assetId={model.assetId} selected={selected} substrateColor={pcbEnvelopeColor(def, model)} /></group>
  </group>)}</Suspense></ModelBoundary>;
}

function Model({ assetId, selected, substrateColor }: { assetId: string; selected: boolean; substrateColor?: string }) {
  const url = use(modelPreviewUrl(assetId)), gltf = useGLTF(url);
  const invalidate = useThree((state) => state.invalidate);
  const instance = useMemo(() => preparePcbModel(gltf.scene, (material) => {
    const index = gltf.parser.associations.get(material)?.materials;
    const pbr = index === undefined ? undefined : gltf.parser.json.materials?.[index]?.pbrMetallicRoughness;
    return { authored: index !== undefined, metalness: pbr?.metallicFactor, roughness: pbr?.roughnessFactor, substrateColor };
  }), [gltf.scene, gltf.parser, substrateColor]);
  useEffect(() => {
    selectPcbModel(instance, selected); invalidate();
  }, [instance, selected, invalidate]);
  useEffect(() => () => instance.dispose(), [instance]);
  return <primitive object={instance.scene} dispose={null} userData={{ modelAsset: assetId, modelAccuracy: pcbModelAsset(assetId).accuracy, sourceDraws: instance.sourceDraws, batchedDraws: instance.draws }} />;
}

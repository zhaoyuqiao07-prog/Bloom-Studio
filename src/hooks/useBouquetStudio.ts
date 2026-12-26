import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BouquetDesign,
  FlowerInstance,
  PaperType,
  RibbonType,
  SizeId,
} from '../lib/types';
import { defaultColorId, FLOWER_MAP, isKnownColor } from '../data/flowers';
import {
  createStarterDesign,
  emptyDesign,
  PAPER_MAP,
  RIBBON_MAP,
  SIZE_MAP,
} from '../data/options';

const DRAFT_KEY = 'bloom-studio-draft-v1';
const HISTORY_LIMIT = 80;
const MAX_FLOWERS = 60;

export type FlowerPatch = Partial<Pick<FlowerInstance, 'x' | 'y' | 'scale' | 'rotation' | 'z' | 'colorId'>>;

export function sanitizeDesign(raw: unknown): BouquetDesign | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Partial<BouquetDesign>;
  if (!d.size || !SIZE_MAP[d.size]) return null;
  if (!Array.isArray(d.flowers) || !d.paper || !d.ribbon) return null;
  if (!PAPER_MAP[d.paper.type] || !RIBBON_MAP[d.ribbon.type]) return null;
  const flowers: FlowerInstance[] = [];
  for (const f of d.flowers) {
    if (!f || typeof f !== 'object') continue;
    const ff = f as Partial<FlowerInstance>;
    if (!ff.id || !ff.speciesId || !FLOWER_MAP[ff.speciesId]) continue;
    const colorId = isKnownColor(ff.speciesId, String(ff.colorId)) ? String(ff.colorId) : defaultColorId(ff.speciesId);
    if (![ff.x, ff.y, ff.scale, ff.rotation, ff.z].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
    flowers.push({
      id: String(ff.id),
      speciesId: ff.speciesId,
      colorId,
      x: Math.max(0, Math.min(900, ff.x as number)),
      y: Math.max(0, Math.min(900, ff.y as number)),
      scale: Math.max(0.3, Math.min(3, ff.scale as number)),
      rotation: Math.max(-180, Math.min(180, ff.rotation as number)),
      z: ff.z as number,
    });
  }
  return {
    size: d.size,
    flowers: flowers.slice(0, MAX_FLOWERS),
    paper: {
      type: d.paper.type,
      color: typeof d.paper.color === 'string' ? d.paper.color : PAPER_MAP[d.paper.type].defaultColor,
    },
    ribbon: {
      type: d.ribbon.type,
      color: typeof d.ribbon.color === 'string' ? d.ribbon.color : RIBBON_MAP[d.ribbon.type].defaultColor,
    },
    bloomsOverPaper: d.bloomsOverPaper === true,
  };
}

function loadDraft(): { design: BouquetDesign; restored: boolean } {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const parsed = sanitizeDesign(JSON.parse(raw));
      if (parsed) return { design: parsed, restored: parsed.flowers.length > 0 };
    }
  } catch {
    /* ignore corrupt drafts */
  }
  return { design: createStarterDesign(), restored: false };
}

export function useBouquetStudio() {
  const initial = useMemo(loadDraft, []);
  const [design, setDesign] = useState<BouquetDesign>(initial.design);
  // History lives in refs so undo/redo never performs side effects inside a state updater.
  const pastRef = useRef<BouquetDesign[]>([]);
  const futureRef = useRef<BouquetDesign[]>([]);
  const [, setHistoryTick] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const designRef = useRef(design);
  const txStartRef = useRef<BouquetDesign | null>(null);
  const idCounter = useRef(0);
  const restoredDraft = initial.restored;

  useEffect(() => {
    designRef.current = design;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(design));
    } catch {
      /* storage may be full or blocked */
    }
  }, [design]);

  const pushPast = useCallback((snapshot: BouquetDesign) => {
    pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), snapshot];
    futureRef.current = [];
  }, []);

  const apply = useCallback(
    (updater: (prev: BouquetDesign) => BouquetDesign, record = true) => {
      const prev = designRef.current;
      const next = updater(prev);
      if (next === prev) return;
      if (record) pushPast(prev);
      designRef.current = next;
      setDesign(next);
      setHistoryTick((t) => t + 1);
    },
    [pushPast],
  );

  const commit = useCallback(
    (updater: (prev: BouquetDesign) => BouquetDesign) => apply(updater, true),
    [apply],
  );

  const beginTransaction = useCallback(() => {
    txStartRef.current = designRef.current;
  }, []);

  const endTransaction = useCallback(() => {
    const start = txStartRef.current;
    txStartRef.current = null;
    if (!start || start === designRef.current) return;
    pushPast(start);
    setHistoryTick((t) => t + 1);
  }, [pushPast]);

  const updateFlowerLive = useCallback(
    (id: string, patch: FlowerPatch) => {
      apply(
        (prev) => ({
          ...prev,
          flowers: prev.flowers.map((f) => (f.id === id ? { ...f, ...patch } : f)),
        }),
        false,
      );
    },
    [apply],
  );

  const updateFlower = useCallback(
    (id: string, patch: FlowerPatch) => {
      commit((prev) => ({
        ...prev,
        flowers: prev.flowers.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      }));
    },
    [commit],
  );

  const addFlower = useCallback(
    (
      speciesId: string,
      colorId?: string,
      placement?: Partial<Pick<FlowerInstance, 'x' | 'y' | 'rotation' | 'scale' | 'z'>>,
    ): string | null => {
      const species = FLOWER_MAP[speciesId];
      if (!species) return null;
      const prev = designRef.current;
      if (prev.flowers.length >= MAX_FLOWERS) return null;
      idCounter.current += 1;
      const id = `f-${Date.now().toString(36)}-${idCounter.current.toString(36)}`;
      const n = prev.flowers.length;
      const maxZ = prev.flowers.reduce((m, f) => Math.max(m, f.z), -1);
      const color = colorId && isKnownColor(speciesId, colorId) ? colorId : defaultColorId(speciesId);
      // deterministic friendly scatter around the stem cluster
      const fan = ((n * 37) % 13) - 6;
      const flower: FlowerInstance = {
        id,
        speciesId,
        colorId: color,
        x: placement?.x ?? 450 + fan * 4.5,
        y: placement?.y ?? 786 + ((n * 17) % 11) - 5,
        rotation: placement?.rotation ?? Math.max(-42, Math.min(42, fan * 5.5)),
        scale: placement?.scale ?? species.defaultScale,
        z: placement?.z ?? maxZ + 1,
      };
      apply((d) => ({ ...d, flowers: [...d.flowers, flower] }));
      setSelectedId(id);
      return id;
    },
    [apply],
  );

  const removeFlower = useCallback(
    (id: string) => {
      commit((prev) => ({ ...prev, flowers: prev.flowers.filter((f) => f.id !== id) }));
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [commit],
  );

  const duplicateFlower = useCallback(
    (id: string): string | null => {
      const prev = designRef.current;
      const source = prev.flowers.find((f) => f.id === id);
      if (!source || prev.flowers.length >= MAX_FLOWERS) return null;
      idCounter.current += 1;
      const newId = `f-${Date.now().toString(36)}-${idCounter.current.toString(36)}`;
      const maxZ = prev.flowers.reduce((m, f) => Math.max(m, f.z), -1);
      const copy: FlowerInstance = {
        ...source,
        id: newId,
        x: Math.max(40, Math.min(860, source.x + 26)),
        y: Math.max(80, Math.min(860, source.y + 6)),
        rotation: Math.max(-180, Math.min(180, source.rotation + 9)),
        z: maxZ + 1,
      };
      apply((d) => ({ ...d, flowers: [...d.flowers, copy] }));
      setSelectedId(newId);
      return newId;
    },
    [apply],
  );

  const reorderFlower = useCallback(
    (id: string, dir: 'front' | 'back') => {
      commit((prev) => {
        const sorted = [...prev.flowers].sort((a, b) => a.z - b.z);
        const idx = sorted.findIndex((f) => f.id === id);
        if (idx < 0) return prev;
        const [item] = sorted.splice(idx, 1);
        if (dir === 'front') sorted.push(item);
        else sorted.unshift(item);
        return { ...prev, flowers: sorted.map((f, i) => ({ ...f, z: i })) };
      });
    },
    [commit],
  );

  const setSize = useCallback(
    (size: SizeId) => {
      commit((prev) => ({ ...prev, size }));
    },
    [commit],
  );

  const setPaper = useCallback(
    (type: PaperType) => {
      commit((prev) => ({ ...prev, paper: { type, color: PAPER_MAP[type].defaultColor } }));
    },
    [commit],
  );

  const setPaperColor = useCallback(
    (color: string) => {
      commit((prev) => ({ ...prev, paper: { ...prev.paper, color } }));
    },
    [commit],
  );

  const setRibbon = useCallback(
    (type: RibbonType) => {
      commit((prev) => ({
        ...prev,
        ribbon: { type, color: type === 'none' ? prev.ribbon.color : RIBBON_MAP[type].defaultColor },
      }));
    },
    [commit],
  );

  const setRibbonColor = useCallback(
    (color: string) => {
      commit((prev) => ({ ...prev, ribbon: { ...prev.ribbon, color } }));
    },
    [commit],
  );

  const setBloomsOverPaper = useCallback(
    (value: boolean) => {
      commit((prev) => ({ ...prev, bloomsOverPaper: value }));
    },
    [commit],
  );

  const resetBouquet = useCallback(() => {
    commit(() => createStarterDesign());
    setSelectedId(null);
  }, [commit]);

  const clearAll = useCallback(() => {
    commit((prev) => ({
      ...emptyDesign(prev.size),
      paper: prev.paper,
      ribbon: prev.ribbon,
      bloomsOverPaper: prev.bloomsOverPaper,
    }));
    setSelectedId(null);
  }, [commit]);

  const undo = useCallback(() => {
    const p = pastRef.current;
    if (p.length === 0) return;
    const prev = p[p.length - 1];
    pastRef.current = p.slice(0, -1);
    futureRef.current = [designRef.current, ...futureRef.current].slice(0, HISTORY_LIMIT);
    designRef.current = prev;
    setDesign(prev);
    setHistoryTick((t) => t + 1);
  }, []);

  const redo = useCallback(() => {
    const f = futureRef.current;
    if (f.length === 0) return;
    const next = f[0];
    futureRef.current = f.slice(1);
    pastRef.current = [...pastRef.current.slice(-(HISTORY_LIMIT - 1)), designRef.current];
    designRef.current = next;
    setDesign(next);
    setHistoryTick((t) => t + 1);
  }, []);

  const selectedFlower = useMemo(
    () => design.flowers.find((f) => f.id === selectedId) ?? null,
    [design.flowers, selectedId],
  );

  // Drop stale selection if the selected flower no longer exists (e.g. after undo)
  useEffect(() => {
    if (selectedId && !design.flowers.some((f) => f.id === selectedId)) setSelectedId(null);
  }, [design.flowers, selectedId]);

  return {
    design,
    selectedId,
    selectedFlower,
    setSelectedId,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    restoredDraft,
    addFlower,
    removeFlower,
    duplicateFlower,
    updateFlower,
    updateFlowerLive,
    beginTransaction,
    endTransaction,
    reorderFlower,
    setSize,
    setPaper,
    setPaperColor,
    setRibbon,
    setRibbonColor,
    setBloomsOverPaper,
    resetBouquet,
    clearAll,
    undo,
    redo,
    maxFlowers: MAX_FLOWERS,
  };
}

export type BouquetStudioApi = ReturnType<typeof useBouquetStudio>;

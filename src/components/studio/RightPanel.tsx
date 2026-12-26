import type { PaperType, RibbonType } from '../../lib/types';
import { FLOWER_MAP, getColor } from '../../data/flowers';
import { PAPERS, RIBBONS, SIZES, SIZE_MAP, type PaperOption, type RibbonOption } from '../../data/options';
import { shade } from '../../lib/pixel';
import { useI18n } from '../../i18n/I18nContext';
import { useToast } from '../Toast';
import { PixelSprite } from '../PixelSprite';
import { PixelIcon } from '../PixelIcon';
import type { BouquetStudioApi } from '../../hooks/useBouquetStudio';

function PaperSwatch({ type, color }: { type: PaperType; color: string }) {
  const widths = [16, 14, 12, 10, 8, 6];
  const light = shade(color, 20);
  const dark = shade(color, -18);
  const transparent = type === 'transparent';
  return (
    <svg viewBox="0 0 24 26" width="42" height="46" aria-hidden="true" shapeRendering="crispEdges" className="paper-swatch-svg">
      {widths.map((w, i) => {
        const x = (24 - w) / 2;
        const y = 1 + i * 4;
        return (
          <g key={i}>
            <rect x={x} y={y} width={w} height="4" fill={color} opacity={transparent ? 0.42 : 1} />
            <rect x={x} y={y} width="2" height="4" fill={light} opacity={transparent ? 0.7 : 0.85} />
            <rect x={x + w - 2} y={y} width="2" height="4" fill={dark} opacity="0.7" />
            {type === 'newspaper' && i % 2 === 1 && w - 8 >= 2 && <rect x={x + 4} y={y + 1} width={w - 8} height="2" fill="#6F6668" opacity="0.45" />}
            {type === 'blush' && i % 2 === 0 && <rect x={x + w / 2 - 1} y={y + 1} width="2" height="2" fill={light} opacity="0.9" />}
            {type === 'kraft' && i % 3 === 0 && <rect x={x + 4} y={y + 2} width="4" height="1" fill={dark} opacity="0.6" />}
          </g>
        );
      })}
      {transparent && <rect x="4" y="1" width="16" height="24" fill="none" stroke={light} strokeWidth="1" opacity="0.7" />}
    </svg>
  );
}

function RibbonSwatch({ type, color }: { type: RibbonType; color: string }) {
  if (type === 'none') {
    return (
      <svg viewBox="0 0 32 26" width="42" height="34" aria-hidden="true" shapeRendering="crispEdges" className="ribbon-swatch-svg">
        <rect x="8" y="10" width="16" height="6" fill="none" stroke="#B8A9AE" strokeWidth="2" strokeDasharray="3 2" />
        <rect x="14" y="5" width="4" height="16" fill="#B8A9AE" transform="rotate(45 16 13)" />
      </svg>
    );
  }
  const light = shade(color, 26);
  const dark = shade(color, -20);
  return (
    <svg viewBox="0 0 32 26" width="42" height="34" aria-hidden="true" shapeRendering="crispEdges" className="ribbon-swatch-svg">
      <rect x="3" y="9" width="10" height="3" fill={color} />
      <rect x="3" y="12" width="10" height="3" fill={dark} />
      <rect x="19" y="9" width="10" height="3" fill={color} />
      <rect x="19" y="12" width="10" height="3" fill={dark} />
      <rect x="3" y="9" width="2" height="6" fill={light} />
      <rect x="27" y="9" width="2" height="6" fill={dark} />
      <rect x="13" y="8" width="6" height="8" fill={color} />
      <rect x="13" y="8" width="6" height="2" fill={light} />
      <rect x="12" y="16" width="3" height="7" fill={color} />
      <rect x="17" y="16" width="3" height="7" fill={dark} />
      {type === 'satin' && <rect x="5" y="10" width="3" height="1" fill="#FFFFFF" opacity="0.65" />}
      {type === 'cotton' && <rect x="15" y="11" width="2" height="2" fill={dark} opacity="0.5" />}
    </svg>
  );
}

export function RightPanel({ api }: { api: BouquetStudioApi }) {
  const { t, tx } = useI18n();
  const { toast } = useToast();
  const { design, selectedFlower, setSelectedId } = api;
  const count = design.flowers.length;
  const sizeOpt = SIZE_MAP[design.size];
  const maxZ = design.flowers.reduce((m, f) => Math.max(m, f.z), 0);
  const selectedSpecies = selectedFlower ? FLOWER_MAP[selectedFlower.speciesId] : null;

  const setRange = (
    field: 'scale' | 'rotation' | 'z',
    raw: string,
  ) => {
    if (!selectedFlower) return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    api.updateFlowerLive(selectedFlower.id, { [field]: value });
  };

  return (
    <aside className="studio-panel right-panel glass" aria-label={t('studio.composition')}>
      {/* ---------------- Composition ---------------- */}
      <section className="side-section">
        <div className="side-section-head">
          <h3 className="panel-title">
            <PixelIcon name="flower" size={15} /> {t('studio.composition')}
          </h3>
          <span className={`count-badge ${count === 0 ? 'is-empty' : ''}`}>{count}</span>
        </div>

        <div className="size-grid" role="group" aria-label={t('studio.size')}>
          {SIZES.map((s) => {
            const active = design.size === s.id;
            return (
              <button
                key={s.id}
                type="button"
                className={`size-card ${active ? 'is-active' : ''}`}
                onClick={() => {
                  if (active) return;
                  api.setSize(s.id);
                  toast(t('studio.toast.sizeChanged', { size: t(`size.${s.id}.name`) }), 'info');
                }}
                aria-pressed={active}
              >
                <span className="size-card-name">{t(`size.${s.id}.name`)}</span>
                <span className="size-card-range">
                  {s.minStems}–{s.maxStems} {t('studio.stem')}
                </span>
                {active && (
                  <span className="size-check">
                    <PixelIcon name="check" size={11} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="size-desc">{t(`size.${design.size}.desc`)}</p>
        <div className="comp-meta">
          <span>{t('studio.recommended', { min: sizeOpt.minStems, max: sizeOpt.maxStems })}</span>
          <strong>{count === 0 ? t('studio.noFlowers') : t('studio.totalFlowers', { count })}</strong>
        </div>
        <p className="field-note">{t('studio.sizeNote')}</p>
        <div className="comp-actions">
          <button
            type="button"
            className="pixel-btn pixel-btn-glass pixel-btn-sm"
            onClick={() => {
              api.resetBouquet();
              toast(t('studio.toast.reset'), 'info');
            }}
          >
            <PixelIcon name="reset" size={13} /> {t('studio.reset')}
          </button>
          <button
            type="button"
            className="pixel-btn pixel-btn-glass pixel-btn-sm comp-clear"
            onClick={() => {
              api.clearAll();
              toast(t('studio.toast.cleared'), 'info');
            }}
            disabled={count === 0}
          >
            <PixelIcon name="trash" size={13} /> {t('studio.clear')}
          </button>
        </div>
      </section>

      {/* ---------------- Selected flower ---------------- */}
      <section className="side-section">
        <div className="side-section-head">
          <h3 className="panel-title">
            <PixelIcon name="sparkle" size={15} /> {t('studio.selected')}
          </h3>
          {selectedFlower && (
            <button type="button" className="mini-close" onClick={() => setSelectedId(null)} aria-label={t('common.close')}>
              <PixelIcon name="close" size={11} />
            </button>
          )}
        </div>

        {!selectedFlower || !selectedSpecies ? (
          <div className="inspector-empty">
            <span className="inspector-empty-icon">
              <PixelIcon name="drag" size={24} />
            </span>
            <p>{t('studio.noSelection')}</p>
            <small>{t('studio.noSelectionHint')}</small>
          </div>
        ) : (
          <div className="inspector">
            <div className="selected-head">
              <div className="selected-thumb">
                <PixelSprite
                  speciesId={selectedFlower.speciesId}
                  colorId={selectedFlower.colorId}
                  alt={tx(selectedSpecies.name)}
                  style={{ width: 46, height: 61 }}
                />
              </div>
              <div className="selected-meta">
                <strong>{tx(selectedSpecies.name)}</strong>
                <span>
                  {t(`studio.category.${selectedSpecies.category}`)} · {tx(getColor(selectedFlower.colorId).name)}
                </span>
              </div>
              <span className="selected-badge">{t('studio.selectedBadge')}</span>
            </div>

            <div className="control-block">
              <div className="control-label">
                <span>{t('studio.color')}</span>
                <small>{selectedSpecies.colors.length}</small>
              </div>
              <div className="inspector-swatches">
                {selectedSpecies.colors.map((cid) => {
                  const c = getColor(cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      className={`swatch-dot swatch-dot-lg ${cid === selectedFlower.colorId ? 'is-active' : ''}`}
                      style={{ background: c.main }}
                      title={tx(c.name)}
                      aria-label={tx(c.name)}
                      aria-pressed={cid === selectedFlower.colorId}
                      onClick={() => api.updateFlower(selectedFlower.id, { colorId: cid })}
                    />
                  );
                })}
              </div>
            </div>

            <div className="control-block">
              <div className="control-label">
                <span>{t('studio.scale')}</span>
                <output>×{selectedFlower.scale.toFixed(2)}</output>
              </div>
              <input
                type="range"
                className="pixel-range"
                min={0.5}
                max={2.4}
                step={0.02}
                value={selectedFlower.scale}
                aria-label={t('studio.scale')}
                onPointerDown={api.beginTransaction}
                onKeyDown={api.beginTransaction}
                onChange={(e) => setRange('scale', e.target.value)}
                onPointerUp={api.endTransaction}
                onKeyUp={api.endTransaction}
                onTouchEnd={api.endTransaction}
                onBlur={api.endTransaction}
              />
            </div>

            <div className="control-block">
              <div className="control-label">
                <span>{t('studio.rotation')}</span>
                <output>{Math.round(selectedFlower.rotation)}°</output>
              </div>
              <input
                type="range"
                className="pixel-range"
                min={-90}
                max={90}
                step={1}
                value={selectedFlower.rotation}
                aria-label={t('studio.rotation')}
                onPointerDown={api.beginTransaction}
                onKeyDown={api.beginTransaction}
                onChange={(e) => setRange('rotation', e.target.value)}
                onPointerUp={api.endTransaction}
                onKeyUp={api.endTransaction}
                onTouchEnd={api.endTransaction}
                onBlur={api.endTransaction}
              />
              <p className="field-note gesture-note">{t('studio.gestureNote')}</p>
            </div>

            <div className="control-block">
              <div className="control-label">
                <span>{t('studio.depth')}</span>
                <output>
                  {Math.round(selectedFlower.z) + 1} / {Math.max(1, count)}
                </output>
              </div>
              <input
                type="range"
                className="pixel-range"
                min={0}
                max={Math.max(0, maxZ)}
                step={1}
                value={Math.max(0, Math.round(selectedFlower.z))}
                aria-label={t('studio.depth')}
                onPointerDown={api.beginTransaction}
                onKeyDown={api.beginTransaction}
                onChange={(e) => setRange('z', e.target.value)}
                onPointerUp={api.endTransaction}
                onKeyUp={api.endTransaction}
                onTouchEnd={api.endTransaction}
                onBlur={api.endTransaction}
              />
              <div className="layer-buttons">
                <button type="button" className="mini-action" onClick={() => api.reorderFlower(selectedFlower.id, 'back')}>
                  <PixelIcon name="layersDown" size={13} /> {t('studio.sendBack')}
                </button>
                <button type="button" className="mini-action" onClick={() => api.reorderFlower(selectedFlower.id, 'front')}>
                  <PixelIcon name="layersUp" size={13} /> {t('studio.bringFront')}
                </button>
              </div>
            </div>

            <div className="inspector-actions">
              <button
                type="button"
                className="pixel-btn pixel-btn-glass pixel-btn-sm"
                onClick={() => {
                  const id = api.duplicateFlower(selectedFlower.id);
                  if (id) toast(t('studio.toast.duplicated'), 'success');
                  else toast(t('studio.toast.maxLayers'), 'info');
                }}
              >
                <PixelIcon name="copy" size={13} /> {t('studio.duplicate')}
              </button>
              <button
                type="button"
                className="pixel-btn pixel-btn-danger pixel-btn-sm"
                onClick={() => {
                  api.removeFlower(selectedFlower.id);
                  toast(t('studio.toast.removed'), 'info');
                }}
              >
                <PixelIcon name="trash" size={13} /> {t('studio.remove')}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ---------------- Wrapping & ribbon ---------------- */}
      <section className="side-section">
        <div className="side-section-head">
          <h3 className="panel-title">
            <PixelIcon name="gift" size={15} /> {t('studio.wrapping')}
          </h3>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={design.bloomsOverPaper === true}
          className={`layer-toggle ${design.bloomsOverPaper ? 'is-on' : ''}`}
          onClick={() => api.setBloomsOverPaper(!design.bloomsOverPaper)}
        >
          <span className="layer-toggle-icon">
            <PixelIcon name="layersUp" size={15} />
          </span>
          <span className="layer-toggle-text">
            <strong>{t('studio.bloomsOverPaper')}</strong>
            <small>{t('studio.bloomsOverPaperHint')}</small>
          </span>
          <span className="layer-toggle-track" aria-hidden="true">
            <span className="layer-toggle-thumb" />
          </span>
        </button>

        <div className="sub-label">{t('studio.paper')}</div>
        <div className="paper-grid">
          {PAPERS.map((p: PaperOption) => {
            const active = design.paper.type === p.id;
            const swatchColor = active ? design.paper.color : p.defaultColor;
            return (
              <button
                key={p.id}
                type="button"
                className={`paper-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  api.setPaper(p.id);
                  toast(t('studio.toast.paperChanged'), 'info');
                }}
                aria-pressed={active}
              >
                <PaperSwatch type={p.id} color={swatchColor} />
                <span>{t(`paper.${p.id}`)}</span>
              </button>
            );
          })}
        </div>
        <div className="color-row">
          <label className="color-picker">
            <input
              type="color"
              value={design.paper.color}
              onChange={(e) => api.setPaperColor(e.target.value)}
              aria-label={`${t('studio.customColor')} · ${t('studio.paper')}`}
            />
            <span>{t('studio.customColor')}</span>
          </label>
          <div className="color-swatches">
            {(PAPERS.find((p) => p.id === design.paper.type)?.swatches ?? []).map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch-dot ${c.toLowerCase() === design.paper.color.toLowerCase() ? 'is-active' : ''}`}
                style={{ background: c }}
                aria-label={c}
                onClick={() => api.setPaperColor(c)}
              />
            ))}
          </div>
        </div>

        <div className="sub-label">{t('studio.ribbon')}</div>
        <div className="ribbon-grid">
          {RIBBONS.map((r: RibbonOption) => {
            const active = design.ribbon.type === r.id;
            const swatchColor = active ? design.ribbon.color : r.defaultColor;
            return (
              <button
                key={r.id}
                type="button"
                className={`ribbon-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  api.setRibbon(r.id);
                  toast(t('studio.toast.ribbonChanged'), 'info');
                }}
                aria-pressed={active}
              >
                <RibbonSwatch type={r.id} color={swatchColor} />
                <span>{t(`ribbon.${r.id}`)}</span>
              </button>
            );
          })}
        </div>
        {design.ribbon.type !== 'none' && (
          <div className="color-row">
            <label className="color-picker">
              <input
                type="color"
                value={design.ribbon.color}
                onChange={(e) => api.setRibbonColor(e.target.value)}
                aria-label={`${t('studio.customColor')} · ${t('studio.ribbon')}`}
              />
              <span>{t('studio.customColor')}</span>
            </label>
            <div className="color-swatches">
              {(RIBBONS.find((r) => r.id === design.ribbon.type)?.swatches ?? []).map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`swatch-dot ${c.toLowerCase() === design.ribbon.color.toLowerCase() ? 'is-active' : ''}`}
                  style={{ background: c }}
                  aria-label={c}
                  onClick={() => api.setRibbonColor(c)}
                />
              ))}
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}

import { useMemo, useState } from 'react';
import type { FlowerCategory, FlowerSpecies } from '../../lib/types';
import { CATEGORIES, FLOWERS, getColor } from '../../data/flowers';
import { useI18n } from '../../i18n/I18nContext';
import { PixelSprite } from '../PixelSprite';
import { PixelIcon } from '../PixelIcon';

interface FlowerLibraryProps {
  chosenColors: Record<string, string>;
  onChooseColor: (speciesId: string, colorId: string) => void;
  onAdd: (speciesId: string, colorId: string) => void;
  onDragStartSpecies: (speciesId: string) => void;
  onDragEndSpecies: () => void;
}

type Filter = 'all' | FlowerCategory;

export function FlowerLibrary({ chosenColors, onChooseColor, onAdd, onDragStartSpecies, onDragEndSpecies }: FlowerLibraryProps) {
  const { t, tx, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: FLOWERS.length };
    for (const c of CATEGORIES) map[c] = FLOWERS.filter((f) => f.category === c).length;
    return map;
  }, []);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FLOWERS.filter((f) => {
      if (filter !== 'all' && f.category !== filter) return false;
      if (!q) return true;
      return (
        f.name.en.toLowerCase().includes(q) ||
        f.name.zh.includes(q) ||
        f.desc.en.toLowerCase().includes(q) ||
        f.desc.zh.includes(q) ||
        f.id.includes(q)
      );
    });
  }, [filter, query]);

  const colorOf = (f: FlowerSpecies) => {
    const chosen = chosenColors[f.id];
    return chosen && f.colors.includes(chosen) ? chosen : f.colors[0];
  };

  return (
    <aside className="studio-panel library-panel glass" aria-label={t('studio.library')}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">
            <PixelIcon name="flower" size={16} /> {t('studio.library')}
          </h2>
          <p className="panel-sub">{t('studio.dragFromLibrary')}</p>
        </div>
        <span className="count-badge">{FLOWERS.length}</span>
      </div>

      <label className="search-box">
        <PixelIcon name="search" size={16} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('studio.search')}
          aria-label={t('studio.search')}
        />
        {query && (
          <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label={t('common.close')}>
            <PixelIcon name="close" size={12} />
          </button>
        )}
      </label>

      <div className="category-tabs" role="tablist" aria-label={t('studio.library')}>
        {(['all', ...CATEGORIES] as Filter[]).map((c) => (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={filter === c}
            className={`category-tab ${filter === c ? 'is-active' : ''}`}
            onClick={() => setFilter(c)}
          >
            <span>{c === 'all' ? (lang === 'zh' ? '全部' : 'All') : t(`studio.category.${c}`)}</span>
            <small>{counts[c]}</small>
          </button>
        ))}
      </div>

      {filter !== 'all' && (
        <p className="category-hint">
          <PixelIcon name="sparkle" size={12} /> {t(`studio.categoryHint.${filter}`)}
        </p>
      )}

      <div className="flower-grid" role="list">
        {list.map((flower) => {
          const colorId = colorOf(flower);
          const name = tx(flower.name);
          return (
            <div
              key={flower.id}
              className="flower-card"
              role="listitem"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/bloom-flower', flower.id);
                e.dataTransfer.setData('text/plain', flower.id);
                e.dataTransfer.effectAllowed = 'copy';
                onDragStartSpecies(flower.id);
              }}
              onDragEnd={onDragEndSpecies}
            >
              <button
                type="button"
                className="flower-card-btn"
                onClick={() => onAdd(flower.id, colorId)}
                aria-label={t('studio.addToBouquet', { flower: name })}
              >
                <span className="flower-thumb">
                  <PixelSprite speciesId={flower.id} colorId={colorId} alt="" style={{ width: 62, height: 83 }} />
                  <span className="flower-add-badge">
                    <PixelIcon name="plus" size={12} />
                  </span>
                </span>
                <span className="flower-card-name">{name}</span>
                <span className="flower-card-tag">{t(`studio.category.${flower.category}`)}</span>
              </button>
              <div className="flower-swatches" role="group" aria-label={`${name} · ${t('studio.color')}`}>
                {flower.colors.map((cid) => {
                  const c = getColor(cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      className={`swatch-dot ${cid === colorId ? 'is-active' : ''}`}
                      style={{ background: c.main }}
                      title={tx(c.name)}
                      aria-label={`${tx(c.name)}`}
                      aria-pressed={cid === colorId}
                      onClick={() => onChooseColor(flower.id, cid)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {list.length === 0 && (
        <div className="empty-state">
          <PixelIcon name="search" size={28} />
          <p>{t('studio.searchEmpty')}</p>
          <button type="button" className="pixel-btn pixel-btn-glass pixel-btn-sm" onClick={() => { setQuery(''); setFilter('all'); }}>
            {t('common.reset')}
          </button>
        </div>
      )}
    </aside>
  );
}

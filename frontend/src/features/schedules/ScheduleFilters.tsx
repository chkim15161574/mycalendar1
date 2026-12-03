import type { ScheduleStatus } from '../../api/types';
import { useUiStore } from '../../stores/uiStore';
import { useCategories } from '../categories/hooks';
import { STATUS_LABEL } from './ScheduleItem';

export function ScheduleFilters() {
  const categoryId = useUiStore((s) => s.categoryId);
  const status = useUiStore((s) => s.status);
  const setCategoryId = useUiStore((s) => s.setCategoryId);
  const setStatus = useUiStore((s) => s.setStatus);
  const resetFilters = useUiStore((s) => s.resetFilters);
  const { data: categories } = useCategories();
  return (
    <div className="list-filters">
      <div>
        <label htmlFor="filter-category">카테고리</label>
        <select
          id="filter-category"
          className="input"
          value={categoryId ?? ''}
          onChange={(e) => setCategoryId(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">전체</option>
          {categories?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="filter-status">상태</label>
        <select
          id="filter-status"
          className="input"
          value={status ?? ''}
          onChange={(e) => setStatus((e.target.value || null) as ScheduleStatus | null)}
        >
          <option value="">전체</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="btn" onClick={resetFilters}>
        필터 초기화
      </button>
    </div>
  );
}

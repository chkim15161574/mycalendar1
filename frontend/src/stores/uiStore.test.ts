import { beforeEach, describe, expect, it } from 'vitest';
import { getLocalNow } from '../lib/dates';
import { useUiStore } from './uiStore';

describe('uiStore (FR-17 필터 유지, BR-19/BR-20, 설계 원칙 2.2)', () => {
  beforeEach(() => {
    useUiStore.setState(useUiStore.getInitialState(), true);
  });

  it('초기값: 필터 없음, 월 뷰, 오늘 날짜', () => {
    const s = useUiStore.getState();
    expect(s.categoryId).toBeNull();
    expect(s.status).toBeNull();
    expect(s.view).toBe('dayGridMonth');
    expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(s.date).toBe(getLocalNow().slice(0, 10));
  });

  it('setCategoryId 는 카테고리 필터를 설정하고 null 로 해제한다', () => {
    useUiStore.getState().setCategoryId(3);
    expect(useUiStore.getState().categoryId).toBe(3);
    useUiStore.getState().setCategoryId(null);
    expect(useUiStore.getState().categoryId).toBeNull();
  });

  it('setStatus 는 상태 필터를 설정하고 null 로 해제한다', () => {
    useUiStore.getState().setStatus('OVERDUE');
    expect(useUiStore.getState().status).toBe('OVERDUE');
    useUiStore.getState().setStatus(null);
    expect(useUiStore.getState().status).toBeNull();
  });

  it('setView 는 캘린더 뷰를 바꾼다', () => {
    useUiStore.getState().setView('timeGridWeek');
    expect(useUiStore.getState().view).toBe('timeGridWeek');
  });

  it('setDate 는 기준 날짜를 바꾼다', () => {
    useUiStore.getState().setDate('2026-12-25');
    expect(useUiStore.getState().date).toBe('2026-12-25');
  });

  it('resetFilters 는 categoryId, status 만 null 로 하고 view, date 는 유지한다', () => {
    const s = useUiStore.getState();
    s.setCategoryId(3);
    s.setStatus('DONE');
    s.setView('timeGridDay');
    s.setDate('2026-12-25');
    useUiStore.getState().resetFilters();
    const after = useUiStore.getState();
    expect(after.categoryId).toBeNull();
    expect(after.status).toBeNull();
    expect(after.view).toBe('timeGridDay');
    expect(after.date).toBe('2026-12-25');
  });

  it('상태 키가 계약과 정확히 일치한다 (설계 원칙 2.2)', () => {
    expect(Object.keys(useUiStore.getState()).sort()).toEqual(
      [
        'categoryId',
        'status',
        'view',
        'date',
        'setCategoryId',
        'setStatus',
        'resetFilters',
        'setView',
        'setDate',
      ].sort(),
    );
  });
});

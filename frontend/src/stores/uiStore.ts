import { create } from 'zustand';
import { getLocalNow } from '../lib/dates';
import type { ScheduleStatus } from '../api/types';

export type CalendarView = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay';

type UiState = {
  categoryId: number | null;
  status: ScheduleStatus | null;
  view: CalendarView;
  date: string;
  setCategoryId: (id: number | null) => void;
  setStatus: (status: ScheduleStatus | null) => void;
  resetFilters: () => void;
  setView: (view: CalendarView) => void;
  setDate: (date: string) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  categoryId: null,
  status: null,
  view: 'dayGridMonth',
  date: getLocalNow().slice(0, 10),
  setCategoryId: (id) => set({ categoryId: id }),
  setStatus: (status) => set({ status }),
  resetFilters: () => set({ categoryId: null, status: null }),
  setView: (view) => set({ view }),
  setDate: (date) => set({ date }),
}));

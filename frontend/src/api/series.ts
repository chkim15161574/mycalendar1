import { request } from './client';

export const deleteSeries = (id: number) => request<void>('DELETE', `/series/${id}`);

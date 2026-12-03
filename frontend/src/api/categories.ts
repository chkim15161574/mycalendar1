import { request } from './client';
import type { Category, CategoryNameRequest } from './types';

export const getCategories = () => request<Category[]>('GET', '/categories');
export const createCategory = (body: CategoryNameRequest) =>
  request<Category>('POST', '/categories', body);
export const renameCategory = (id: number, body: CategoryNameRequest) =>
  request<Category>('PATCH', `/categories/${id}`, body);
export const deleteCategory = (id: number) => request<void>('DELETE', `/categories/${id}`);

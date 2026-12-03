import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createCategory, getCategories } from '../../api/categories';
import { logEvent } from '../../lib/log';

export function useCategories() {
  return useQuery({ queryKey: ['categories'], queryFn: getCategories });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createCategory,
    onSuccess: (c) => {
      logEvent('category_created', { categoryId: c.id });
      return queryClient.invalidateQueries({ queryKey: ['categories'], exact: true });
    },
  });
}

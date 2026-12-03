import { CategoryAddForm } from '../features/categories/CategoryAddForm';
import { CategoryList } from '../features/categories/CategoryList';

export function CategoryPage() {
  return (
    <>
      <h1>카테고리 관리</h1>
      <CategoryAddForm />
      <CategoryList />
    </>
  );
}

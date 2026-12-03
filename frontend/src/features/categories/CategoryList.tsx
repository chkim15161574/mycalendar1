import { useCategories } from './hooks';

export function CategoryList() {
  const { data, isPending, isError } = useCategories();
  if (isPending) return <p>불러오는 중...</p>;
  if (isError) return <p role="alert">카테고리를 불러오지 못했습니다.</p>;
  return (
    <ul className="category-list" aria-label="카테고리 목록">
      {data.map((c) => (
        <li key={c.id}>
          {c.name}
          {c.isDefault && <span className="field-hint">(기본 카테고리)</span>}
        </li>
      ))}
    </ul>
  );
}

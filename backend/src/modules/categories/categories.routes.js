import { Router } from 'express';
import { parseId } from '../schedules/schedules.validate.js';
import {
  createCategory,
  listCategories,
  removeCategory,
  renameCategory,
} from './categories.service.js';
import { validateCategoryBody } from './categories.validate.js';

// requireAuth는 app.js에서 이 라우터 앞에 연결한다
export const categoriesRouter = Router();

// FR-06, BR-05, PL-05
categoriesRouter.get('/', async (req, res) => {
  res.json(await listCategories(req.userId));
});

// FR-06, BR-10, BR-12: 추가는 항상 isDefault false
categoriesRouter.post('/', async (req, res) => {
  res.status(201).json(await createCategory(req.userId, validateCategoryBody(req.body)));
});

// FR-07, BR-11, BR-12, NFR-07: parseId 404 → 본문 400 → 서비스 404/400/409
categoriesRouter.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  res.json(await renameCategory(req.userId, id, validateCategoryBody(req.body)));
});

// FR-07, BR-11, BR-13, NFR-07
categoriesRouter.delete('/:id', async (req, res) => {
  await removeCategory(req.userId, parseId(req.params.id));
  res.status(204).end();
});
